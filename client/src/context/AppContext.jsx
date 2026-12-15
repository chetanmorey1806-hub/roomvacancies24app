import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Snackbar } from '@mui/material';
import { api, refreshSession, setToken, whenSignedOut } from '../services/api';

const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);
const NO_OPTIONS = { categories: [], amenities: [], cities: [], colleges: [] };

export function AppProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = still checking the session
  const leftByChoice = useRef(false); // logged out on purpose, so go home instead of asking to log in again
  const [options, setOptions] = useState(NO_OPTIONS);
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' });

  useEffect(() => {
    whenSignedOut(() => { setToken(null); setUser(null); });
    const start = () => {
      refreshSession().then(setUser, () => setUser(null));
      api.options().then(setOptions, () => {});
    };
    start();
    if (navigator.onLine) return undefined;
    // Opened without internet: look for the session again when the connection is back.
    window.addEventListener('online', start, { once: true });
    return () => window.removeEventListener('online', start);
  }, []);

  const notify = useCallback((message, severity = 'success') => setToast({ open: true, message, severity }), []);
  const signIn = useCallback((data) => { leftByChoice.current = false; setToken(data.accessToken); setUser(data.user); }, []);
  const signOut = useCallback(() => { 
    leftByChoice.current = true;
    setToken(null);
    setUser(null);
    setTimeout(() => { leftByChoice.current = false; }, 500); // only the page being left should go home
  }, []);
  const value = useMemo(() => ({ user, setUser, options, notify, signIn, signOut, leftByChoice }), [user, options, notify, signIn, signOut]);

  return (
    <AppContext.Provider value={value}>
      {children}
      <Snackbar open={toast.open} autoHideDuration={4000} onClose={(e, reason) => reason !== 'clickaway' && setToast((t) => ({ ...t, open: false }))}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }} sx={{ mt: 7 }}>
        <Alert severity={toast.severity} variant="filled" onClose={() => setToast((t) => ({ ...t, open: false }))}>{toast.message}</Alert>
      </Snackbar>
    </AppContext.Provider>
  );
}
