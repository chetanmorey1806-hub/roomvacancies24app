import express from 'express';
import multer from 'multer';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { db, UPLOAD_DIR, hashPassword, checkPassword } from './db.js';

const ROOT = import.meta.dirname;
const PORT = Number(process.env.PORT ?? 5024);
const PRODUCTION = process.env.NODE_ENV === 'production';
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const PAGE_SIZE = 12;
const MAX_PHOTOS = 5;

const TYPES = ['single', 'shared', '1bhk', '2bhk', '3bhk'];
const GENDERS = ['any', 'boys', 'girls'];
const AMENITIES = ['wifi', 'furnished', 'bathroom', 'kitchen', 'water', 'power', 'parking', 'laundry', 'mess', 'ac', 'metro', 'garden'];

class HttpError extends Error {
  constructor(status, message, field) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

export const app = express();
app.disable('x-powered-by');
if (PRODUCTION) app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy':
      "default-src 'self'; img-src 'self' data: blob: https://tile.openstreetmap.org; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff',
    // OpenStreetMap's tile servers require a referrer.
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  next();
});
app.use(express.json({ limit: '50kb' }));

/* ---------- validation ---------- */

function text(value, { field, label, min = 0, max }) {
  const s = typeof value === 'string' ? value.trim() : '';
  if (s.length < min) throw new HttpError(400, min === 1 ? `Enter ${label}.` : `${label} needs at least ${min} characters.`, field);
  if (s.length > max) throw new HttpError(400, `Keep ${label} under ${max} characters.`, field);
  return s;
}

function whole(value, { field, label, min, max }) {
  const s = String(value ?? '').trim();
  const n = Number(s);
  if (!s || !Number.isInteger(n) || n < min || n > max) {
    throw new HttpError(400, `${label} must be a whole number from ${min} to ${max}.`, field);
  }
  return n;
}

function phone(value, field = 'phone') {
  const digits = String(value ?? '').replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '');
  if (!/^[6-9]\d{9}$/.test(digits)) throw new HttpError(400, 'Enter a 10-digit Indian mobile number.', field);
  return digits;
}

function jsonArray(value) {
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function coordinates(body) {
  if (!body.lat || !body.lng) return { lat: null, lng: null };
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) throw new HttpError(400, 'Place the map pin again.', 'lat');
  return { lat, lng };
}

function optionalDate(value, field) {
  const date = String(value || '');
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)))) {
    throw new HttpError(400, 'Enter a valid date.', field);
  }
  return date;
}

function vacancyInput(body = {}) {
  if (!TYPES.includes(body.type)) throw new HttpError(400, 'Choose a room type.', 'type');
  const { lat, lng } = coordinates(body);
  return {
    type: body.type,
    title: text(body.title, { field: 'title', label: 'Title', min: 5, max: 80 }),
    rent: whole(body.rent, { field: 'rent', label: 'Rent', min: 100, max: 500000 }),
    deposit: whole(body.deposit || 0, { field: 'deposit', label: 'Deposit', min: 0, max: 2000000 }),
    beds: whole(body.beds, { field: 'beds', label: 'Roommates needed', min: 1, max: 20 }),
    occupants: whole(body.occupants || 0, { field: 'occupants', label: 'People already living there', min: 0, max: 20 }),
    gender: GENDERS.includes(body.gender) ? body.gender : 'any',
    available_from: optionalDate(body.availableFrom, 'availableFrom'),
    city: text(body.city, { field: 'city', label: 'a city', min: 1, max: 60 }),
    area: text(body.area, { field: 'area', label: 'an area', min: 1, max: 80 }),
    address: text(body.address, { field: 'address', label: 'the address', max: 200 }),
    lat,
    lng,
    amenities: JSON.stringify(AMENITIES.filter((a) => jsonArray(body.amenities).includes(a))),
    description: text(body.description, { field: 'description', label: 'the description', max: 1000 }),
    phone: phone(body.phone),
  };
}

/* ---------- sessions ---------- */

const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const readToken = (req) => /(?:^|;\s*)rv24=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: PRODUCTION, path: '/' };

function startSession(res, userId) {
  const token = randomBytes(32).toString('hex');
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(sha256(token), userId, Date.now() + SESSION_MS);
  res.cookie('rv24', token, { ...cookieOptions, maxAge: SESSION_MS });
}

function currentUser(req) {
  const token = readToken(req);
  if (!token) return null;
  return db
    .prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.college FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(sha256(token), Date.now()) ?? null;
}

function requireUser(req, res, next) {
  req.user = currentUser(req);
  if (!req.user) throw new HttpError(401, 'Log in to continue.');
  next();
}

