import { createWorker, type Worker } from 'tesseract.js';
import workerPath from 'tesseract.js/dist/worker.min.js?url';

export type OcrOutput = { text: string; confidence: number };

type EngineWorker = Pick<Worker, 'recognize' | 'terminate'>;
type StartWorker = (onError: (error: unknown) => void) => Promise<EngineWorker>;
const startWorker: StartWorker = errorHandler => createWorker('eng', undefined, {
  workerPath, workerBlobURL: false, errorHandler,
});

export function createOcrEngine(start: StartWorker = startWorker, timeoutMs = 60_000) {
  let worker: EngineWorker | undefined;
  let busy = false;
  let disposed = false;
  let fail: ((error: unknown) => void) | undefined;

  async function recognize(image: HTMLCanvasElement): Promise<OcrOutput> {
    if (disposed || busy) throw new Error('OCR engine is unavailable.');
    busy = true;
    let initializing = !worker;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let abandoned = false;
    try {
      const failure = new Promise<never>((_, reject) => {
        fail = reject;
        timer = setTimeout(() => reject(new Error('OCR timed out.')), timeoutMs);
      });
      if (initializing) {
        const startup = start(error => { if (initializing && !abandoned) fail?.(error); });
        void startup.then(async pendingWorker => {
          if (abandoned) await pendingWorker.terminate();
        }).catch(() => {});
        worker = await Promise.race([startup, failure]);
        initializing = false;
      }
      if (!worker) throw new Error('OCR worker did not initialize.');
      const { data } = await Promise.race([worker.recognize(image), failure]);
      return { text: data.text, confidence: data.confidence };
    } catch (error) {
      abandoned = true;
      await worker?.terminate();
      worker = undefined;
      throw error;
    } finally {
      clearTimeout(timer);
      fail = undefined;
      busy = false;
    }
  }

  async function dispose() {
    disposed = true;
    if (fail) fail(new Error('OCR engine closed.'));
    else await worker?.terminate();
  }

  return { recognize, dispose };
}
