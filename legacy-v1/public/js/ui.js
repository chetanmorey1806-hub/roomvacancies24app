// Tagged template that escapes every value unless it is already markup.
class Markup { constructor(s) { this.s = s; } toString() { return this.s; } }
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const render = (v) =>
  v instanceof Markup ? v.s
  : Array.isArray(v) ? v.map(render).join('')
  : v == null || v === false ? ''
  : String(v).replace(/[&<>"']/g, (c) => ESC[c]);
export const html = (parts, ...values) => new Markup(parts.reduce((out, p, i) => out + render(values[i - 1]) + p));

const PATHS = {
  home: '<path d="M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  heart: '<path d="M12 20S4 15 4 9a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 4-7 8-7s8 2 8 7"/>',
  pin: '<path d="M12 22s7-7 7-12a7 7 0 1 0-14 0c0 5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5" fill="#fff"/>',
  arrow: '<path d="M4 12h16M14 6l6 6-6 6"/>',
  back: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  camera: '<path d="M4 7h4l2-3h4l2 3h4v13H4z"/><circle cx="12" cy="13" r="3.5"/>',
  phone: '<path d="M5 3h4l2 5-2.5 2a13 13 0 0 0 5.5 5.5L16 13l5 2v4c0 1-1 2-2 2C10 21 3 14 3 5c0-1 1-2 2-2z"/>',
  chat: '<path d="M4 20l1.5-4.5A8 8 0 1 1 9 19z"/>',
  locate: '<circle cx="12" cy="12" r="6"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  single: '<path d="M3 5v14M3 16h18v3M21 16v-3a3 3 0 0 0-3-3h-7v6"/><circle cx="7" cy="11.5" r="2"/>',
  shared: '<circle cx="12" cy="8" r="3"/><circle cx="5" cy="10" r="2"/><circle cx="19" cy="10" r="2"/><path d="M6.5 20c0-5 2.5-7 5.5-7s5.5 2 5.5 7zM2 18c0-3 1-4 3-4M22 18c0-3-1-4-3-4"/>',
  '1bhk': '<path d="M3 11 12 3l9 8M5 10v10h14V10M10 20v-6h4v6"/>',
  '2bhk': '<path d="M2 11 12 3l10 8M4 10v10h16V10M10.5 20v-5h3v5M7 12h2v2H7zM15 12h2v2h-2z"/>',
  '3bhk': '<path d="M2 11 12 3l10 8M4 10v10h16V10M10.5 20v-4h3v4M7 12h2v2H7zM11 12h2v1h-2zM15 12h2v2h-2z"/>',
  bookmark: '<path d="M6 3h12v18l-6-4.5L6 21z"/>',
  message: '<path d="M4 4h16v13H8l-4 4zM8 8.5h8M8 12.5h8"/>',
  send: '<path d="M4 12 20 4l-5 16-3.5-6.5z"/>',
  metro: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M8.5 14h.01M15.5 14h.01M8 17l-2 4M16 17l2 4M12 3v8"/>',
  garden: '<circle cx="12" cy="8" r="2"/><path d="M12 6a2.5 2.5 0 1 0-2 3.200A2.5 2.5 0 1 0 14 9.200 2.5 2.5 0 1 0 12 6zM12 12v9M12 21c-5 0-7-2-7-6 4 0 7 2 7 6zM12 21c5 0 7-2 7-6-4 0-7 2-7 6z"/>',
  megaphone: '<path d="M3 10v4l4 1 9 4V5L7 9zM7 15l1.5 5H11l-1-4M19 9l2-1M19.5 12H22M19 15l2 1"/>',
  wifi: '<path d="M2 9a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0M12 19.5v.01"/>',
  furnished: '<path d="M5 11V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4M3 11h3v4h12v-4h3v7H3zM5 18v2M19 18v2"/>',
  bathroom: '<path d="M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM6 12V5a2 2 0 0 1 4 0M7 19l-1 2M17 19l1 2"/>',
  kitchen: '<path d="M5 10h14v8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM3 10h18M9 7V4M12 7V3M15 7V4"/>',
  water: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>',
  power: '<path d="M13 2 5 14h6l-1 8 8-12h-6z"/>',
  parking: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M10 17V7h3a3 3 0 0 1 0 6h-3"/>',
  laundry: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="13" r="4.5"/><path d="M8 6h.01M11 6h.01"/>',
  mess: '<path d="M6 3v7a2 2 0 0 0 4 0V3M8 3v18M17 3c-3 2-3 8 0 10v8"/>',
  ac: '<path d="M12 2v20M3.5 7l17 10M20.5 7l-17 10"/>',
};
export const icon = (name) =>
  new Markup(`<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`);

export const logo = html`<a class="logo" href="#/" aria-label="Room Vacancy 24, home">
  <svg viewBox="0 0 100 88" aria-hidden="true"><path d="M6 46 50 10l17 14V13h10v19l17 14" fill="none" stroke="currentColor" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/><path d="M20 47v28M80 47v12" stroke="currentColor" stroke-width="8"/><path d="M41 38h8v8h-8zM52 38h8v8h-8zM41 49h8v8h-8zM52 49h8v8h-8z" fill="currentColor"/><path d="M2 82c36 6 70-4 96-30-18 32-58 50-96 30z" class="swoosh"/></svg>
  <span>Room<span>Vacancy<b>24</b></span></span></a>`;

export const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

let toastTimer;
export function toast(message) {
  const el = document.querySelector('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
}

export async function api(method, url, body) {
  const form = body instanceof FormData;
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: body && !form ? { 'Content-Type': 'application/json' } : {},
      body: form ? body : body && JSON.stringify(body),
    });
  } catch {
    throw Object.assign(new Error('No connection. Check your internet and try again.'), { status: 0 });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Try again.'), { status: res.status, field: data.field });
  return data;
}
