import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Writes sw.js with the list of built files, so every screen opens offline.
const serviceWorker = {
  name: 'service-worker', apply: 'build', enforce: 'post',
  generateBundle(options, bundle) {
    // The browser picks one font file per script, so only the main ones are stored ahead.
    const files = Object.keys(bundle).filter((f) => /\.(js|css)$/.test(f) || /latin-wght-normal/.test(f)).filter((f) => !/latin-ext|\/sw\.js/.test(f)).map((f) => `/${f}`).sort();
    const build = createHash('sha256').update(files.join()).digest('hex').slice(0, 10);
    const source = fs.readFileSync(path.resolve(import.meta.dirname, 'src/sw.js'), 'utf8').replace('__BUILD__', build).replace('/* __FILES__ */', files.map((f) => `'${f}'`).join(', '));
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
  },
};
const api = process.env.API_URL || 'http://localhost:5025';
export default defineConfig({
  // Our own JSX runtime adds Marathi and Hindi. See src/i18n/index.js.
  plugins: [react({ jsxImportSource: '#i18n' }), tailwindcss(), serviceWorker],
  resolve: { alias: { '#i18n/jsx-runtime': path.resolve(import.meta.dirname, 'src/i18n/runtime/jsx-runtime.js'), '#i18n/jsx-dev-runtime': path.resolve(import.meta.dirname, 'src/i18n/runtime/jsx-dev-runtime.js') } },
  server: { port: 5173, strictPort: true, proxy: { '/api': api, '/uploads': api, '/socket.io': { target: api, ws: true } } },
});
