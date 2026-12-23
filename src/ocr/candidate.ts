const successRate = '(10|30|60|70|100)%';
const equipment = "([a-z][a-z0-9'-]*(?: [a-z0-9][a-z0-9'-]*){0,5})";
const stats = [
  'ATT', 'MATK', 'Magic Attack', 'Weapon Attack', 'STR', 'DEX', 'INT', 'LUK',
  'HP', 'MP', 'Accuracy', 'Avoidability', 'Speed', 'Jump', 'DEF', 'M.DEF', 'W.DEF',
];
const special = ['Darkness', 'Clean Slate', 'Potential', 'Chaos'];
const alternatives = (values: string[]) => values.map(value => value.replace(/\./g, '\\.')).join('|');
const equipmentTitle = new RegExp('^Scroll for ' + equipment + ' for (' + alternatives(stats) + ') ' + successRate + '$', 'i');
const specialTitle = new RegExp('^(?:Scroll for (' + alternatives(special) + ')|(' + alternatives(special) + ') Scroll) ' + successRate + '$', 'i');

export function validateScrollCandidate(title: string): string | null {
  const match = equipmentTitle.exec(title);
  if (match) {
    const [, target, stat, rate] = match;
    const canonicalTarget = target.toLowerCase().replace(/\b[a-z]/g, letter => letter.toUpperCase())
      .replace(/'S\b/g, "'s").replace(/\b(Of|And|The)\b/g, word => word.toLowerCase());
    const canonicalStat = stats.find(value => value.toLowerCase() === stat.toLowerCase());
    return 'Scroll for ' + canonicalTarget + ' for ' + canonicalStat + ' ' + rate + '%';
  }
  const specialMatch = specialTitle.exec(title);
  if (!specialMatch) return null;
  const [, prefixName, suffixName, rate] = specialMatch;
  const canonicalName = special.find(value => value.toLowerCase() === (prefixName ?? suffixName).toLowerCase());
  return canonicalName + ' Scroll ' + rate + '%';
}
