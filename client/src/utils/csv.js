// A leading =, +, - or @ makes spreadsheet apps run the text as a formula, so it is quoted.
const cell = (v) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s).replaceAll('"', '""')}"`; };
export function downloadCsv(name, rows) {
  const url = URL.createObjectURL(new Blob([`﻿${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
