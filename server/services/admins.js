import { query, transaction } from '../config/db.js';

export const createAdmin = ({ fullName, email, hash }) => transaction(async (conn) => {
  const { insertId } = await query("INSERT INTO users (email, password_hash, role, email_verified_at) VALUES (?, ?, 'admin', NOW())", [email, hash], conn);
  await query('INSERT INTO student_profiles (user_id, full_name, show_profile) VALUES (?, ?, FALSE)', [insertId, fullName], conn);
  return insertId;
});
