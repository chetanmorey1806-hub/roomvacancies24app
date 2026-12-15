import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { api, getToken, refreshSession } from '../services/api';
import { useApp } from './AppContext';

// One live connection per signed-in student, plus the unread counts shown in the navigation.
const LiveContext = createContext(null);
export const useLive = () => useContext(LiveContext);

export function LiveProvider({ children }) {
  const { user } = useApp();
  const userId = user?.role === 'student' ? user.id : undefined; // admins have no chat
  const [socket, setSocket] = useState(null);
  const [counts, setCounts] = useState({ notifications: 0, chats: 0 });
  // Several events often arrive together, so wait a moment and ask once.
  const pending = useRef();
  const refreshCounts = useCallback(() => {
    clearTimeout(pending.current);
    pending.current = setTimeout(() => { if (getToken()) api.notificationSummary().then(setCounts, () => {}); }, 400);
  }, []);

  useEffect(() => {
    if (!userId) { setCounts({ notifications: 0, chats: 0 }); return undefined; }
    let retry;
    let gone = false;
    const s = io({ auth: (send) => send({ token: getToken() }) });
    // The server ends a connection when its token expires, so get a fresh token and come back.
    const renew = () => {
      clearTimeout(retry);
      retry = setTimeout(() => refreshSession().then((found) => { if (found && !gone) s.connect(); }, () => { if (!gone) renew(); }), 1000);
    };
    s.on('connect', refreshCounts);
    s.on('disconnect', (reason) => { if (reason === 'io server disconnect') renew(); });
    s.on('connect_error', () => { if (!s.active) renew(); });
    s.on('notification', refreshCounts);
    s.on('message', refreshCounts);
    setSocket(s);
    return () => { gone = true; clearTimeout(retry); s.disconnect(); setSocket(null); };
  }, [userId, refreshCounts]);

  const value = useMemo(() => ({ socket, counts, refreshCounts }), [socket, counts, refreshCounts]);
  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
}

export function useLiveEvent(event, handler) {
  const { socket } = useLive();
  const latest = useRef(handler);
  useEffect(() => { latest.current = handler; });
  useEffect(() => {
    if (!socket) return undefined;
    const listen = (data) => latest.current(data);
    socket.on(event, listen);
    return () => socket.off(event, listen);
  }, [socket, event]);
}
