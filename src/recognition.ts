/** Text extraction is deliberately conservative. Unrecognized text must never silently create items. */
const normalize = (text: string) => text.replace(/[|]/g, 'I').replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
export function parseScrollName(text: string): string | null {
  const lines = text.split(/\r?\n/).map(normalize).filter(Boolean);
  // Old MapleStory tooltips commonly read Scroll for Gloves for ATT 60%.
  const candidates = lines.flatMap(line => {
    const found = line.match(/(?:[sS]cro[l1I]{2}\s+for\s+)?(?:[A-Za-z][A-Za-z\s'-]{2,45}\s+for\s+)?(?:ATT|MATK|Magic Attack|Weapon Attack|STR|DEX|INT|LUK|HP|MP|Accuracy|Avoidability|Speed|Jump|DEF|M\.DEF|W\.DEF|Darkness|Clean Slate|Potential|Chaos)[^\n]{0,28}?\b(?:10|30|60|70|100)\s*%/i);
    const whole = line.match(/(?:Scroll\s+for\s+)[^\n]{3,70}?\b(?:10|30|60|70|100)\s*%/i);
    return [whole?.[0], found?.[0]].filter((x): x is string=>!!x);
  });
  if (!candidates.length) return null;
  const best = candidates.sort((a,b)=>b.length-a.length)[0];
  if (/^scroll\s+for/i.test(best)) return best.replace(/\s*%\s*$/, '%');
  // Avoid fabricating the equipment type from an incomplete OCR match.
  return best.includes(' for ') ? `Scroll for ${best}` : null;
}
export function keyOf(name:string): string { return name.toLowerCase().replace(/[^a-z0-9]+/g,''); }
