import path from 'node:path';
import { env } from '../config/env.js';
import { one, query, transaction } from '../config/db.js';
import { inspect, storePrivate } from '../middleware/upload.js';
import { blockBetween, notBlocked } from '../models/blocks.js';
import * as listings from '../models/listings.js';
import { notify } from '../services/notify.js';
import { emitTo, isOnline } from '../sockets/index.js';
import { AppError } from '../utils/errors.js';
import { ok } from '../utils/respond.js';

const PAGE = 40;
const present = (m) => ({ id: m.id, conversationId: m.conversation_id, senderId: m.sender_id, body: m.body, hasImage: Boolean(m.image), deleted: Boolean(m.deleted_at), createdAt: m.created_at });

// Everything in this file goes through here: only the two members can reach a conversation.
async function membership(conversationId, userId) {
  const row = /^\d{1,9}$/.test(conversationId) && await one(`SELECT c.id, c.listing_id, o.user_id AS partner_id, o.last_read_message_id AS partner_read, u.status, p.full_name, p.photo
    FROM conversation_members m JOIN conversations c ON c.id = m.conversation_id JOIN conversation_members o ON o.conversation_id = c.id AND o.user_id <> m.user_id
    JOIN users u ON u.id = o.user_id JOIN student_profiles p ON p.user_id = u.id WHERE c.id = ? AND m.user_id = ?`, [conversationId, userId]);
  if (!row) throw new AppError(404, 'This chat does not exist.');
  const block = await blockBetween(userId, row.partner_id);
  return { ...row, blockedByMe: block?.blocker_id === userId, canSend: !block && row.status === 'active' };
}

// A chat can be started about an open room, with an accepted roommate, or with someone you have a room request with.
export async function open(req, res) {
  const me = req.user.id;
  let partner = req.input.userId;
  let listing = null;
  if (req.input.listingId) {
    const visible = await listings.detail(req.input.listingId, req.user);
    listing = visible && await listings.rowByPublicId(req.input.listingId);
    partner = listing?.user_id;
  }
  if (!partner || partner === me) throw new AppError(404, 'You cannot start this chat.');
  const key = [me, partner].sort((a, b) => a - b).join(':');
  const existing = await one('SELECT id FROM conversations WHERE pair_key = ?', [key]);
  if (!existing) {
    const allowed = listing ? listing.status === 'active' : await one(`SELECT 1 AS yes FROM roommate_requests WHERE status = 'accepted' AND ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))
      UNION ALL SELECT 1 FROM room_visit_requests v JOIN room_listings l ON l.id = v.listing_id WHERE v.status IN ('pending', 'accepted', 'visit_scheduled', 'completed') AND ((v.student_id = ? AND l.user_id = ?) OR (v.student_id = ? AND l.user_id = ?)) LIMIT 1`,
    [me, partner, partner, me, me, partner, partner, me]);
    if (!allowed || await blockBetween(me, partner)) throw new AppError(403, 'You can chat after they accept your request, or about a room they have posted.');
  }
  const id = await transaction(async (conn) => {
    await query('INSERT IGNORE INTO conversations (pair_key, listing_id) VALUES (?, ?)', [key, listing?.id ?? null], conn);
    const row = await one('SELECT id FROM conversations WHERE pair_key = ?', [key], conn);
    if (listing) await query('UPDATE conversations SET listing_id = ? WHERE id = ?', [listing.id, row.id], conn);
    await query('INSERT IGNORE INTO conversation_members (conversation_id, user_id) VALUES (?, ?), (?, ?)', [row.id, me, row.id, partner], conn);
    return row.id;
  });
  ok(res, { conversationId: id }, 201);
}

export async function conversations(req, res) {
  const me = req.user.id;
  const rows = await query(`SELECT c.id, o.user_id AS partner_id, p.full_name, p.photo, x.body, x.image, x.deleted_at, x.sender_id, x.created_at, ${notBlocked('o.user_id')} AS visible,
      (SELECT COUNT(*) FROM messages n WHERE n.conversation_id = c.id AND n.id > m.last_read_message_id AND n.sender_id <> m.user_id) AS unread
    FROM conversation_members m JOIN conversations c ON c.id = m.conversation_id JOIN conversation_members o ON o.conversation_id = c.id AND o.user_id <> m.user_id
    JOIN student_profiles p ON p.user_id = o.user_id JOIN messages x ON x.id = (SELECT MAX(id) FROM messages WHERE conversation_id = c.id)
    WHERE m.user_id = ? ORDER BY x.id DESC LIMIT 200`, [me, me, me]);
  ok(res, { items: rows.map((r) => ({
    id: r.id, partner: { id: r.partner_id, name: r.full_name, photo: r.photo, online: Boolean(r.visible) && isOnline(r.partner_id) }, unread: r.unread,
    last: { body: r.deleted_at ? 'Message removed' : r.body || (r.image ? 'Photo' : ''), fromMe: r.sender_id === me, createdAt: r.created_at },
  })) });
}

