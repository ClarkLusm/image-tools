import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BitmapDecoder,
  BITMAP_DECODE_TIMEOUT_MS,
  parseSvgIntrinsicSize,
  resolveSvgCanvasDimensions,
} from "./bitmap-decoder";

const blob = () => new Blob(["fixture"], { type: "image/png" });
const svgBlob = (svg: string, type = "image/svg+xml") => new Blob([svg], { type });
const bitmap = () => ({ width: 8, height: 8, close: vi.fn() });
const gate = () => {
  let resolve!: (value: ImageBitmap) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<ImageBitmap>((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
};
let decode: ReturnType<typeof vi.fn<() => Promise<ImageBitmap>>>;
beforeEach(() => {
  vi.useFakeTimers();
  decode = vi.fn<() => Promise<ImageBitmap>>();
  vi.stubGlobal("createImageBitmap", decode);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("bounded bitmap decode lifecycle", () => {
  it("returns a timely bitmap to its caller and clears the timer", async () => {
    const input = bitmap();
    decode.mockResolvedValue(input);
    await expect(new BitmapDecoder().decode(blob())).resolves.toBe(input);
    expect(input.close).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
  it("rejects at the deadline and closes a late bitmap exactly once", async () => {
    const decoder = new BitmapDecoder();
    const pending = gate();
    decode.mockReturnValueOnce(pending.promise);
    const result = decoder.decode(blob());
    const failure = expect(result).rejects.toThrow("decode timed out");
    await vi.advanceTimersByTimeAsync(BITMAP_DECODE_TIMEOUT_MS);
    await failure;
    const late = bitmap();
    pending.resolve(late);
    await Promise.resolve();
    expect(late.close).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("caps unfinished native decodes even after timeouts and recovers when one settles", async () => {
    const decoder = new BitmapDecoder();
    const a = gate(), b = gate();
    decode.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
    const first = expect(decoder.decode(blob())).rejects.toThrow("decode timed out");
    const second = expect(decoder.decode(blob())).rejects.toThrow("decode timed out");
    await vi.advanceTimersByTimeAsync(BITMAP_DECODE_TIMEOUT_MS);
    await Promise.all([first, second]);
    await expect(decoder.decode(blob())).rejects.toThrow("unfinished requests");
    expect(decode).toHaveBeenCalledTimes(2);
    a.reject(new Error("late rejection"));
    await Promise.resolve();
    const good = bitmap();
    decode.mockResolvedValueOnce(good);
    await expect(decoder.decode(blob())).resolves.toBe(good);
    const late = bitmap();
    b.resolve(late);
    await Promise.resolve();
    expect(late.close).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("releases capacity on synchronous throw and normal rejection", async () => {
    const decoder = new BitmapDecoder();
    decode.mockImplementationOnce(() => { throw new Error("sync failure"); })
      .mockRejectedValueOnce(new Error("decode rejected")).mockResolvedValueOnce(bitmap());
    await expect(decoder.decode(blob())).rejects.toThrow("sync failure");
    await expect(decoder.decode(blob())).rejects.toThrow("decode rejected");
    await expect(decoder.decode(blob())).resolves.toMatchObject({ width: 8 });
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("SVG main-thread rasterization", () => {
  it("resolves explicit width/height and viewBox-only SVG dimensions", () => {
    expect(
      resolveSvgCanvasDimensions(
        parseSvgIntrinsicSize('<svg width="240" height="120" viewBox="0 0 24 12"></svg>'),
      ),
    ).toEqual({ width: 240, height: 120 });

    expect(
      resolveSvgCanvasDimensions(
        parseSvgIntrinsicSize('<svg viewBox="0 0 640 320" xmlns="http://www.w3.org/2000/svg"></svg>'),
        300,
        150,
      ),
    ).toEqual({ width: 640, height: 320 });

    expect(
      resolveSvgCanvasDimensions(
        parseSvgIntrinsicSize('<svg width="400px" viewBox="0 0 200 100"></svg>'),
      ),
    ).toEqual({ width: 400, height: 200 });
  });

  it("rasterizes SVG onto a transparent canvas, passes it to createImageBitmap, and revokes the object URL", async () => {
    const drawImage = vi.fn();
    const canvas = { width: 0, height: 0, getContext: vi.fn(() => ({ drawImage })) };
    vi.stubGlobal("document", { createElement: vi.fn(() => canvas) });

    class FakeImage {
      naturalWidth = 300;
      naturalHeight = 150;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", FakeImage);

    const createObjectURL = vi.fn(() => "blob:svg-fixture");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });

    const outputBitmap = { width: 512, height: 256, close: vi.fn() };
    decode.mockResolvedValueOnce(outputBitmap as unknown as ImageBitmap);

    const decoder = new BitmapDecoder();
    const result = await decoder.decode(
      svgBlob('<svg viewBox="0 0 512 256" xmlns="http://www.w3.org/2000/svg"><rect width="512" height="256"/></svg>'),
    );

    expect(result).toBe(outputBitmap);
    expect(canvas.width).toBe(512);
    expect(canvas.height).toBe(256);
    expect(drawImage).toHaveBeenCalledWith(expect.any(FakeImage), 0, 0, 512, 256);
    expect(decode).toHaveBeenCalledWith(canvas);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:svg-fixture");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("revokes object URL even when SVG image loading fails", async () => {
    vi.stubGlobal("document", { createElement: vi.fn() });
    class FailingImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onerror?.());
      }
    }
    vi.stubGlobal("Image", FailingImage);
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL: vi.fn(() => "blob:bad-svg"), revokeObjectURL });

    await expect(
      new BitmapDecoder().decode(svgBlob("<svg></svg>")),
    ).rejects.toThrow("Failed to decode SVG image");
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:bad-svg");
    expect(vi.getTimerCount()).toBe(0);
  });
});
