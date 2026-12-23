# Maple Vision — Windows prototype

A browser-based MapleStory Classic scroll scanner using screen sharing, screenshot uploads, Tesseract.js OCR, and local inventory storage. It does not access game process memory, intercept game traffic, or automate inputs.

**Not authorized or endorsed by Nexon.** Even passive OCR may fall under broad game-tool restrictions.

## Run on Windows

Install Node.js LTS, then in PowerShell from the project folder run:

    npm.cmd install
    npm.cmd run dev

Open http://127.0.0.1:5173 in Chrome or Edge. Alternatively double-click start-windows.cmd after extracting the repository.

## Usage

1. Upload a screenshot with a visible scroll tooltip, or share the game window using the browser screen-sharing API.
2. Hover the scroll manually. Use the tooltip-area crop and scan the current frame. Check the OCR text in the troubleshooting panel.
3. Review/correct the detected name and manually enter the stack quantity.
4. Save/replace the quantity in the browser inventory. Data persists in localStorage.
5. Export CSV for Google Sheets or use optional Google Apps Script sync.

## Current limitations

- OCR recognition is experimental and not calibrated against actual MapleStory Classic screenshots.
- Quantities are entered manually; slot-to-tooltip mapping is not implemented.
- Auto scan samples frames rather than automatically moving the mouse.
- No equipment stats, real-time prices, or complete inventory reconciliation.
- Some game windows may not be capturable; do not bypass protected capture/anti-cheat.

## Google Sheets sync

The simplest approach is Export CSV → import the CSV into Google Sheets.

For optional sync, paste google-apps-script/Code.gs into a bound Apps Script project, set Script Property SYNC_TOKEN to a long random token, deploy the script as a web app (Execute as Me; access Anyone), then put the /exec URL and token in the scanner. This is a basic, internet-exposed token-protected endpoint, not robust authentication. It replaces the Inventory tab when invoked. Always verify the rows after syncing because the browser cannot confirm the no-CORS request completed.

Never commit tokens, local inventory exports, or screenshots.
