# Maple Vision

Maple Vision is a browser-based MapleStory Classic scroll scanner for Windows. It reads user-selected screen shares or local screenshots, proposes scroll names with Tesseract.js, and stores verified inventory in the browser. No Nexon approval has been confirmed.

## Run on Windows

Install a supported Node.js LTS release (CI uses Node 24), then double-click `start-windows.cmd` or run these commands in PowerShell.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [Maple Vision](http://127.0.0.1:5173) in Chrome or Edge. In the scanner, select **Open screenshot** or start browser screen sharing and manually hover over a scroll. Drag a tight crop with **Select tooltip area**, then use **Scan current frame**. Review the recognized name, enter a quantity, and save it. Saving a previously listed scroll replaces its quantity.

Use **Inspect last OCR result** to see recognized text and the selected crop. Pause auto scan, enter the correct scroll name or mark the crop as containing no scroll, and choose **Download private fixture**. The local JSON download contains the cropped PNG and expected label. OCR frames stay inside the browser. Tesseract may download engine and language assets on first use.

## Development and benchmark

```powershell
npm.cmd run build
npm.cmd test
```

From the scanner, open **OCR benchmark** and select a fixture manifest with any referenced images. See the [fixture format and scoring rules](fixtures/README.md), the [current baseline and limitations](docs/baseline.md), and [development instructions](AGENTS.md).

## Google Sheets

Export CSV to import the inventory into Sheets. The versioned CSV includes an import-format column to preserve values when round-tripping into Maple Vision.

For optional automatic transfer after a button click, paste [Code.gs](google-apps-script/Code.gs) into a bound Apps Script project. Set the `SYNC_TOKEN` Script Property to a private random token, deploy as a web app using **Execute as Me** and **Anyone** access, and enter the `/exec` URL and token in the scanner. Anyone who obtains the token can replace the Inventory tab. Verify the sheet after syncing because the browser cannot read the response.

Keep tokens, inventory exports, screenshots, private fixture manifests, and benchmark reports out of Git.
