#!/usr/bin/env bash
set -euo pipefail

APP_ROOT="${APP_ROOT:?APP_ROOT is required}"
ARTIFACT_PATH="${ARTIFACT_PATH:?ARTIFACT_PATH is required}"
PM2_APP_NAME="${PM2_APP_NAME:?PM2_APP_NAME is required}"
PORT="${PORT:-3000}"
RELEASE_ID="${RELEASE_ID:?RELEASE_ID is required}"
KEEP_RELEASES="${KEEP_RELEASES:-5}"
HEALTH_ATTEMPTS="${HEALTH_ATTEMPTS:-20}"
HEALTH_INTERVAL_SECONDS="${HEALTH_INTERVAL_SECONDS:-2}"

fail() { echo "ERROR: $*" >&2; exit 1; }
release_pattern='^[0-9]+(-[0-9]+)?-([0-9a-f]{40})$'
[[ "$RELEASE_ID" =~ $release_pattern ]] || fail "Invalid release ID."
expected_sha="${BASH_REMATCH[2]}"
[[ "$PORT" =~ ^[1-9][0-9]{0,4}$ ]] && ((PORT <= 65535)) || fail "Invalid port."
[[ "$KEEP_RELEASES" =~ ^[1-9][0-9]{0,2}$ ]] && ((KEEP_RELEASES >= 2)) || fail "KEEP_RELEASES must be 2–999."
[[ "$HEALTH_ATTEMPTS" =~ ^[1-9][0-9]?$ ]] && ((HEALTH_ATTEMPTS <= 30)) || fail "Invalid health attempts."
[[ "$HEALTH_INTERVAL_SECONDS" =~ ^[0-5]$ ]] || fail "Invalid health interval."
[[ "$APP_ROOT" == /* && -d "$APP_ROOT" ]] || fail "APP_ROOT must be an existing absolute directory."
APP_ROOT="$(realpath -e -- "$APP_ROOT")"
[[ "$APP_ROOT" != / ]] || fail "Unsafe APP_ROOT."
[[ -f "$ARTIFACT_PATH" ]] || fail "Artifact is missing."
for command in node pm2 flock timeout tar realpath mktemp mv; do
  command -v "$command" >/dev/null || fail "Required command missing: $command"
done

RELEASES_DIR="$APP_ROOT/releases"
SHARED_DIR="$APP_ROOT/shared"
CURRENT_LINK="$APP_ROOT/current"
RELEASE_DIR="$RELEASES_DIR/$RELEASE_ID"
SHARED_ENV_FILE="${SHARED_ENV_FILE:-$SHARED_DIR/.env}"
mkdir -p -- "$RELEASES_DIR" "$SHARED_DIR"
[[ ! -L "$RELEASES_DIR" && ! -L "$SHARED_DIR" ]] || fail "Release/shared directories must not be symlinks."

# GitHub serializes workflow runs, and this lock also covers cooperating VPS
# invocations. Refuse overlap rather than waiting and deploying a stale upload.
exec 9>"$SHARED_DIR/deploy.lock"
flock -n 9 || fail "Another deployment holds the lock."

[[ -L "$CURRENT_LINK" ]] || fail "No current release symlink; use the initial-install runbook."
previous="$(realpath -e -- "$CURRENT_LINK")" || fail "Current release is invalid."
[[ "$(dirname -- "$previous")" == "$RELEASES_DIR" && -d "$previous" ]] || fail "Current release is outside releases."
previous_id="$(basename -- "$previous")"
[[ "$previous_id" =~ $release_pattern ]] || fail "Current release ID is invalid."
previous_sha="${BASH_REMATCH[2]}"
[[ -f "$previous/server.js" && -f "$previous/ecosystem.config.cjs" ]] || fail "Current release is incomplete."
[[ ! -e "$RELEASE_DIR" && ! -L "$RELEASE_DIR" ]] || fail "Release ID already exists; refusing overwrite."

export APP_ROOT PM2_APP_NAME PORT SHARED_ENV_FILE
export NODE_ENV=production HOSTNAME=0.0.0.0

# Only loopback HTTP, exact schema and SHA. No redirects, response-body logging,
# backend jobs or proxy-based checks. Node 22 is already required on VPS.
probe() {
  timeout --kill-after=2s 5s node -e '
    (async () => {
      const [port, sha] = process.argv.slice(1);
      const r = await fetch("http://127.0.0.1:" + port + "/api/health", {
        redirect: "error", cache: "no-store", signal: AbortSignal.timeout(2500)
      });
      if (r.status !== 200 || !r.headers.get("content-type")?.includes("application/json") ||
          !r.headers.get("cache-control")?.includes("no-store")) process.exit(1);
      const b = await r.json();
      if (!b || b.service !== "optimges-web" || b.status !== "ok" || b.releaseSha !== sha ||
          Object.keys(b).sort().join(",") !== "releaseSha,service,status") process.exit(1);
    })().catch(() => process.exit(1));
  ' "$PORT" "$1" 9>&- >/dev/null 2>&1
}
wait_health() {
  local sha="$1" phase="$2" attempt
  for ((attempt=1; attempt<=HEALTH_ATTEMPTS; attempt++)); do
    if probe "$sha"; then
      echo "==> $phase health PASS (SHA $sha, attempt $attempt)"
      return 0
    fi
    if ((attempt < HEALTH_ATTEMPTS)); then sleep "$HEALTH_INTERVAL_SECONDS"; fi
  done
  echo "ERROR: $phase health failed for expected SHA $sha" >&2
  return 1
}

# Refuse to disturb production without a verified rollback target. First
# installation or migration from a pre-health release is a manual operation.
wait_health "$previous_sha" "Previous release" || fail "No verified rollback target; production unchanged."

staging=""
link_dir=""
activation_started=0
committed=0

switch_current() {
  local target="$1"
  link_dir="$(mktemp -d "$APP_ROOT/.deploy-link.XXXXXX")" || return 1
  ln -s -- "$target" "$link_dir/current" || return 1
  # Rename a symlink on the same filesystem; never unlink current first.
  mv -Tf -- "$link_dir/current" "$CURRENT_LINK" || return 1
  rmdir -- "$link_dir" || return 1
  link_dir=""
}
reload_release() {
  local release="$1"
  # Use the explicit config from the intended release, not a stale cwd.
  # A new PM2 daemon must not inherit and hold our deploy lock forever.
  (cd "$release" && timeout --kill-after=5s 45s pm2 startOrReload "$release/ecosystem.config.cjs" --update-env 9>&-)
}
save_pm2() { timeout --kill-after=5s 30s pm2 save 9>&-; }

finish() {
  local status=$?
  trap - EXIT
  # Give rollback a chance to finish on ordinary TERM/INT/HUP. SIGKILL,
  # host failure or a disconnected SSH process cannot be made transactional.
  trap '' TERM INT HUP
  set +e
  if ((activation_started && !committed)); then
    echo "==> Activation failed; attempting rollback to $previous_id" >&2
    if [[ -n "$link_dir" ]]; then rm -rf -- "$link_dir"; link_dir=""; fi
    if switch_current "$previous" && reload_release "$previous" &&
       wait_health "$previous_sha" "Rollback" && save_pm2 &&
       wait_health "$previous_sha" "Rollback final"; then
      echo "==> ROLLBACK VERIFIED: $previous_id" >&2
    else
      echo "CRITICAL: ROLLBACK NOT VERIFIED. Inspect current symlink, PM2 and loopback health immediately." >&2
    fi
    # Even a verified rollback is a failed deployment, never a green run.
    status=1
  fi
  if [[ -n "$staging" ]]; then rm -rf -- "$staging"; fi
  if [[ -n "$link_dir" ]]; then rm -rf -- "$link_dir"; fi
  exit "$status"
}
trap finish EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
trap 'exit 129' HUP

echo "==> Preparing release $RELEASE_ID"
staging="$(mktemp -d "$RELEASES_DIR/.incoming.XXXXXX")"
tar -xzf "$ARTIFACT_PATH" -C "$staging"
[[ -f "$staging/server.js" && -f "$staging/ecosystem.config.cjs" && -d "$staging/.next/static" ]] || fail "Incomplete release artifact."
if [[ -f "$SHARED_ENV_FILE" ]]; then
  ln -sfn -- "$SHARED_ENV_FILE" "$staging/.env"
fi
# No overwrite of previous, candidate or a retained failed release.
mv -T -- "$staging" "$RELEASE_DIR"
staging=""

echo "==> Activating release $RELEASE_ID"
activation_started=1
switch_current "$RELEASE_DIR"
reload_release "$RELEASE_DIR"
wait_health "$expected_sha" "Candidate"
save_pm2
wait_health "$expected_sha" "Candidate final"
committed=1

# Retain both verified release directories, regardless of lexical ordering.
# Prune only recognized release IDs and only after activation is committed.
# Cleanup failure must not rollback an already healthy, saved process.
kept=2
while IFS= read -r name; do
  [[ "$name" =~ $release_pattern ]] || continue
  path="$RELEASES_DIR/$name"
  [[ "$path" == "$RELEASE_DIR" || "$path" == "$previous" ]] && continue
  [[ -d "$path" && ! -L "$path" ]] || continue
  if ((kept < KEEP_RELEASES)); then
    kept=$((kept + 1))
  else
    rm -rf -- "$path" || echo "WARNING: Release cleanup failed for $name" >&2
  fi
done < <(find "$RELEASES_DIR" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort -Vr)
timeout --kill-after=2s 10s pm2 status "$PM2_APP_NAME" 9>&- || echo "WARNING: PM2 status display failed" >&2
echo "==> Release $RELEASE_ID is live (health and SHA verified)"
