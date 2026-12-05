// Verify the actual packaged release in isolation; no production requests.
import { spawn, execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { once } from "node:events";

const sha = process.env.GITHUB_SHA;
if (!sha || !/^[0-9a-f]{40}$/.test(sha)) throw new Error("A full expected GITHUB_SHA is required.");
const checkedOut = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
if (sha !== checkedOut) throw new Error("Expected SHA does not match checked-out source.");

const archive = resolve(".release/image-tools-release.tgz");
const directory = await mkdtemp(join(tmpdir(), "optimges-release-"));
let child;
let childError = false;

async function freePort() {
  const socket = createServer();
  await new Promise((accept, reject) => {
    socket.once("error", reject);
    socket.listen(0, "127.0.0.1", accept);
  });
  const port = socket.address().port;
  await new Promise((accept, reject) => socket.close(error => error ? reject(error) : accept()));
  return port;
}

function validate(response, body) {
  if (response.status !== 200 || !response.headers.get("content-type")?.includes("application/json") ||
      !response.headers.get("cache-control")?.includes("no-store") ||
      !response.headers.get("x-robots-tag")?.includes("noindex")) {
    throw new Error("Health response status or headers invalid.");
  }
  if (body?.service !== "optimges-web" || body?.status !== "ok" || body?.releaseSha !== sha ||
      Object.keys(body).sort().join(",") !== "releaseSha,service,status") {
    throw new Error("Health response identity or schema mismatch.");
  }
}
try {
  execFileSync("tar", ["-xzf", archive, "-C", directory], { stdio: "ignore" });
  const port = await freePort();
  // Conflicting runtime values must not override the embedded release SHA.
  const different = sha === "f".repeat(40) ? "e".repeat(40) : "f".repeat(40);
  child = spawn(process.execPath, ["server.js"], {
    cwd: directory,
    env: { ...process.env, NODE_ENV: "production", HOSTNAME: "127.0.0.1", PORT: String(port), GITHUB_SHA: different, OPTIMGES_BUILD_SHA: different },
    stdio: ["ignore", "ignore", "ignore"],
  });
  child.once("error", () => { childError = true; });
  const url = "http://127.0.0.1:" + port + "/api/health";
  let response;
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    if (childError || child.exitCode !== null || child.signalCode !== null) throw new Error("Packaged server exited before readiness.");
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(3000), redirect: "manual", headers: { "Accept-Language": "vi" } });
      break;
    } catch { await delay(250); }
  }
  if (!response) throw new Error("Packaged health endpoint did not respond before deadline.");
  // Do not retry an HTTP or identity failure as though it were a startup race.
  validate(response, await response.json());
  const head = await fetch(url, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(3000) });
  if (head.status !== 200 || !head.headers.get("cache-control")?.includes("no-store") || await head.text() !== "") {
    throw new Error("Health HEAD contract failed.");
  }
  console.log("[release:verify] PASS packaged standalone health; release SHA " + sha);
} finally {
  if (child && child.pid && child.exitCode === null && child.signalCode === null) {
    const stopped = once(child, "exit").catch(() => {});
    child.kill("SIGTERM");
    await Promise.race([stopped, delay(3000)]);
    if (child.exitCode === null && child.signalCode === null) {
      child.kill("SIGKILL");
      await stopped;
    }
  }
  await rm(directory, { recursive: true, force: true });
}