// Failed logins per IP + email. In memory, so it resets when the server restarts.
const failures = new Map();
const FAILURE_WINDOW = 15 * 60 * 1000;
function failureEntry(key) {
  const now = Date.now();
  if (failures.size > 5000) for (const [k, v] of failures) if (v.until < now) failures.delete(k);
  const entry = failures.get(key);
  return entry && entry.until > now ? entry : { count: 0, until: now + FAILURE_WINDOW };
}

/* ---------- accounts ---------- */

app.post('/api/register', (req, res) => {
  const body = req.body ?? {};
  const name = text(body.name, { field: 'name', label: 'Name', min: 2, max: 60 });
  const email = text(body.email, { field: 'email', label: 'your email', min: 1, max: 120 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email address.', 'email');
  const mobile = phone(body.phone);
  const college = text(body.college, { field: 'college', label: 'the college name', max: 120 });
  const password = typeof body.password === 'string' ? body.password : '';
  if (password.length < 8 || password.length > 200) throw new HttpError(400, 'Use at least 8 characters.', 'password');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
    throw new HttpError(409, 'This email already has an account. Log in instead.', 'email');
  }
  const { lastInsertRowid: id } = db
    .prepare('INSERT INTO users (name, email, phone, college, password, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(name, email, mobile, college, hashPassword(password), Date.now());
  startSession(res, id);
  res.status(201).json({ user: { id: Number(id), name, email, phone: mobile, college } });
});

const DUMMY_HASH = hashPassword('no-such-user');
app.post('/api/login', (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '').slice(0, 200);
  const key = `${req.ip}|${email}`;
  const entry = failureEntry(key);
  if (entry.count >= 8) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  // Always hash, so response time does not reveal which emails are registered.
  if (!checkPassword(password, user?.password ?? DUMMY_HASH) || !user) {
    failures.set(key, { ...entry, count: entry.count + 1 });
    throw new HttpError(401, 'Email or password is incorrect.', 'password');
  }
  failures.delete(key);
  startSession(res, user.id);
  res.json({ user: { id: user.id, name: user.name, email: user.email, phone: user.phone, college: user.college } });
});

app.post('/api/logout', (req, res) => {
  const token = readToken(req);
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
  res.clearCookie('rv24', cookieOptions).json({ ok: true });
});

app.get('/api/me', (req, res) => {
  const user = currentUser(req);
  res.json({ user, unread: user ? unreadCount(user.id) : 0 });
});

app.put('/api/me', requireUser, (req, res) => {
  const name = text(req.body?.name, { field: 'name', label: 'Name', min: 2, max: 60 });
  const mobile = phone(req.body?.phone);
  const college = text(req.body?.college, { field: 'college', label: 'the college name', max: 120 });
  db.prepare('UPDATE users SET name = ?, phone = ?, college = ? WHERE id = ?').run(name, mobile, college, req.user.id);
  res.json({ user: { ...req.user, name, phone: mobile, college } });
});

/* ---------- vacancies (registered students only) ---------- */

const SELECT = `SELECT v.*, u.name AS owner_name, u.college AS owner_college,
  EXISTS (SELECT 1 FROM saved s WHERE s.vacancy_id = v.id AND s.user_id = ?) AS is_saved
  FROM vacancies v JOIN users u ON u.id = v.user_id`;

function present(row, user) {
  const mine = row.user_id === user.id;
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    rent: row.rent,
    deposit: row.deposit,
    beds: row.beds,
    occupants: row.occupants,
    gender: row.gender,
    availableFrom: row.available_from,
    city: row.city,
    area: row.area,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    amenities: JSON.parse(row.amenities),
    description: row.description,
    photos: JSON.parse(row.photos),
    status: row.status,
    createdAt: row.created_at,
    owner: { id: row.user_id, name: row.owner_name, college: row.owner_college },
    saved: Boolean(row.is_saved),
    mine,
    // Once a room is filled, its number is no longer shown to others.
    phone: mine || row.status === 'open' ? row.phone : null,
  };
}

function findVacancy(id, user) {
  const row = /^\d{1,15}$/.test(id) && db.prepare(`${SELECT} WHERE v.id = ?`).get(user.id, Number(id));
  if (!row) throw new HttpError(404, 'This vacancy is no longer available.');
  return row;
}

function ownVacancy(id, user) {
  const row = findVacancy(id, user);
  if (row.user_id !== user.id) throw new HttpError(403, 'Only the student who posted this can change it.');
  return row;
}

app.use(['/api/vacancies', '/api/my', '/api/saved', '/api/people', '/api/chats'], requireUser);

