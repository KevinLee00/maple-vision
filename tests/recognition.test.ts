import { describe, expect, it } from 'vitest';
import { parseScrollName } from '../src/recognition';
import { normalizeOcrLines } from '../src/ocr/normalize';
import { validateScrollCandidate } from '../src/ocr/candidate';

describe('scroll recognition', () => {
  it('normalizes OCR prefix substitutions and Unicode spacing', () => {
    expect(normalizeOcrLines('  SCRO1| for One–Handed Sword for att ６０ ％\r\n\r\nSuccess rate: 60%'))
      .toEqual(['Scroll for One-Handed Sword for att 60%', 'Success rate: 60%']);
  });

  it.each([
    ['SCROLL FOR GLOVES FOR att 60 %', 'Scroll for Gloves for ATT 60%'],
    ['Scroll for Shoes for jump 30%', 'Scroll for Shoes for Jump 30%'],
    ['Scroll for Overall Armor for m.def 100%', 'Scroll for Overall Armor for M.DEF 100%'],
    ['Chaos Scroll 60%', 'Chaos Scroll 60%'],
    ['Scroll for Clean Slate 10%', 'Clean Slate Scroll 10%'],
  ])('normalizes %s', (text, name) => {
    expect(parseScrollName(text + '\nSuccess rate: 60%')).toBe(name);
  });

  it.each([
    '', 'Success rate: 60%', 'ATT 60%', 'Gloves for ATT 60%', 'Chaos 60%',
    'Scroll for Gloves for ATT 50%', 'Scroll for Gloves for ATT 60% bonus', 'Scroll for Gloves for MxDEF 60%',
    'Item description: Scroll for Gloves for ATT 60%', 'Scroll for Gloves increases ATT 60%',
    'Scroll for Gloves for ATT 60%\nScroll for Shoes for Jump 30%',
  ])('rejects incomplete, unsupported, or ambiguous input %j', text => {
    expect(parseScrollName(text)).toBeNull();
  });

  it('accepts repeated copies of the same title and rejects unknown stats', () => {
    expect(parseScrollName('Scroll for Gloves for ATT 60%\nscroll for gloves for att 60%')).toBe('Scroll for Gloves for ATT 60%');
    expect(validateScrollCandidate('Scroll for Gloves for Gold 60%')).toBeNull();
  });
});
