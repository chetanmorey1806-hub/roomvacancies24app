import { useSyncExternalStore } from 'react';

const listen = (f) => { window.addEventListener('online', f); window.addEventListener('offline', f); return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); }; };
export default function OfflineBar() {
  const online = useSyncExternalStore(listen, () => navigator.onLine);
  return online ? null : <p role="status" className="bg-warning px-4 py-2 text-center font-semibold text-black">You are offline. Rooms and chats open when the internet is back.</p>;
}
