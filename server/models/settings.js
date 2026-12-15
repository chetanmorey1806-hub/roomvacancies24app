import { query } from '../config/db.js';

export async function getSettings() {
  const s = Object.fromEntries((await query('SELECT name, value FROM app_settings')).map((r) => [r.name, r.value]));
  return { listingApproval: s.listing_approval === '1', supportEmail: s.support_email, supportPhone: s.support_phone };
}
export const saveSettings = (s, conn) => query('REPLACE INTO app_settings (name, value) VALUES ?', [[['listing_approval', s.listingApproval ? '1' : '0'], ['support_email', s.supportEmail], ['support_phone', s.supportPhone]]], conn);
