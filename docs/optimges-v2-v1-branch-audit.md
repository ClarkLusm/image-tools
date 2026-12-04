# P2.4 — Legacy V1 branch audit and selected worker hardening

Date: 2026-12-04. Baseline `c4a164a015718ba1698a6ae4cf7be44c6a8cc070` (PR #20 merged; CI [47318507779](https://github.com/ClarkLusm/image-tools/actions/runs/47318507779) success). Common ancestor `456b0ec0784ad339f56c195c5d46b143e2571a48`. Compare via GitHub commit history and final branch file contents, not an exhaustive replay of every intermediate patch. Do not merge either V1 branch. Branches are retained unchanged.

## UI branch: 33 unique commits, 55 behind

Head `5f1fef608e1a6d32620d3786529c5768824b4d0c`, 13 changed files relative to common ancestor. Reviewed final uploader, editor, comparison, batch, workspace, export and checklist contents against V2.

| Commit prefixes (all 33) | Disposition |
| --- | --- |
| ab98884, 91f3ada, a48d909, 69de3d3, 2aec18b, 78acb5d, f857271 | Responsive uploader and desktop layout superseded by V2 shared Uploader/ToolWorkspace; no transplant |
| 5653c8f, a5ce546, 6e881b1, fe7bd1c, 0a1c12e, b9e2c95, 1355bae, 464028c | Workspace/result components and cleanup superseded by V2 EditorSession and ToolWorkspace |
| f691981, b52b52a, 212b05e | Native-pixel zoom and scrolling improvements: useful future feature, not part of approved V2 |
| 968075d, 699ce71, 894f439, 86a4730, 6ab3725, 43a3beb, d4dbdcb, db6956f, dd18702 | Batch status, selected-row inspector, retry and dedup fixes: V2 has shared status, per-file retry and quality snapshot. Inspector UI deferred; older retry semantics not adopted |
| fa44493 | Resize presets and compare: existing V2 relative presets and comparison workspace; new preset/preview designs need product prioritization |
| c2072f0 | Old manual QA checklist retained as reference, not proof; V2 cross-browser/a11y/performance reports preferred |
| 7da4cc1, 530d510, a274dd0, 5f1fef6 | Editable export names and sanitation: product feature deferred; V2 already preserves dotted basenames and actual editor output extensions |

V1 UI has weaker localization in several components (EN/VI only, hardcoded zoom labels), older workspace classes, older retry and lifecycle semantics. Wholesale merge would risk regressions. No UI code brought forward.

## Worker branch: seven unique commits, 55 behind

Head `4cce137597e28211a5fa583844804541b1f83549`. Seven changed files.

| Commit | Decision |
| --- | --- |
| 0296c0f | Adapt dispatch ownership, stale worker guards, crash/messageerror rejection and 120s dispatched-task timeout with tests. No new public cancellation API in this PR |
| b466ade | Defer hook concurrency/cancelAll: current V2 workspaces manage active operation and stale results. Old hook cancellation counting requires additional review (cancelAll then new request can allow late decrement). No global cancellation feature |
| ef7bedc | Adopt finally-based bitmap close on success/error only. Defer strict MIME policy: V2 metadata/editor exports intentionally name actual Blob MIME, and P2.2 explicitly tests WebP-to-PNG fallback. Explicit converters' fixed extension deserves separate targeted MIME tests and design |
| 95a29b9 | Already integrated, V2 has 60s revoke and try/finally anchor cleanup; keep existing |
| 11d6fcd | Defer readiness route; requires separate approved operational scope, routing/cache checks |
| fd410c8 | Defer automatic production rollback; prior release identity, first deploy, symlink and PM2 failure behavior, health identity and staging rollback must be reviewed/tested separately. V1 status-only probe cannot establish exact deployed SHA |
| 4cce137 | Documentation input only; do not adopt as verified evidence |

## Selected patch

Manual port of compatible portions of 0296c0f and ef7bedc, not a literal cherry-pick of their entire commits. Worker singleton stays shared; requests still use the same task/options/result contract. On synchronous dispatch failure or restart during decode, close the main-thread-owned bitmap; on success transfer ownership to worker. Worker closes input once in finally even when canvas/encoder throws. Dispatch timer bounds waiting for a silent worker to 120 seconds and terminates that worker, rejecting other dispatched tasks. Decode itself is not bounded by this timer. CPU work already running is not individually cancellable. No output MIME policy, algorithm, hook UI, API, route, dependencies or deploy modifications.

Seven client unit tests simulate transport, concurrency, dispatch error, decode/termination race, stale events, messageerror, timeout and timer cleanup; two worker handler tests simulate success/failure and bitmap ownership. Existing real-worker E2E, metadata fallback and blob lifecycle remain enabled. Tests are mocked at the transport/canvas boundary for deterministic failure injection; not evidence of actual browser crash/peak memory behavior. New CI pending: 79 unit, 282 E2E, 30 performance samples expected. No local full build/test or production execution. Rollback: revert this PR; no migration.

## Remaining approvals

P2.4 audit deliverable is this inventory; merge only after new CI and owner review. Keep V1 branches untouched. P0 actual production smoke/release identity, live backend, manual device/accessibility, field CWV/Lighthouse and Search Console still open. Recommend owner prioritize operational readiness/rollback design or the outstanding P0/P1 gates before new product features. No deploy configuration changes, production requests, branch deletion, or automatic merge.
