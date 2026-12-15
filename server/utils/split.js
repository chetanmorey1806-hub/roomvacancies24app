// Works in paise so that the shares always add up to the exact total.
export function splitEqually(amount, people) {
  const total = Math.round(amount * 100);
  const base = Math.floor(total / people);
  return Array.from({ length: people }, (_, i) => (base + (i < total - base * people ? 1 : 0)) / 100);
}
export const sameTotal = (amount, shares) => Math.round(amount * 100) === shares.reduce((sum, s) => sum + Math.round(s * 100), 0);
