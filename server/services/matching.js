// Roommate compatibility. The score uses only answers that BOTH students have given:
//   score = points earned / points available from the shared answers
// With fewer than MIN_SHARED shared answers no percentage is given, because it would mean little.
export const MIN_SHARED = 4;

const same = (a, b) => (a === b ? 1 : 0);
const words = (s) => new Set(String(s).toLowerCase().split(/[,;\n]+/).map((w) => w.trim()).filter(Boolean));
const text = (s) => String(s).trim().toLowerCase();

const RULES = [
  { key: 'budget', points: 20, good: 'Similar budget', bad: 'Different budgets', compare: (a, b) => Math.max(0, 1 - Math.abs(a - b) / Math.max(a, b) / 0.5) },
  { key: 'area', points: 15, good: 'Same area', bad: 'Different areas', compare: (a, b) => (text(a).includes(text(b)) || text(b).includes(text(a)) ? 1 : 0) },
  { key: 'food', points: 15, good: 'Same food habits', bad: 'Different food habits', compare: (a, b) => (a === 'any' || b === 'any' ? 1 : same(a, b)) },
  { key: 'smoking', points: 15, good: 'Same view on smoking', bad: 'Different views on smoking', compare: same },
  { key: 'sleep', points: 10, good: 'Same sleep schedule', bad: 'Different sleep schedules', compare: same },
  { key: 'cleanliness', points: 10, good: 'Similar cleanliness', bad: 'Different cleanliness', compare: (a, b) => 1 - Math.abs(a - b) / 4 },
  { key: 'college', points: 10, good: 'Same college', bad: 'Different colleges', compare: same },
  { key: 'course', points: 5, good: 'Same course', bad: 'Different courses', compare: (a, b) => same(text(a), text(b)) },
  { key: 'study', points: 5, good: 'Same study time', bad: 'Different study times', compare: (a, b) => (a === 'flexible' || b === 'flexible' ? 1 : same(a, b)) },
  { key: 'roomType', points: 5, good: 'Same room type', bad: 'Different room types', compare: same },
  { key: 'moveIn', points: 5, good: 'Moving in around the same time', bad: 'Different move-in dates', compare: (a, b) => Math.max(0, 1 - Math.abs(new Date(a) - new Date(b)) / 86_400_000 / 60) },
];

export function compare(me, other) {
  let earned = 0;
  let available = 0;
  const matches = [];
  const differences = [];
  for (const rule of RULES) {
    const [a, b] = [me[rule.key], other[rule.key]];
    if (a == null || a === '' || b == null || b === '') continue;
    const degree = rule.compare(a, b);
    earned += degree * rule.points;
    available += rule.points;
    if (degree >= 0.6) matches.push(rule.good);
    else if (degree <= 0.4) differences.push(rule.bad);
  }
  const shared = RULES.filter((r) => [me[r.key], other[r.key]].every((v) => v != null && v !== '')).length;
  const mine = words(me.hobbies ?? '');
  return {
    score: shared >= MIN_SHARED ? Math.round((earned / available) * 100) : null,
    compared: shared, outOf: RULES.length, matches, differences,
    commonInterests: [...words(other.hobbies ?? '')].filter((h) => mine.has(h)),
  };
}
