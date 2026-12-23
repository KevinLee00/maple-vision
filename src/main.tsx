import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { downloadJson, downloadFile } from './download';
import { exportInventory, importInventory, MAX_QUANTITY, readStoredItems, STORAGE, upsertItem, validQuantity, type Item } from './inventory';
import { createOcrEngine, type OcrOutput } from './ocr/engine';
import { scanImage } from './ocr/pipeline';
import { type Rect } from './ocr/preprocess';
import './style.css';

const SETTINGS = 'maple-scroll-scanner-settings-v1';
const timestamp = () => new Date().toISOString();
const newId = () => crypto.randomUUID();

function readItems() {
  try { return readStoredItems(localStorage.getItem(STORAGE)); }
  catch { return []; }
}

function readSheetUrl() {
  try {
    const { sheetUrl } = JSON.parse(localStorage.getItem(SETTINGS) ?? '{}');
    return typeof sheetUrl === 'string' ? sheetUrl : '';
  } catch { return ''; }
}

function App() {
  const [items, setItems] = useState<Item[]>(readItems);
  const [status, setStatus] = useState('Ready. Start screen sharing or open a screenshot.');
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<(OcrOutput & { name: string | null }) | null>(null);
  const [tooltip, setTooltip] = useState<HTMLCanvasElement | null>(null);
  const [resolution, setResolution] = useState('');
  const [candidate, setCandidate] = useState('');
  const [fixtureLabel, setFixtureLabel] = useState('');
  const [negativeFixture, setNegativeFixture] = useState(false);
  const [qty, setQty] = useState(1);
  const [search, setSearch] = useState('');
  const [auto, setAuto] = useState(false);
  const [intervalSec, setIntervalSec] = useState(3);
  const [roi, setRoi] = useState<Rect | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [sheetUrl, setSheetUrl] = useState(readSheetUrl);
  const [sheetToken, setSheetToken] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const engine = useRef<ReturnType<typeof createOcrEngine> | null>(null);
  const busy = useRef(false);
  const sourcePending = useRef(false);
  const draftEdited = useRef(false);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const initialItems = useRef(items);

  useEffect(() => {
    if (initialItems.current === items) return;
    try { localStorage.setItem(STORAGE, JSON.stringify(items)); }
    catch { setStatus('Could not persist the inventory. Export CSV to save a copy.'); }
  }, [items]);

  useEffect(() => {
    try { localStorage.setItem(SETTINGS, JSON.stringify({ sheetUrl })); }
    catch { setStatus('Could not save the Google Sheets URL in this browser.'); }
  }, [sheetUrl]);

  useEffect(() => () => {
    stream.current?.getTracks().forEach(track => track.stop());
    void engine.current?.dispose();
  }, []);

  function updatePreview(source: CanvasImageSource, width: number, height: number, label: string) {
    const frame = canvas.current!;
    const resized = frame.width !== width || frame.height !== height;
    if (resized) {
      frame.width = width;
      frame.height = height;
      setRoi(null);
    }
    const context = frame.getContext('2d');
    if (!context) throw new Error('Canvas rendering is unavailable.');
    context.clearRect(0, 0, width, height);
    context.drawImage(source, 0, 0);
    setResolution(width + ' × ' + height + ' px (' + label + ')');
    return resized;
  }

  function stop() {
    const previous = stream.current;
    stream.current = null;
    previous?.getTracks().forEach(track => track.stop());
    if (video.current) video.current.srcObject = null;
    setRunning(false);
    setAuto(false);
    setStatus('Screen sharing stopped.');
  }

  async function start() {
    if (sourcePending.current || busy.current || stream.current) return;
    sourcePending.current = true;
    setLoading(true);
    try {
      const next = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 5, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
      });
      stream.current = next;
      const player = video.current;
      if (!player) { stop(); return; }
      player.srcObject = next;
      await player.play();
      const track = next.getVideoTracks()[0];
      if (track.readyState === 'ended') throw new Error('The shared video ended.');
      track.addEventListener('ended', () => { if (stream.current === next) stop(); }, { once: true });
      updatePreview(player, player.videoWidth, player.videoHeight, 'source frame');
      setRoi(null);
      setSelecting(false);
      setRunning(true);
      setStatus('Sharing started. Hover over a scroll, then scan the current frame or enable auto scan.');
    } catch (error) {
      stop();
      setStatus('Capture not started: ' + String(error));
    } finally {
      sourcePending.current = false;
      setLoading(false);
    }
  }

  async function scanFrame() {
    if (busy.current || sourcePending.current || selecting || !resolution) return;
    busy.current = true;
    setScanning(true);
    setResult(null);
    setTooltip(null);
    setFixtureLabel('');
    setNegativeFixture(false);
    if (!draftEdited.current) setCandidate('');
    try {
      const frame = canvas.current!;
      const player = video.current;
      const resized = stream.current && player?.videoWidth
        ? updatePreview(player, player.videoWidth, player.videoHeight, 'source frame') : false;
      const crop = resized ? null : roi;
      if (!engine.current) {
        setStatus('Loading local OCR engine (first run downloads OCR assets)…');
        engine.current = createOcrEngine();
      }
      const next = await scanImage(frame, frame.width, frame.height, crop, engine.current.recognize, setTooltip);
      setResult(next);
      setFixtureLabel(next.name ?? '');
      if (!draftEdited.current) setCandidate(next.name ?? '');
      setStatus(next.name ? 'Possible scroll detected. Verify the name before saving.' :
        'No unambiguous scroll name found. Select a tight crop and inspect the OCR details.');
    } catch (error) {
      setStatus('OCR error: ' + String(error));
    } finally {
      busy.current = false;
      setScanning(false);
    }
  }

  useEffect(() => {
    if (!auto || !running || selecting) return;
    const timer = setInterval(() => void scanFrame(), intervalSec * 1000);
    return () => clearInterval(timer);
  }, [auto, running, intervalSec, roi, resolution, selecting]);

  async function openScreenshot(file: File) {
    if (busy.current || sourcePending.current) return;
    sourcePending.current = true;
    setLoading(true);
    try {
      const bitmap = await createImageBitmap(file);
      try {
        if (stream.current) stop();
        updatePreview(bitmap, bitmap.width, bitmap.height, 'opened image');
        setRoi(null);
        setSelecting(false);
        setResult(null);
        setTooltip(null);
        if (!draftEdited.current) setCandidate('');
        setStatus('Screenshot opened. Select the tooltip area or scan the current frame.');
      } finally { bitmap.close(); }
    } catch (error) {
      setStatus('Could not read screenshot: ' + String(error));
    } finally {
      sourcePending.current = false;
      setLoading(false);
    }
  }

  function pointerCoords(event: PointerEvent<HTMLCanvasElement>) {
    const frame = event.currentTarget;
    const bounds = frame.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * frame.width / bounds.width;
    const y = (event.clientY - bounds.top) * frame.height / bounds.height;
    return { x: Math.max(0, Math.min(frame.width, x)), y: Math.max(0, Math.min(frame.height, y)) };
  }

  function finishSelection(event: PointerEvent<HTMLCanvasElement>) {
    if (!drag.current) return;
    const a = drag.current;
    const b = pointerCoords(event);
    drag.current = null;
    const crop = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
    if (crop.w >= 2 && crop.h >= 2) {
      setRoi(crop);
      setStatus('Tooltip crop selected. Scan the current frame to analyze it.');
    }
    setSelecting(false);
  }

  function addItem() {
    const name = candidate.trim();
    if (!name || name.length > 180 || !validQuantity(qty)) {
      setStatus('Enter a valid name and a whole quantity from 1 to ' + MAX_QUANTITY + '.');
      return;
    }
    const item: Item = { id: newId(), name, qty, updatedAt: timestamp(), source: name === result?.name ? 'ocr' : 'manual' };
    setItems(previous => upsertItem(previous, item));
    draftEdited.current = false;
    setStatus('Saved ' + name + ' ×' + qty + '. Re-scanning the same item will replace its quantity.');
  }

  async function importCSV(file: File) {
    try {
      const imported = importInventory(await file.text(), newId);
      if (!confirm('Replace the local inventory with ' + imported.length + ' entries from this CSV?')) return;
      setItems(imported);
      setStatus('Imported ' + imported.length + ' entries.');
    } catch (error) { setStatus(String(error)); }
  }

  function exportFixture() {
    const expected = negativeFixture ? null : fixtureLabel.trim();
    if (!tooltip || expected === '') return;
    try {
      const id = 'tooltip-' + newId();
      downloadJson({
        version: 1, source: 'private', mode: 'image',
        cases: [{ id, expected, imageData: tooltip.toDataURL('image/png') }],
      }, id + '.json');
      setStatus('Private fixture downloaded with the cropped PNG and expected label.');
    } catch (error) { setStatus('Could not export the fixture: ' + String(error)); }
  }

  async function sync() {
    const url = sheetUrl.trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) {
      setStatus('Enter a valid Google Apps Script web app URL.');
      return;
    }
    if (!sheetToken || items.length > 2000) {
      setStatus('Sheets sync requires a shared token and no more than 2,000 items.');
      return;
    }
    try {
      const body = JSON.stringify({ token: sheetToken, items: items.map(({ name, qty, updatedAt }) => ({ name, qty, updatedAt })) });
      await fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body });
      setStatus('Sync request sent. Check the sheet to confirm receipt.');
    } catch (error) { setStatus('Sync could not be sent: ' + String(error)); }
  }

  return <main>
    <header>
      <div><h1>Maple Scroll Scanner</h1><p>Read-only OCR inventory helper · local-first prototype</p></div>
      <a href="./benchmark.html">OCR benchmark</a>
    </header>
    <section className="warning"><strong>Use at your own discretion.</strong> Nexon has not confirmed that browser capture is permitted.</section>
    <div className="columns">
      <section className="panel">
        <h2>1. Capture &amp; recognize</h2>
        <div className="toolbar">
          <button disabled={!running && (loading || scanning)} onClick={() => running ? stop() : void start()}>
            {running ? 'Stop sharing' : 'Start screen sharing'}
          </button>
          <button className="secondary" disabled={!resolution || scanning || loading || selecting} onClick={() => void scanFrame()}>Scan current frame</button>
          <label className="file">Open screenshot
            <input accept="image/*" type="file" disabled={scanning || loading} onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void openScreenshot(file);
            }} />
          </label>
        </div>
        <p className="hint">Hover over a scroll manually. Keep the tooltip in a consistent area when using auto scan.</p>
        <div className="toolbar">
          <label><input type="checkbox" checked={auto} disabled={!running} onChange={event => setAuto(event.target.checked)} /> Auto scan</label>
          <label>Every <select value={intervalSec} onChange={event => setIntervalSec(Number(event.target.value))}>
            <option value="2">2 sec</option><option value="3">3 sec</option><option value="5">5 sec</option>
          </select></label>
          <button className="secondary" disabled={!resolution || loading || scanning} onClick={() => {
            if (roi) setRoi(null);
            else { drag.current = null; setSelecting(!selecting); }
          }}>{selecting ? 'Cancel crop' : roi ? 'Reset crop' : 'Select tooltip area'}</button>
        </div>
        <div className="preview">
          <video ref={video} muted playsInline />
          <canvas ref={canvas} className={selecting ? 'selecting' : ''} onPointerDown={event => {
            if (!selecting || !event.isPrimary) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = pointerCoords(event);
          }} onPointerUp={event => { if (selecting && event.isPrimary) finishSelection(event); }}
            onPointerCancel={() => { drag.current = null; setSelecting(false); }} />
          <div className="preview-caption">{roi ? 'Tooltip region selected' : 'Frame preview · select a tooltip area, then drag on the frame'}</div>
        </div>
        <p className="hint"><strong>Capture resolution:</strong> {resolution || 'Not captured yet'}
          {result ? ' · Last OCR confidence: ' + Math.round(result.confidence) + '%' : ''}</p>
        <div className="status" role="status">{scanning ? 'Scanning… ' : ''}{status}</div>
        <details>
          <summary>Inspect last OCR result</summary>
          <p className="hint">{result ? 'Detected name: ' + (result.name ?? 'none') : 'No OCR result yet.'}</p>
          {result?.name && result.name !== candidate && <button className="secondary" onClick={() => {
            draftEdited.current = false;
            setCandidate(result.name ?? '');
          }}>Use detected name</button>}
          <pre>{result?.text || 'No OCR text.'}</pre>
          {tooltip && <>
            <canvas className="tooltip-preview" aria-label="Tooltip crop from the last scan" ref={preview => {
              if (preview) {
                preview.width = tooltip.width;
                preview.height = tooltip.height;
                preview.getContext('2d')?.drawImage(tooltip, 0, 0);
              }
            }} />
            <label className="field">Expected scroll name for private fixture
              <input value={fixtureLabel} disabled={negativeFixture || scanning} onChange={event => setFixtureLabel(event.target.value)} />
            </label>
            <div className="toolbar">
              <label><input type="checkbox" checked={negativeFixture} disabled={scanning}
                onChange={event => setNegativeFixture(event.target.checked)} /> No scroll in crop</label>
              <button className="secondary" disabled={auto || scanning || (!negativeFixture && !fixtureLabel.trim())}
                onClick={exportFixture}>Download private fixture</button>
            </div>
            {auto && <p className="hint">Pause auto scan to label and download this fixture.</p>}
          </>}
        </details>
      </section>
      <section className="panel">
        <h2>2. Verify &amp; save a scroll</h2>
        <label className="field">Scroll name
          <input maxLength={180} value={candidate} onChange={event => {
            draftEdited.current = true;
            setCandidate(event.target.value);
          }} placeholder="Scroll for Gloves for ATT 60%" />
        </label>
        <label className="field">Quantity (manual)
          <input type="number" min="1" max={MAX_QUANTITY} step="1" value={qty || ''} onChange={event => setQty(Number(event.target.value))} />
        </label>
        <button onClick={addItem} disabled={!candidate.trim()}>Save / replace quantity</button>
        <p className="hint">Verify the recognized name and enter the stack quantity. Repeated hovers do not increment your inventory.</p>

        <h2>3. Inventory ({items.length})</h2>
        <input aria-label="Search inventory" placeholder="Filter scrolls" value={search} onChange={event => setSearch(event.target.value)} />
        <div className="inventory">
          {items.filter(item => item.name.toLowerCase().includes(search.toLowerCase())).map(item =>
            <InventoryEntry key={item.id} item={item} onQuantity={quantity => {
              const updatedAt = timestamp();
              setItems(previous => previous.map(row => row.id === item.id ? { ...row, qty: quantity, updatedAt } : row));
            }} onDelete={() => setItems(previous => previous.filter(row => row.id !== item.id))} />)}
          {!items.length && <p className="hint">No items saved yet.</p>}
        </div>
        <div className="toolbar">
          <button className="secondary" disabled={!items.length} onClick={() =>
            downloadFile(new Blob([exportInventory(items)], { type: 'text/csv' }), 'maple-scroll-inventory.csv')}>Export CSV</button>
          <label className="file">Import CSV<input type="file" accept=".csv,text/csv" onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void importCSV(file);
          }} /></label>
          <button className="danger" onClick={() => { if (confirm('Clear the entire local inventory?')) setItems([]); }}>Clear</button>
        </div>
        <details>
          <summary>Optional Google Sheets sync</summary>
          <p className="hint">Sync sends a replacement snapshot when you click the button. Check the sheet after syncing.</p>
          <label className="field">Apps Script web app URL
            <input value={sheetUrl} onChange={event => setSheetUrl(event.target.value)} placeholder="https://script.google.com/macros/s/.../exec" />
          </label>
          <label className="field">Sync token (kept in this browser session)
            <input type="password" value={sheetToken} onChange={event => setSheetToken(event.target.value)} />
          </label>
          <button disabled={!items.length} onClick={() => void sync()}>Send snapshot to Sheets</button>
        </details>
      </section>
    </div>
    <footer>Frames stay inside the browser. OCR downloads engine assets on first use. Sheets sync sends item data when requested.</footer>
  </main>;
}

function InventoryEntry({ item, onQuantity, onDelete }: { item: Item; onQuantity: (qty: number) => void; onDelete: () => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return <div className="entry">
    <div><strong>{item.name}</strong><small>Updated {new Date(item.updatedAt).toLocaleString()}</small></div>
    <div className="actions">
      <input aria-label={'Quantity for ' + item.name} type="number" min="1" max={MAX_QUANTITY} step="1"
        value={draft ?? item.qty} onChange={event => setDraft(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
        onBlur={() => {
          const quantity = Number(draft);
          if (validQuantity(quantity) && quantity !== item.qty) onQuantity(quantity);
          setDraft(null);
        }} />
      <button className="danger" aria-label={'Delete ' + item.name} onClick={onDelete}>×</button>
    </div>
  </div>;
}

createRoot(document.getElementById('root')!).render(<App />);
