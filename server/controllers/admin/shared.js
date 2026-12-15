import { one, query } from '../../config/db.js';
import { AppError } from '../../utils/errors.js';

export const numberParam = (req) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new AppError(404, 'This no longer exists.');
  return id;
};
export const like = (text) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;

export async function paged(select, from, where, args, order, page, limit = 20) {
  const filter = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  const { total } = await one(`SELECT COUNT(*) AS total ${from}${filter}`, args);
  return { items: await query(`${select} ${from}${filter} ORDER BY ${order} LIMIT ? OFFSET ?`, [...args, limit, (page - 1) * limit]), total, page, pages: Math.ceil(total / limit) };
}
