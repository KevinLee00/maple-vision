import { expect, it, vi } from 'vitest';
import { parseDataset, runBenchmark } from '../src/benchmark';
import fixture from '../fixtures/synthetic-text.json';

it('runs the synthetic text fixture without invoking the OCR worker', async () => {
  const recognize = vi.fn();
  const report = await runBenchmark(parseDataset(JSON.stringify(fixture)), recognize);
  expect(report).toMatchObject({ source: 'synthetic', mode: 'text', total: 5, exactMatches: 5, exactMatchAccuracy: 1, errors: 0 });
  expect(recognize).not.toHaveBeenCalled();
});

it('counts a wrong name as both a false positive and a false negative and reports processing errors', async () => {
  const dataset = parseDataset(JSON.stringify({
    version: 1, mode: 'image', source: 'synthetic',
    cases: [null, 'A', 'A', 'A', null, null].map((expected, index) => ({ id: 'case-' + index, expected, image: 'local.png' })),
  }));
  const labels = ['A', null, 'B', 'A', null];
  const recognize = vi.fn(async () => {
    if (!labels.length) throw new Error('decode failed');
    return { name: labels.shift() ?? null, text: 'diagnostic', confidence: 50 };
  });
  let clock = 0;
  const report = await runBenchmark(dataset, recognize, undefined, () => clock += 5);
  expect(report).toMatchObject({
    total: 6, evaluated: 5, errors: 1, exactMatches: 2, exactMatchAccuracy: 0.4,
    falsePositives: 2, falseNegatives: 2, latencyMs: { mean: 5, p95: 5 },
  });
  expect(report.results[5].error).toContain('decode failed');
});

it('accepts an embedded crop fixture and rejects ambiguous manifests', () => {
  const imageCase = { id: 'crop', expected: null, imageData: 'data:image/png;base64,YQ==' };
  const manifest = { version: 1, mode: 'image', source: 'private', cases: [imageCase] };
  expect(parseDataset(JSON.stringify(manifest)).cases).toEqual([imageCase]);
  expect(() => parseDataset(JSON.stringify({ ...manifest, cases: [imageCase, imageCase] }))).toThrow('unique ID');
  expect(() => parseDataset(JSON.stringify({ ...manifest, cases: [{ ...imageCase, image: '../a.png' }] }))).toThrow('Invalid input');
});
