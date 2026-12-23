# Maple Vision development instructions

## Scope and safety

- Maple Vision is a browser-based MapleStory Classic scroll-tooltip scanner for Chrome and Edge on Windows. Its supported inputs are user-selected screen sharing and local images. Inventory items and quantities require human verification.
- Screen observation must stay browser-only and read-only. Never read game memory, inject code, intercept packets, simulate game inputs, automate gameplay, or evade protected capture or anti-cheat.
- Keep screenshots, crops, OCR text from user images, labeled regression datasets, and benchmark reports local unless the user explicitly approves sharing. Never commit private data, credentials, sync tokens, or inventory exports. Synthetic fixtures must be clearly marked and must never be presented as game screenshots or measured game OCR accuracy.
- Do not add paid services, telemetry, or cloud dependencies without approval. Keep the optional Google Sheets sync user-triggered and limited to inventory item data. The existing Tesseract asset downloads carry engine and language files. Preserve the Windows launcher. Do not imply Nexon approval.

## Architecture

- `src/main.tsx` owns the scanner UI, capture lifecycle, review, and explicit save actions.
- `src/ocr/` holds pixel geometry and preprocessing, the Tesseract worker adapter, OCR text normalization, and distinct candidate validation. `src/recognition.ts` selects a name only when the text yields one unique candidate. Use the shared pipeline for the scanner and image benchmark.
- `src/inventory.ts` owns inventory invariants and the CSV format. Preserve the existing localStorage schema and import compatibility, or provide a tested migration.
- `src/benchmark.ts` contains fixture validation and scoring. `src/benchmarkPage.tsx` reads selected fixture files in the browser. See [fixture format](fixtures/README.md).
- `google-apps-script/Code.gs` is the optional snapshot receiver. Its publicly reachable deployment and opaque browser response are documented in the README.

## Validation and pull requests

- Use a supported Node LTS release. CI uses Node 24 on Windows and Linux. Install the locked versions with `npm ci` and commit the lockfile when dependencies change. Use `npm.cmd` in Windows PowerShell if npm's PowerShell script is blocked.
- Run `npm run build` and `npm test` before opening a PR. Include regression tests for modified parsing, OCR pipeline contracts, data handling, and scoring. Keep unit tests deterministic and independent of external downloads, screen sharing, and private datasets. Never weaken tests to improve benchmark numbers.
- For OCR tuning, compare the same labeled fixtures and report sample counts, operational errors, exact-match accuracy, false positives, false negatives, and latency. Include device/browser details where latency matters.
- Use a review branch. Include a summary, validation and benchmark results, limitations, and follow-up tasks in the PR. Keep changes scoped and leave merging to a human reviewer.
