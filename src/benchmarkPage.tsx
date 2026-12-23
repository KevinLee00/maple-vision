import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { parseDataset, runBenchmark } from './benchmark';
import { downloadJson } from './download';
import { createOcrEngine } from './ocr/engine';
import { scanImage } from './ocr/pipeline';
import './style.css';

type Report = Awaited<ReturnType<typeof runBenchmark>>;
const show = (name: string | null) => name ?? '(no scroll)';

function BenchmarkPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState('Select a fixture manifest and any images it references.');
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const busy = useRef(false);

  async function run() {
    if (busy.current) return;
    busy.current = true;
    setRunning(true);
    setReport(null);
    let engine: ReturnType<typeof createOcrEngine> | undefined;
    try {
      const manifests = files.filter(file => file.name.toLowerCase().endsWith('.json'));
      if (manifests.length !== 1) throw new Error('Select exactly one JSON fixture manifest.');
      const dataset = parseDataset(await manifests[0].text());
      const byName = new Map(files.map(file => [file.name, file]));
      for (const fixture of dataset.cases) {
        if ('image' in fixture && !byName.has(fixture.image)) throw new Error('Missing image ' + fixture.image + '.');
      }
      setStatus('Running ' + dataset.cases.length + ' cases. The first image may require loading OCR assets.');
      if (dataset.mode === 'image') engine = createOcrEngine();
      const result = await runBenchmark(dataset, async fixture => {
        const file = 'image' in fixture ? byName.get(fixture.image)! :
          new Blob([Uint8Array.from(atob(fixture.imageData.split(',')[1]), char => char.charCodeAt(0))], { type: 'image/png' });
        const bitmap = await createImageBitmap(file);
        try {
          const crop = ('crop' in fixture && fixture.crop) || { x: 0, y: 0, w: bitmap.width, h: bitmap.height };
          if (crop.x + crop.w > bitmap.width || crop.y + crop.h > bitmap.height) {
            throw new Error('Fixture crop extends past the image.');
          }
          return await scanImage(bitmap, bitmap.width, bitmap.height, crop, engine!.recognize);
        } finally {
          bitmap.close();
        }
      }, completed => setStatus('Processed ' + completed + ' of ' + dataset.cases.length + ' cases.'));
      setReport(result);
      setStatus(result.errors ? 'Benchmark finished with processing errors. Review individual cases below.' : 'Benchmark finished.');
    } catch (error) {
      setStatus(String(error));
    } finally {
      await engine?.dispose();
      setRunning(false);
      busy.current = false;
    }
  }

  const latency = (ms: number | null) => ms === null ? '—' : ms.toFixed(1) + ' ms';
  return <main>
    <header><h1>OCR benchmark</h1><a href="./">Back to scanner</a></header>
    <section className="panel">
      <label className="field">Fixture manifest and referenced images
        <input type="file" accept=".json,.png,.jpg,.jpeg,.webp" multiple disabled={running}
          onChange={event => { setFiles(Array.from(event.target.files ?? [])); setReport(null); }} />
      </label>
      <p className="hint">Select the JSON file and its images together. Files are read locally.</p>
      <div className="toolbar">
        <button disabled={running || !files.length} onClick={() => void run()}>Run benchmark</button>
        {report && <button className="secondary" onClick={() => downloadJson(report, 'maple-ocr-benchmark-private.json')}>Download report</button>}
      </div>
      <div className="status" role="status">{status}</div>
      {report && <>
        <h2>{report.source === 'synthetic' ? 'Synthetic infrastructure results' : 'Private fixture results'}</h2>
        <p>Mode {report.mode} · evaluated {report.evaluated}/{report.total} · errors {report.errors}</p>
        <p>Exact matches {report.exactMatches} · accuracy {report.exactMatchAccuracy === null ? '—' : (100 * report.exactMatchAccuracy).toFixed(1) + '%'}
          {' · false positives '}{report.falsePositives}{' · false negatives '}{report.falseNegatives}</p>
        <p>Mean latency {latency(report.latencyMs.mean)} · p95 {latency(report.latencyMs.p95)}</p>
        {report.results.map(row => <details key={row.id} open={Boolean(row.error) || row.actual !== row.expected || undefined}>
          <summary>{row.id} · {row.error ? 'Processing error' : row.actual === row.expected ? 'Match' : 'Mismatch'} · {latency(row.durationMs)}</summary>
          <p>Expected {show(row.expected)} · recognized {row.error ? 'unavailable' : show(row.actual)}</p>
          <pre>{row.error || row.text || '(empty OCR text)'}</pre>
        </details>)}
      </>}
    </section>
  </main>;
}

createRoot(document.getElementById('root')!).render(<BenchmarkPage />);
