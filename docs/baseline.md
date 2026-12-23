# Development baseline

The original `main` at `0b274e4` built with Node 26.15.1, npm 11.21.3, TypeScript 5.8.3, and Vite 6.4.6 after dependency installation. It had no lockfile, automated tests, CI, or reproducible OCR measurement. The TypeScript check reported no errors. Non-null assertions around canvas operations and unchecked JSON-to-inventory casts still let runtime failures through.

| Audit finding | Foundation change |
| --- | --- |
| Failed or ambiguous scans could leave a previous name in the save field. The parser accepted title fragments and picked the longest match. | Clear previous OCR-derived drafts when scanning, preserve manual edits, and suggest a name only when one distinct full-title candidate validates. |
| Crop geometry could drift in letterboxed previews. Opening an image reused the previous crop through a stale state closure, and full frames bypassed the pixel budget. | Align the canvas with its displayed pixels, reset crops for changed sources or dimensions, add explicit screenshot rescanning, and bound OCR image size. |
| UI code mixed crop drawing, worker initialization, recognition, acceptance, and inventory writes. Worker trouble could leave scanning hung. | Split the OCR stages, bound per-scan time, and reuse the stages in the benchmark. A selected crop remains available for local export when OCR fails. |
| Corrupt stored shapes, fractional or oversized quantities, and partial CSV imports could produce invalid inventory. CSV imports discarded source and update metadata. | Validate storage and quantities, preserve CSV metadata, and validate imports fully before replacing inventory. The versioned CSV format escapes spreadsheet formula prefixes and imports prior four-column exports. |
| The Windows launcher installed unpinned dependency versions. | Lock dependency versions and use `npm ci` for new launcher installs. CI runs builds and tests on Windows and Linux. |

The public fixture has five synthetic text cases covering normalization, special titles, unrelated text, missing prefixes, and ambiguous input. All five are expected to match. This fixture measures parser and scoring behavior. No labeled gameplay screenshots or live game capture were available for this baseline, so real OCR accuracy, false positive rates, and latency are unmeasured.

## Outstanding limitations and follow-up

1. Collect an explicitly approved, private labeled corpus. Include common and rare scrolls, similar non-scroll tooltips, multiple display resolutions and UI scales, and difficult crops. Establish a baseline and a separate holdout set before changing heuristics.
2. Verify capture and crop alignment in Windows Chrome and Edge against user-provided Windows sessions. Capture depends on what the browser and OS expose. Do not work around protected capture.
3. Expand the accepted scroll grammar from fixtures. The current parser supports a bounded set of English single-line title patterns. It may reject wrapped titles and variants with effects or success rates beyond that grammar.
4. Measure OCR preprocessing and page segmentation on the same dataset. Startup can need the existing Tesseract core and language downloads. Timing varies with cache state and hardware.
5. Quantities remain manual. The browser has no slot association or inventory reconciliation. Storage is browser-profile and origin specific.
6. Optional Apps Script sync retains its token-protected deployment and opaque response. A real Sheets deployment and sync remain manual verification steps.
