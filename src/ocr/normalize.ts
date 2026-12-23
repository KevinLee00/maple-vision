export function normalizeOcrLines(text: string): string[] {
  return text.normalize('NFKC').split(/\r\n?|\n/).map(line => line
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/\s+%/g, '%')
    .trim()
    .replace(/\bscro[l1i|]{2}(?= for\b| \d+%$)/gi, 'Scroll')).filter(Boolean);
}
