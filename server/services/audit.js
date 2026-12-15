import { query } from '../config/db.js';

// Every change an admin makes goes through here, inside the same transaction when there is one.
export const audit = (req, action, type = null, id = null, details = null, conn = undefined) => query('INSERT INTO audit_logs (actor_id, action, target_type, target_id, details, ip) VALUES (?, ?, ?, ?, ?, ?)',
  [req.user.id, action, type, id, details && JSON.stringify(details), req.ip], conn);
