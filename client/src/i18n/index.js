// English is written in the code. For Marathi and Hindi the JSX runtime looks each piece of text up in words.txt
// (one line each: English|Marathi|Hindi, with {0} for a value). Text that is not in the list stays in English.
// Mark text typed by students with translate="no" so that it is never changed.
export const LANGUAGES = { en: 'English', mr: 'मराठी', hi: 'हिन्दी' };
const stored = (() => { try { return localStorage.getItem('rv24_language'); } catch { return null; } })();
export const language = stored in LANGUAGES ? stored : 'en';

const exact = new Map();
const patterns = [];
export async function loadWords() {
  document.documentElement.lang = language;
  if (language === 'en') return;
  const { default: text } = await import('./words.txt?raw');
  const column = language === 'mr' ? 1 : 2;
  for (const line of text.split('\n')) {
    const parts = line.split('|');
    if (!parts[column]) continue;
    if (!parts[0].includes('{0}')) exact.set(parts[0], parts[column]);
    else patterns.push([new RegExp(`^${parts[0].replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.+?)')}$`), parts[column]]);
  }
}
export function setLanguage(next) {
  try { localStorage.setItem('rv24_language', next); } catch { /* private window: the choice lasts until the page closes */ }
  window.location.reload();
}

const cache = new Map();
function find(text) {
  const whole = exact.get(text);
  if (whole) return whole;
  for (const [pattern, words] of patterns) { const m = pattern.exec(text); if (m) return words.replace(/\{(\d)\}/g, (_, i) => exact.get(m[Number(i) + 1]) ?? m[Number(i) + 1]); }
  return text;
}
export function t(text) {
  // The admin panel is only in English.
  if (language === 'en' || typeof text !== 'string' || window.location.pathname.startsWith('/admin')) return text;
  const key = text.trim();
  if (!/[A-Za-z%]/.test(key) && key !== '') return text;
  let found = cache.get(key);
  if (found === undefined) { found = find(key); if (cache.size > 3000) cache.clear(); cache.set(key, found); }
  return found === key ? text : text.replace(key, () => found);
}
