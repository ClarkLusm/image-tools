# P4.QA.3 — Firefox file picker reliability (A03)

Base `34ab4c31883002385f06a49bdc7c65b7e809efb1` (PR #30 merged). PR #31 independent, still open/running at branch creation.

## Evidence
- PR #28 earlier failed run: job 145168306734, native picker flake.
- PR #29 successful run 47376058428: job 145191336561, 371 passed + 1 retry.
- PR #30 successful combined run 47388082181: job 145233720374, 395 passed + 1 retry.
- All three logs identify e2e/uploader.spec.ts:30 (waiting for "filechooser" for the third open, after invalid.txt rejection and first.png preview preservation). The timeout is not an image decode error. Logs alone do not prove whether Gecko, Playwright or dropzone dialog lifecycle is the root cause. Trace files referenced in logs were not inspected.
- Existing UploaderCore uses react-dropzone open/getInputProps for native selection, as well as drag-and-drop. The proposed mitigation removes dialog lifecycle coupling, uses a persistent native input and consumes/clears its FileList synchronously, including rejection. Native button activation calls input.click synchronously with user gesture. No artificial delay, retry, forced click, or replacement with direct setInputFiles in picker tests. Prevent clicks before hydration. Drag/drop remains react-dropzone; native selection shares the existing MIME/extension, count and size validation used by paste, plus original total-size check. Empty selection leaves previous preview/error intact. File input remains hidden from accessibility tree and tab order; native buttons remain keyboard controls. No extra Blob URLs.

## Verification
Keep the original first/select/rejected-replace/valid-replace native chooser test, add empty input assertion after rejection. Add one stress case per browser (no test retries, 5 invalid/valid same-name cycles, mouse and keyboard, simulated empty selection, actual filechooser event each time). Attach event diagnostics for button/input click, change/cancel, count, activation and timing; no file contents or names recorded. 90s overall stress budget, 8s per chooser, original timeout unchanged. Existing clipboard, DnD, batch, validation and lifecycle tests preserved. Expected 118 unit, 399 E2E on this branch (405 E2E and 122 unit if #31 also integrated). CI pending. No full local browser run, manual OS file-picker/cancel verification or screenshot review. If failure persists inspect diagnostics and trace; do not mark A03 closed without clean evidence. No dependency/API/worker/SEO/deploy changes. Revert focused PR; no migration. Main auto-deploys, owner review required.
