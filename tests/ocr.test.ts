import { expect, it, vi } from 'vitest';
import { type RecognizeResult } from 'tesseract.js';
import { createOcrEngine } from '../src/ocr/engine';
import { planImage } from '../src/ocr/preprocess';

const image = {} as HTMLCanvasElement;
const result = { data: { text: 'test', confidence: 42 } } as RecognizeResult;
const worker = () => ({
  recognize: vi.fn(async () => result),
  terminate: vi.fn(async () => ({ jobId: '', data: null })),
});

it('clips a crop to source pixels and uses upscaling for small crops', () => {
  expect(planImage(300, 200, { x: -2.5, y: 100.5, w: 32, h: 120 })).toEqual({
    rect: { x: 0, y: 100, w: 30, h: 100 }, width: 90, height: 300,
  });
  expect(planImage(300, 200, null)).toMatchObject({ width: 300, height: 200 });
  const large = planImage(8000, 4000, null);
  expect(large.width * large.height).toBeLessThanOrEqual(6_500_000);
  expect(() => planImage(300, 200, { x: 310, y: 0, w: 5, h: 5 })).toThrow('outside');
});

it('reuses the worker and releases it when disposed', async () => {
  const ready = worker();
  const start = vi.fn(async () => ready);
  const engine = createOcrEngine(start);
  expect(await engine.recognize(image)).toEqual(result.data);
  expect(await engine.recognize(image)).toEqual(result.data);
  expect(start).toHaveBeenCalledTimes(1);
  await engine.dispose();
  expect(ready.terminate).toHaveBeenCalledTimes(1);
  await expect(engine.recognize(image)).rejects.toThrow('unavailable');
});

it('recovers after a worker initialization failure', async () => {
  const start = vi.fn().mockImplementationOnce((fail: (error: unknown) => void) => {
    fail(new Error('Missing OCR assets'));
    return new Promise(() => {});
  }).mockResolvedValueOnce(worker());
  const engine = createOcrEngine(start);
  await expect(engine.recognize(image)).rejects.toThrow('Missing OCR assets');
  expect(await engine.recognize(image)).toEqual(result.data);
  await engine.dispose();
});

it('times out a hung scan and frees its worker', async () => {
  const hung = worker();
  hung.recognize.mockImplementationOnce(() => new Promise(() => {}));
  const engine = createOcrEngine(async () => hung, 5);
  await expect(engine.recognize(image)).rejects.toThrow('timed out');
  expect(hung.terminate).toHaveBeenCalledTimes(1);
});
