import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/figtree';
import '@fontsource-variable/figtree/wght-italic.css';
import './styles/index.css';
import { loadWords } from './i18n';
import App from './App';

loadWords().catch(() => { /* offline on the first visit: the page stays in English */ }).then(() => createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>));
if (import.meta.env.PROD && 'serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