function searchPatterns(q) {
  if (typeof q !== 'string') return [];
  return q.trim().slice(0, 80).split(/[\s,]+/).filter(Boolean).map((word) => `%${word.replace(/[\\%_]/g, '\\$&')}%`);
}

app.get('/api/vacancies', (req, res) => {
  const { q, type, gender, maxRent, sort } = req.query;
  const where = ["v.status = 'open'"];
  const args = [];
  for (const pattern of searchPatterns(q)) {
    where.push("(v.city || ' ' || v.area || ' ' || v.address || ' ' || v.title) LIKE ? ESCAPE '\\'");
    args.push(pattern);
  }
  if (TYPES.includes(type)) { where.push('v.type = ?'); args.push(type); }
  if (gender === 'boys' || gender === 'girls') { where.push("v.gender IN ('any', ?)"); args.push(gender); }
  if (Number(maxRent) > 0) { where.push('v.rent <= ?'); args.push(Number(maxRent)); }
  const order = { low: 'v.rent ASC, v.id DESC', high: 'v.rent DESC, v.id DESC' }[sort] ?? 'v.id DESC';
  const page = Math.min(Math.max(Number.parseInt(req.query.page, 10) || 1, 1), 100000);
  const filter = where.join(' AND ');
  const { total } = db.prepare(`SELECT COUNT(*) AS total FROM vacancies v WHERE ${filter}`).get(...args);
  const rows = db
    .prepare(`${SELECT} WHERE ${filter} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .all(req.user.id, ...args, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  res.json({ items: rows.map((r) => present(r, req.user)), total, hasMore: page * PAGE_SIZE < total });
});

app.get('/api/vacancies/:id', (req, res) => res.json({ item: present(findVacancy(req.params.id, req.user), req.user) }));

app.get('/api/my/vacancies', (req, res) => {
  const rows = db.prepare(`${SELECT} WHERE v.user_id = ? ORDER BY v.id DESC`).all(req.user.id, req.user.id);
  res.json({ items: rows.map((r) => present(r, req.user)) });
});

app.get('/api/saved', (req, res) => {
  const rows = db
    .prepare(`${SELECT} JOIN saved mine ON mine.vacancy_id = v.id AND mine.user_id = ? ORDER BY mine.rowid DESC`)
    .all(req.user.id, req.user.id);
  res.json({ items: rows.map((r) => present(r, req.user)) });
});

app.put('/api/saved/:id', (req, res) => {
  const row = findVacancy(req.params.id, req.user);
  db.prepare('INSERT OR IGNORE INTO saved VALUES (?, ?)').run(req.user.id, row.id);
  res.json({ saved: true });
});

app.delete('/api/saved/:id', (req, res) => {
  db.prepare('DELETE FROM saved WHERE user_id = ? AND vacancy_id = ?').run(req.user.id, Number(req.params.id) || 0);
  res.json({ saved: false });
});

/* ---------- people looking for a room ---------- */

const SEEKERS = 'SELECT s.*, u.name, u.college FROM seekers s JOIN users u ON u.id = s.user_id';
const presentSeeker = (row, user) => ({
  userId: row.user_id,
  name: row.name,
  college: row.college,
  type: row.type,
  budget: row.budget,
  gender: row.gender,
  city: row.city,
  area: row.area,
  moveIn: row.move_in,
  note: row.note,
  mine: row.user_id === user.id,
});

app.get('/api/people', (req, res) => {
  const where = ['1'];
  const args = [];
  for (const pattern of searchPatterns(req.query.q)) {
    where.push("(s.city || ' ' || s.area || ' ' || u.college) LIKE ? ESCAPE '\\'");
    args.push(pattern);
  }
  if (TYPES.includes(req.query.type)) { where.push('s.type = ?'); args.push(req.query.type); }
  const page = Math.min(Math.max(Number.parseInt(req.query.page, 10) || 1, 1), 100000);
  const filter = where.join(' AND ');
  const { total } = db.prepare(`SELECT COUNT(*) AS total FROM seekers s JOIN users u ON u.id = s.user_id WHERE ${filter}`).get(...args);
  const rows = db.prepare(`${SEEKERS} WHERE ${filter} ORDER BY s.updated_at DESC LIMIT ? OFFSET ?`).all(...args, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  res.json({ items: rows.map((r) => presentSeeker(r, req.user)), total, hasMore: page * PAGE_SIZE < total });
});

app.get('/api/my/seeking', (req, res) => {
  const row = db.prepare(`${SEEKERS} WHERE s.user_id = ?`).get(req.user.id);
  res.json({ item: row ? presentSeeker(row, req.user) : null });
});

app.put('/api/my/seeking', (req, res) => {
  const body = req.body ?? {};
  if (!TYPES.includes(body.type)) throw new HttpError(400, 'Choose a room type.', 'type');
  db.prepare('INSERT OR REPLACE INTO seekers (user_id, type, budget, gender, city, area, move_in, note, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    req.user.id,
    body.type,
    whole(body.budget, { field: 'budget', label: 'Budget', min: 100, max: 500000 }),
    GENDERS.includes(body.gender) ? body.gender : 'any',
    text(body.city, { field: 'city', label: 'a city', min: 1, max: 60 }),
    text(body.area, { field: 'area', label: 'the area', max: 80 }),
    optionalDate(body.moveIn, 'moveIn'),
    text(body.note, { field: 'note', label: 'the note', max: 300 }),
    Date.now(),
  );
  res.json({ ok: true });
});

app.delete('/api/my/seeking', (req, res) => {
  db.prepare('DELETE FROM seekers WHERE user_id = ?').run(req.user.id);
  res.json({ ok: true });
});

/* ---------- chat ---------- */

const unreadCount = (userId) => db.prepare('SELECT COUNT(*) AS n FROM messages WHERE receiver_id = ? AND read_at IS NULL').get(userId).n;

// A student can be messaged only while they have an open vacancy or a People entry, or once a chat exists.
function chatPartner(req) {
  const id = /^\d{1,15}$/.test(req.params.id) ? Number(req.params.id) : 0;
  const partner = id !== req.user.id && db.prepare(`SELECT id, name, college FROM users u WHERE id = ? AND (
      EXISTS (SELECT 1 FROM vacancies WHERE user_id = u.id AND status = 'open')
      OR EXISTS (SELECT 1 FROM seekers WHERE user_id = u.id)
      OR EXISTS (SELECT 1 FROM messages WHERE (sender_id = u.id AND receiver_id = ?) OR (sender_id = ? AND receiver_id = u.id)))`)
    .get(id, req.user.id, req.user.id);
  if (!partner) throw new HttpError(404, 'You cannot message this student.');
  return partner;
}

app.get('/api/chats', (req, res) => {
  const me = req.user.id;
  const items = db.prepare(`
    SELECT u.id, u.name, m.body, m.created_at AS at, m.sender_id = ? AS fromMe,
      (SELECT COUNT(*) FROM messages x WHERE x.sender_id = u.id AND x.receiver_id = ? AND x.read_at IS NULL) AS unread
    FROM (SELECT MAX(id) AS last, CASE WHEN sender_id = ? THEN receiver_id ELSE sender_id END AS partner
          FROM messages WHERE sender_id = ? OR receiver_id = ? GROUP BY partner) t
    JOIN messages m ON m.id = t.last JOIN users u ON u.id = t.partner ORDER BY m.id DESC`).all(me, me, me, me, me);
  res.json({ items: items.map((i) => ({ ...i, fromMe: Boolean(i.fromMe) })) });
});

app.get('/api/chats/:id', (req, res) => {
  const partner = chatPartner(req);
  const me = req.user.id;
  const rows = db.prepare(`SELECT id, sender_id, body, created_at FROM messages
    WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)) AND id > ? ORDER BY id DESC LIMIT 200`)
    .all(me, partner.id, partner.id, me, Number(req.query.after) || 0).reverse();
  db.prepare('UPDATE messages SET read_at = ? WHERE sender_id = ? AND receiver_id = ? AND read_at IS NULL').run(Date.now(), partner.id, me);
  res.json({ partner, messages: rows.map((m) => ({ id: m.id, body: m.body, at: m.created_at, fromMe: m.sender_id === me })) });
});

app.post('/api/chats/:id', (req, res) => {
  const partner = chatPartner(req);
  const body = text(req.body?.body, { label: 'a message', min: 1, max: 1000 });
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM messages WHERE sender_id = ? AND created_at > ?').get(req.user.id, Date.now() - 60_000);
  if (n >= 20) throw new HttpError(429, 'You are sending messages too quickly. Wait a minute.');
  db.prepare('INSERT INTO messages (sender_id, receiver_id, body, created_at) VALUES (?, ?, ?, ?)').run(req.user.id, partner.id, body, Date.now());
  res.status(201).json({ ok: true });
});

/* ---------- photos ---------- */

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: MAX_PHOTOS, fields: 40, fieldSize: 20 * 1024 },
}).array('photos', MAX_PHOTOS);

// Trust the file's first bytes, not the name or type the browser sent.
function imageExtension(buf) {
  if (buf.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (buf.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  throw new HttpError(400, 'Photos must be JPG, PNG or WebP.', 'photos');
}

function storePhotos(files) {
  const named = files.map((f) => ({ name: `${randomUUID()}.${imageExtension(f.buffer)}`, buffer: f.buffer }));
  for (const f of named) fs.writeFileSync(path.join(UPLOAD_DIR, f.name), f.buffer);
  return named.map((f) => f.name);
}

function removePhotos(names) {
  for (const name of names) fs.rmSync(path.join(UPLOAD_DIR, path.basename(name)), { force: true });
}

app.post('/api/vacancies', upload, (req, res) => {
  const input = vacancyInput(req.body);
  const record = {
    ...input,
    user_id: req.user.id,
    photos: JSON.stringify(storePhotos(req.files ?? [])),
    created_at: Date.now(),
  };
  const columns = Object.keys(record);
  const { lastInsertRowid } = db
    .prepare(`INSERT INTO vacancies (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
    .run(...Object.values(record));
  res.status(201).json({ item: present(findVacancy(String(lastInsertRowid), req.user), req.user) });
});

