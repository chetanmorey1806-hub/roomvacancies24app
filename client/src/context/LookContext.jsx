import { createContext, useContext, useEffect, useMemo, useState } from 'react';

// Light or dark. Follows the device until the student chooses.
const LookContext = createContext(null);
export const useLook = () => useContext(LookContext);
const device = window.matchMedia('(prefers-color-scheme: dark)');
const saved = () => { try { return localStorage.getItem('rv24_look'); } catch { return null; } };

export function LookProvider({ children }) {
  const [choice, setChoice] = useState(saved);
  const [system, setSystem] = useState(device.matches);
  useEffect(() => { const change = (e) => setSystem(e.matches); device.addEventListener('change', change); return () => device.removeEventListener('change', change); }, []);
  const dark = choice ? choice === 'dark' : system;
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); document.querySelector('meta[name=theme-color]').content = dark ? '#0B1426' : '#082B70'; }, [dark]);
  const value = useMemo(() => ({ dark, toggle: () => { const next = dark ? 'light' : 'dark'; try { localStorage.setItem('rv24_look', next); } catch { /* private window */ } setChoice(next); } }), [dark]);
  return <LookContext.Provider value={value}>{children}</LookContext.Provider>;
}
