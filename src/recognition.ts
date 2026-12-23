import { normalizeOcrLines } from './ocr/normalize';
import { validateScrollCandidate } from './ocr/candidate';

export function parseScrollName(text: string): string | null {
  const names = new Set(normalizeOcrLines(text).map(validateScrollCandidate).filter(name => name !== null));
  return names.size === 1 ? names.values().next().value ?? null : null;
}