export async function messages(req, res) {
  const chat = await membership(req.params.id, req.user.id);
  const before = Number(req.query.before) || Number.MAX_SAFE_INTEGER;
  const rows = await query('SELECT * FROM messages WHERE conversation_id = ? AND id < ? ORDER BY id DESC LIMIT ?', [chat.id, before, PAGE + 1]);
  const listing = chat.listing_id && await one('SELECT public_id AS id, title FROM room_listings WHERE id = ? AND deleted_at IS NULL', [chat.listing_id]);
  ok(res, {
    messages: rows.slice(0, PAGE).reverse().map(present), hasMore: rows.length > PAGE,
    conversation: { id: chat.id, partner: { id: chat.partner_id, name: chat.full_name, photo: chat.photo, online: chat.canSend && isOnline(chat.partner_id) }, partnerReadId: chat.partner_read, listing: listing || null, blockedByMe: chat.blockedByMe, canSend: chat.canSend },
  });
}

export async function send(req, res) {
  const { conversationId, body } = req.input;
  const me = req.user.id;
  const chat = await membership(conversationId, me);
  if (!chat.canSend) throw new AppError(403, chat.blockedByMe ? 'Unblock this student to send a message.' : 'You cannot send messages in this chat.');
  const files = req.file ? inspect([req.file]) : [];
  if (!body && !files.length) throw new AppError(400, 'Write a message.', { field: 'body' });
  await storePrivate(files);
  const { insertId } = await query('INSERT INTO messages (conversation_id, sender_id, body, image) VALUES (?, ?, ?, ?)', [chat.id, me, body, files[0]?.name ?? null]);
  await query('UPDATE conversations SET last_message_at = NOW() WHERE id = ?', [chat.id]);
  await query('UPDATE conversation_members SET last_read_message_id = GREATEST(last_read_message_id, ?) WHERE conversation_id = ? AND user_id = ?', [insertId, chat.id, me]);
  const message = present(await one('SELECT * FROM messages WHERE id = ?', [insertId]));
  for (const id of [me, chat.partner_id]) emitTo(id, 'message', message);
  if (!isOnline(chat.partner_id)) {
    const { full_name: name } = await one('SELECT full_name FROM student_profiles WHERE user_id = ?', [me]);
    await notify(chat.partner_id, { type: 'message', title: `New message from ${name}`, link: `/chat/${chat.id}`, groupKey: `chat:${chat.id}` });
  }
  ok(res, { message }, 201);
}

export async function markRead(req, res) {
  const chat = await membership(req.params.id, req.user.id);
  const { last } = await one('SELECT COALESCE(MAX(id), 0) AS last FROM messages WHERE conversation_id = ?', [chat.id]);
  const { affectedRows } = await query('UPDATE conversation_members SET last_read_message_id = ? WHERE conversation_id = ? AND user_id = ? AND last_read_message_id < ?', [last, chat.id, req.user.id, last]);
  await query('UPDATE notifications SET read_at = NOW() WHERE user_id = ? AND group_key = ? AND read_at IS NULL', [req.user.id, `chat:${chat.id}`]);
  if (affectedRows && chat.canSend) emitTo(chat.partner_id, 'read', { conversationId: chat.id, messageId: last });
  ok(res);
}

export async function image(req, res) {
  const row = /^\d{1,15}$/.test(req.params.messageId) && await one('SELECT m.image FROM messages m JOIN conversation_members c ON c.conversation_id = m.conversation_id AND c.user_id = ? WHERE m.id = ? AND m.image IS NOT NULL', [req.user.id, req.params.messageId]);
  if (!row) throw new AppError(404, 'This photo no longer exists.');
  res.set('Cache-Control', 'private, max-age=86400').sendFile(path.basename(row.image), { root: env.privateDir });
}
