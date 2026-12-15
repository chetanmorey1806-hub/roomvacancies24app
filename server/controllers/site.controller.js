import { query } from '../config/db.js';
import * as listings from '../models/listings.js';
import { getSettings } from '../models/settings.js';
import { ok } from '../utils/respond.js';

// Shown before login: no owner, street, map position or contact details.
export async function home(req, res) {
  const [latest, cities, faq] = await Promise.all([
    listings.latest(6), listings.popularCities(), query('SELECT id, question, answer FROM faq WHERE is_active ORDER BY sort_order'),
  ]);
  ok(res, { latest, cities, faq });
}

export async function options(req, res) {
  const [settings, categories, amenities, cities, colleges] = await Promise.all([
    getSettings(),
    query('SELECT slug, name FROM room_categories WHERE is_active ORDER BY sort_order'),
    query('SELECT slug, name FROM room_amenities ORDER BY sort_order'),
    query('SELECT name, state, lat, lng FROM cities WHERE is_curated ORDER BY name'),
    query('SELECT name FROM colleges WHERE is_curated ORDER BY name LIMIT 500'),
  ]);
  ok(res, { categories, amenities, cities, colleges: colleges.map((c) => c.name), listingApproval: settings.listingApproval, supportEmail: settings.supportEmail, supportPhone: settings.supportPhone });
}

export async function contact(req, res) {
  const { name, email, message } = req.input;
  await query('INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)', [name, email, message]);
  ok(res, {}, 201);
}
