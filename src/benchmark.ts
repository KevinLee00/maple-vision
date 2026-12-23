import { parseScrollName } from './recognition';
import { type Rect } from './ocr/preprocess';

type Expected = string | null;
type FixtureBase = { id: string; expected: Expected };
type Fixture = FixtureBase & (
  { text: string } |
  { image: string; crop: Rect | null } |
  { imageData: string }
);
type Dataset = { version: 1; source: 'synthetic' | 'private'; mode: 'text' | 'image'; cases: Fixture[] };
type Observation = { name: Expected; text: string; confidence: number | null };
type Result = FixtureBase & { actual: Expected; text: string; confidence: number | null; durationMs: number; error?: string };

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a JSON object.');
  return value as Record<string, unknown>;
}

function parseCrop(value: unknown): Rect | null {
  if (value === undefined) return null;
  const { x, y, w, h } = record(value);
  if (typeof x !== 'number' || typeof y !== 'number' || typeof w !== 'number' || typeof h !== 'number' ||
      ![x, y, w, h].every(Number.isSafeInteger) || x < 0 || y < 0 || w < 1 || h < 1) {
    throw new Error('Crop coordinates must be nonnegative integers with positive width and height.');
  }
  return { x, y, w, h };
}

export function parseDataset(json: string): Dataset {
  const { version, source, mode, cases } = record(JSON.parse(json.replace(/^\ufeff/, '')));
  if (version !== 1 || (source !== 'synthetic' && source !== 'private') ||
      (mode !== 'text' && mode !== 'image') || (mode === 'text' && source !== 'synthetic') ||
      !Array.isArray(cases) || !cases.length) {
    throw new Error('Expected a version 1 fixture manifest with a supported source, mode, and at least one case.');
  }
  const ids = new Set<string>();
  const parsed = cases.map((entry): Fixture => {
    const { id, expected, text, image, imageData, crop } = record(entry);
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/i.test(id) || ids.has(id) ||
        (expected !== null && (typeof expected !== 'string' || !expected.trim() || expected.trim() !== expected))) {
      throw new Error('Each fixture needs a unique ID and an exact expected name or null.');
    }
    ids.add(id);
    if (mode === 'text' && typeof text === 'string' && image === undefined && imageData === undefined && crop === undefined) {
      return { id, expected, text };
    }
    if (mode === 'image' && text === undefined) {
      if (typeof image === 'string' && /^[a-z0-9][a-z0-9_. -]*\.(png|jpe?g|webp)$/i.test(image) && imageData === undefined) {
        return { id, expected, image, crop: parseCrop(crop) };
      }
      if (typeof imageData === 'string' && /^data:image\/png;base64,[a-z0-9+/]+=*$/i.test(imageData) &&
          image === undefined && crop === undefined) {
        return { id, expected, imageData };
      }
    }
    throw new Error('Invalid input for fixture ' + id + '.');
  });
  return { version, source, mode, cases: parsed };
}

export async function runBenchmark(
  dataset: Dataset,
  recognize: (fixture: Exclude<Fixture, { text: string }>) => Promise<Observation>,
  onProgress: (completed: number) => void = () => {},
  now: () => number = () => performance.now(),
) {
  const results: Result[] = [];
  for (const fixture of dataset.cases) {
    const started = now();
    const { id, expected } = fixture;
    try {
      const result = 'text' in fixture
        ? { name: parseScrollName(fixture.text), text: fixture.text, confidence: null }
        : await recognize(fixture);
      results.push({ id, expected, actual: result.name, text: result.text, confidence: result.confidence, durationMs: now() - started });
    } catch (error) {
      results.push({ id, expected, actual: null, text: '', confidence: null, durationMs: now() - started, error: String(error) });
    }
    onProgress(results.length);
  }

  const evaluated = results.filter(row => !row.error);
  const exactMatches = evaluated.filter(row => row.actual === row.expected).length;
  const durations = evaluated.map(row => row.durationMs).sort((a, b) => a - b);
  return {
    version: 1,
    source: dataset.source,
    mode: dataset.mode,
    total: results.length,
    evaluated: evaluated.length,
    errors: results.length - evaluated.length,
    exactMatches,
    exactMatchAccuracy: evaluated.length ? exactMatches / evaluated.length : null,
    falsePositives: evaluated.filter(row => row.actual !== null && row.actual !== row.expected).length,
    falseNegatives: evaluated.filter(row => row.expected !== null && row.actual !== row.expected).length,
    latencyMs: {
      mean: durations.length ? durations.reduce((sum, value) => sum + value, 0) / durations.length : null,
      p95: durations[Math.ceil(durations.length * 0.95) - 1] ?? null,
    },
    results,
  };
}
