import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { one, query } from '../config/db.js';
import { readAccessToken, tokenExpiry } from '../services/sessions.js';

let io = null;
const roomOf = (userId) => `user:${userId}`;
export const emitTo = (userId, event, data) => io?.to(roomOf(userId)).emit(event, data);
export const emitToAll = (event, data) => io?.emit(event, data);
export const isOnline = (userId) => Boolean(io?.sockets.adapter.rooms.get(roomOf(userId))?.size);
export const disconnectUser = (userId) => io?.in(roomOf(userId)).disconnectSockets(true);

// People who may see whether this student is online: those they have chatted with, unless either blocked the other.
async function tellPartners(userId, online) {
  const partners = await query(`SELECT DISTINCT o.user_id AS id FROM conversation_members m JOIN conversations c ON c.id = m.conversation_id AND c.last_message_at IS NOT NULL
    JOIN conversation_members o ON o.conversation_id = m.conversation_id AND o.user_id <> m.user_id WHERE m.user_id = ?
    AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = m.user_id AND b.blocked_id = o.user_id) OR (b.blocker_id = o.user_id AND b.blocked_id = m.user_id))`, [userId]);
  for (const p of partners) emitTo(p.id, 'presence', { userId, online });
}
const quietly = (promise) => promise.catch((err) => console.error('Socket error:', err.message));

export function attachSockets(server) {
  io = new Server(server, { cors: { origin: env.clientUrl }, maxHttpBufferSize: 10_000 });

  io.use(async (socket, next) => {
    try {
      const token = String(socket.handshake.auth?.token ?? '');
      const id = readAccessToken(token);
      const user = id && await one("SELECT id FROM users WHERE id = ? AND status = 'active' AND role = 'student'", [id]);
      if (!user) return next(new Error('UNAUTHENTICATED'));
      socket.data = { userId: id, expires: tokenExpiry(token) };
      next();
    } catch (err) {
      console.error('Socket login failed:', err.message);
      next(new Error('UNAVAILABLE'));
    }
  });

  io.on('connection', (socket) => {
    const { userId, expires } = socket.data;
    const wasOnline = isOnline(userId);
    socket.join(roomOf(userId));
    if (!wasOnline) quietly(tellPartners(userId, true));
    // A connection lasts no longer than its token. The browser then reconnects with a fresh one.
    const timer = setTimeout(() => socket.disconnect(true), Math.max(0, expires - Date.now()));

    let lastTyping = 0;
    socket.on('typing', (conversationId) => {
      if (!Number.isInteger(conversationId) || Date.now() - lastTyping < 1000) return;
      lastTyping = Date.now();
      quietly(one(`SELECT o.user_id AS id FROM conversation_members m JOIN conversation_members o ON o.conversation_id = m.conversation_id AND o.user_id <> m.user_id
        WHERE m.conversation_id = ? AND m.user_id = ? AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = m.user_id AND b.blocked_id = o.user_id) OR (b.blocker_id = o.user_id AND b.blocked_id = m.user_id))`, [conversationId, userId])
        .then((partner) => partner && emitTo(partner.id, 'typing', { conversationId })));
    });
    socket.on('disconnect', () => {
      clearTimeout(timer);
      if (!isOnline(userId)) quietly(tellPartners(userId, false));
    });
  });
  return io;
}
