import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@mui/material';
import { MessageCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

// target: { listingId } or { userId }
export default function ChatButton({ target, children = 'Chat', icon: Icon = MessageCircle, ...props }) {
  const { notify } = useApp();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const open = async () => {
    setBusy(true);
    try {
      navigate(`/chat/${(await api.openChat(target)).conversationId}`);
    } catch (err) {
      if (err.code === 'EMAIL_UNVERIFIED') navigate('/verify-email', { state: { from: window.location.pathname } });
      notify(err.message, 'warning');
      setBusy(false);
    }
  };
  return <Button onClick={open} loading={busy} startIcon={<Icon size={19} />} {...props}>{children}</Button>;
}
