import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BitmapDecoder, BITMAP_DECODE_TIMEOUT_MS } from "./bitmap-decoder";

const blob = () => new Blob(["fixture"], { type: "image/png" });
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
