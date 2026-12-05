import { describe, it, expect } from "vitest";
import { mkdtemp, mkdir, writeFile, readFile, realpath, symlink, readdir, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:http";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";

const exec = promisify(execFile);
const oldSha = "a".repeat(40);
const newSha = "b".repeat(40);
const oldId = "60-" + oldSha;
const newId = "61-1-" + newSha;
const deploy = resolve("scripts/deploy-artifact.sh");

async function harness(mode, callback) {
  const root = await mkdtemp(join(tmpdir(), "optimges-deploy-test-"));
  const releases = join(root, "releases");
  const old = join(releases, oldId);
  const candidate = join(releases, newId);
  const state = join(root, "active");
  const trace = join(root, "trace");
  const bin = join(root, "bin");
  const archive = join(root, "candidate.tgz");
  const packageDir = join(root, "package");
  const ancient = join(releases, "9-" + "c".repeat(40));
  const unknown = join(releases, "manual-backup");
  let server;
  try {
    await Promise.all([old, ancient, unknown, bin, join(packageDir, ".next/static")].map(p => mkdir(p, { recursive: true })));
    for (const dir of [old, packageDir]) {
      await writeFile(join(dir, "server.js"), "");
      await writeFile(join(dir, "ecosystem.config.cjs"), "");
    }
    await writeFile(join(packageDir, "mode"), mode);
    await writeFile(state, oldSha);
    await writeFile(trace, "");
    await symlink(old, join(root, "current"));
    execFileSync("tar", ["-czf", archive, "-C", packageDir, "."]);
    // PM2 is simulated; the deploy script uses its real Node HTTP health probe,
    // real tar, flock, mv, filesystem, trap and cleanup commands.
    await writeFile(join(bin, "pm2"), [
      "#!/usr/bin/env bash", "set -euo pipefail",
      'if [[ -e /proc/$/fd/9 ]]; then echo "Unexpected inherited deployment lock" >&2; exit 12; fi',
      'echo "$1" >> "$TRACE"',
      'case "$1" in',
      'startOrReload)',
      '  dir="$(dirname "$2")"; name="$(basename "$dir")"; sha="__DOLLAR__{name##*-}"',
      '  if [[ -f "$dir/mode" ]]; then',
      '    mode="$(cat "$dir/mode")"',
      '    if [[ "$mode" == wrong-sha ]]; then echo "' + oldSha + '" > "$ACTIVE";',
      '    elif [[ "$mode" == unhealthy || "$mode" == rollback-fails ]]; then echo unhealthy > "$ACTIVE";',
      '    else echo "$sha" > "$ACTIVE"; fi',
      '    if [[ "$mode" == reload-fails ]]; then exit 7; fi',
      '    if [[ "$mode" == rollback-fails ]]; then touch "$ROOT/rollback-denied"; fi',
      '  else',
      '    if [[ -f "$ROOT/rollback-denied" ]]; then exit 8; fi',
      '    echo "$sha" > "$ACTIVE"',
      '  fi ;;',
      'save) if [[ "$(cat "$ACTIVE")" == "' + newSha + '" && -f "$ROOT/fail-save" ]]; then exit 9; fi ;;',
      'status) ;;',
      '*) exit 10 ;;',
      'esac',
    ].join("\n").replaceAll("__DOLLAR__", "$"), { mode: 0o755 });
    server = createServer(async (req, res) => {
      if (req.method !== "GET" || req.url !== "/api/health") { res.writeHead(404); res.end(); return; }
      const sha = (await readFile(state, "utf8")).trim();
      const status = sha === "unhealthy" ? 503 : 200;
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify({ service: "optimges-web", status: status === 200 ? "ok" : "error", releaseSha: sha }));
    });
    await new Promise((accept, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", accept); });
    const env = { ...process.env, PATH: bin + ":" + process.env.PATH, APP_ROOT: root, ARTIFACT_PATH: archive,
      RELEASE_ID: newId, PM2_APP_NAME: "image-tools-test", PORT: String(server.address().port),
      KEEP_RELEASES: "2", HEALTH_ATTEMPTS: "2", HEALTH_INTERVAL_SECONDS: "0", SHARED_ENV_FILE: join(root, "absent.env"),
      ROOT: root, ACTIVE: state, TRACE: trace };
    const run = async (overrides = {}) => {
      try { const r = await exec("bash", [deploy], { env: { ...env, ...overrides }, timeout: 15000 }); return { code: 0, output: r.stdout + r.stderr }; }
      catch (e) { return { code: e.code, output: String(e.stdout ?? "") + String(e.stderr ?? "") }; }
    };
    await callback({ root, releases, old, candidate, ancient, unknown, state, trace, env, run,
      current: () => realpath(join(root, "current")), calls: async () => (await readFile(trace, "utf8")).trim().split("\n").filter(Boolean) });
  } finally {
    if (server) await new Promise(accept => server.close(accept));
    await rm(root, { recursive: true, force: true });
  }
}
const exists = async path => { try { await access(path); return true; } catch { return false; } };

describe("safe deployment with real loopback health and simulated PM2", () => {
  it("activates exact SHA, saves PM2, keeps both releases and prunes only recognized older directories", async () => {
    await harness("healthy", async h => {
      const r = await h.run();
      expect(r.code, r.output).toBe(0);
      expect(r.output).toContain("Candidate final health PASS");
      expect(await h.current()).toBe(h.candidate);
      expect(await h.calls()).toEqual(["startOrReload", "save", "status"]);
      expect(await exists(h.old)).toBe(true);
      expect(await exists(h.ancient)).toBe(false);
      expect(await exists(h.unknown)).toBe(true);
      expect((await readdir(h.releases)).some(n => n.startsWith(".incoming."))).toBe(false);
    });
  }, 20000);
  for (const mode of ["wrong-sha", "unhealthy", "reload-fails", "save-fails"]) {
    it("fails deployment and verifies rollback for " + mode, async () => {
      await harness(mode, async h => {
        if (mode === "save-fails") await writeFile(join(h.root, "fail-save"), "");
        const r = await h.run();
        expect(r.code, r.output).toBe(1);
        expect(r.output).toContain("ROLLBACK VERIFIED");
        expect(r.output).not.toContain("is live");
        expect(await h.current()).toBe(h.old);
        expect((await readFile(h.state, "utf8")).trim()).toBe(oldSha);
        expect(await exists(h.ancient)).toBe(true);
        expect(await exists(h.candidate)).toBe(true);
      });
    }, 20000);
  }
  it("reports rollback failure distinctly and does not prune", async () => {
    await harness("rollback-fails", async h => {
      const r = await h.run();
      expect(r.code).toBe(1);
      expect(r.output).toContain("CRITICAL: ROLLBACK NOT VERIFIED");
      expect(r.output).not.toContain("ROLLBACK VERIFIED:");
      expect(await h.current()).toBe(h.old);
      expect(await exists(h.ancient)).toBe(true);
    });
  }, 20000);
  it("refuses an unhealthy previous release before changing anything", async () => {
    await harness("healthy", async h => {
      await writeFile(h.state, "unhealthy");
      const r = await h.run();
      expect(r.code).toBe(1);
      expect(r.output).toContain("No verified rollback target");
      expect(await h.current()).toBe(h.old);
      expect(await h.calls()).toEqual([]);
      expect(await exists(h.candidate)).toBe(false);
    });
  }, 20000);
  it("refuses conflicting release IDs and unsafe retention", async () => {
    await harness("healthy", async h => {
      const r = await h.run({ RELEASE_ID: oldId });
      expect(r.code).toBe(1);
      expect(r.output).toContain("already exists");
      expect((await h.run({ KEEP_RELEASES: "1" })).code).toBe(1);
      expect((await h.run({ RELEASE_ID: "../invalid" })).code).toBe(1);
      expect(await h.current()).toBe(h.old);
      expect(await h.calls()).toEqual([]);
    });
  }, 20000);
  it("refuses overlapping deployment under the VPS lock", async () => {
    await harness("healthy", async h => {
      await mkdir(join(h.root, "shared"), { recursive: true });
      const lock = join(h.root, "shared/deploy.lock");
      const r = await exec("flock", [lock, "bash", "-c", 'bash "$1"', "lock-test", deploy], { env: h.env, timeout: 15000 }).catch(e => ({ stdout: e.stdout, stderr: e.stderr, code: e.code }));
      expect(r.code).toBe(1);
      expect(r.stderr).toContain("Another deployment holds the lock");
      expect(await h.current()).toBe(h.old);
      expect(await h.calls()).toEqual([]);
    });
  }, 20000);
  it("rejects invalid archive without activation or pruning", async () => {
    await harness("healthy", async h => {
      await writeFile(h.env.ARTIFACT_PATH, "invalid archive");
      const r = await h.run();
      expect(r.code).not.toBe(0);
      expect(await h.current()).toBe(h.old);
      expect(await h.calls()).toEqual([]);
      expect(await exists(h.ancient)).toBe(true);
      expect((await readdir(h.releases)).some(n => n.startsWith(".incoming."))).toBe(false);
    });
  }, 20000);
});
