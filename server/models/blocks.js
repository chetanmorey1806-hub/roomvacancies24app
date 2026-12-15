import { one } from '../config/db.js';

export const blockBetween = (a, b, conn) => one('SELECT blocker_id FROM user_blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?) LIMIT 1', [a, b, b, a], conn);
// SQL condition: neither the viewer nor the student in `column` has blocked the other. Takes the viewer's id twice.
export const notBlocked = (column) => `NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = ${column} AND b.blocked_id = ?) OR (b.blocker_id = ? AND b.blocked_id = ${column}))`;
