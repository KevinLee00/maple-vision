# Maple Scroll Scanner 0.1.1 — OCR diagnostics

- Requests a 1920×1080 ideal capture size where the browser/OS can provide it; actual output is displayed.
- Displays the true source frame dimensions (different from the scaled-down page preview).
- Upscales a selected tooltip rectangle by up to 3× with nearest-neighbor scaling before OCR.
- Reports the OCR engine's confidence and distinguishes OCR failures from parsing failures.

## How to use
1. Extract the ZIP into a fresh directory (do not run from inside the archive).
2. Run `start-windows.cmd` and open the printed localhost address.
3. Capture the game, hover over a scroll and click **Scan current frame** to see capture resolution.
4. Select a **tight tooltip area**, hover over the scroll again, and scan.
5. Expand **Show OCR text**. If text is garbled, capture/OCR still needs calibration. If text is readable but no scroll is identified, the parser needs work.

Note: An ideal capture size is a *request*, not a guarantee, and upscaling cannot restore missing detail. Actual live game compatibility and OCR accuracy have not been verified. The game publisher has not approved the tool.
