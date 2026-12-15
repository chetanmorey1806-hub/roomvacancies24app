import { useState } from 'react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';

export function useFavorite(room, onChange) {
  const { notify } = useApp();
  const [saved, setSaved] = useState(room.saved);
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    try {
      await (saved ? api.removeFavorite(room.id) : api.addFavorite(room.id));
      setSaved(!saved);
      notify(saved ? 'Removed from saved rooms' : 'Room saved');
      onChange?.(!saved);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return { saved, toggle, busy };
}