app.put('/api/vacancies/:id', upload, (req, res) => {
  const row = ownVacancy(req.params.id, req.user);
  const input = vacancyInput(req.body);
  const before = JSON.parse(row.photos);
  const requested = jsonArray(req.body.keepPhotos);
  const kept = before.filter((p) => requested.includes(p));
  const files = req.files ?? [];
  if (kept.length + files.length > MAX_PHOTOS) throw new HttpError(400, `Add up to ${MAX_PHOTOS} photos.`, 'photos');
  const record = { ...input, photos: JSON.stringify([...kept, ...storePhotos(files)]) };
  db.prepare(`UPDATE vacancies SET ${Object.keys(record).map((c) => `${c} = ?`).join(', ')} WHERE id = ?`)
    .run(...Object.values(record), row.id);
  removePhotos(before.filter((p) => !kept.includes(p)));
  res.json({ item: present(findVacancy(String(row.id), req.user), req.user) });
});

app.patch('/api/vacancies/:id/status', (req, res) => {
  const row = ownVacancy(req.params.id, req.user);
  const status = req.body?.status;
  if (status !== 'open' && status !== 'filled') throw new HttpError(400, 'Unknown status.');
  db.prepare('UPDATE vacancies SET status = ? WHERE id = ?').run(status, row.id);
  res.json({ status });
});

app.delete('/api/vacancies/:id', (req, res) => {
  const row = ownVacancy(req.params.id, req.user);
  db.prepare('DELETE FROM vacancies WHERE id = ?').run(row.id);
  removePhotos(JSON.parse(row.photos));
  res.json({ ok: true });
});

/* ---------- files and errors ---------- */

app.use('/uploads', requireUser, express.static(UPLOAD_DIR, {
  index: false,
  setHeaders: (res) => res.set('Cache-Control', 'private, max-age=86400'),
}));
app.use('/vendor/leaflet', express.static(path.join(ROOT, 'node_modules/leaflet/dist')));
app.use('/vendor/figtree', express.static(path.join(ROOT, 'node_modules/@fontsource-variable/figtree/files')));
app.use(express.static(path.join(ROOT, 'public')));
app.use((req, res) => res.status(404).json({ error: 'Not found.' }));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof multer.MulterError) {
    const message = {
      LIMIT_FILE_SIZE: 'Each photo must be under 5 MB.',
      LIMIT_UNEXPECTED_FILE: `Add up to ${MAX_PHOTOS} photos.`,
      LIMIT_FILE_COUNT: `Add up to ${MAX_PHOTOS} photos.`,
    }[err.code] ?? 'The photos could not be read.';
    return res.status(400).json({ error: message, field: 'photos' });
  }
  const status = err.status ?? 500;
  if (status >= 500) console.error(err);
  const known = err instanceof HttpError;
  res.status(status).json({
    error: known ? err.message : status < 500 ? 'That request could not be read.' : 'Something went wrong on our side. Try again.',
    field: known ? err.field : undefined,
  });
});

if (import.meta.main) {
  app.listen(PORT, (error) => {
    if (error) throw error;
    console.log(`\nRoom Vacancy 24 is running\n  This computer:  http://localhost:${PORT}`);
    for (const list of Object.values(os.networkInterfaces())) {
      for (const net of list ?? []) {
        if (net.family === 'IPv4' && !net.internal) console.log(`  Same Wi-Fi:     http://${net.address}:${PORT}`);
      }
    }
  });
}
