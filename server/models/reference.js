import { one, query } from '../config/db.js';

// Students may type a city, area or college that is not listed yet. It is stored with is_curated = FALSE for admins to review.
async function findOrCreate(conn, table, match, extra = {}) {
  const where = Object.keys(match).map((k) => `${k} = ?`).join(' AND ');
  const find = () => one(`SELECT id FROM ${table} WHERE ${where}`, Object.values(match), conn);
  const row = await find();
  if (row) return row.id;
  await query(`INSERT IGNORE INTO ${table} SET ?`, [{ ...match, ...extra }], conn);
  return (await find()).id;
}
export const cityId = (conn, name, state) => {
  if (!name) return null;
  return state ? findOrCreate(conn, 'cities', { name, state }) : one('SELECT id FROM cities WHERE name = ? ORDER BY is_curated DESC LIMIT 1', [name], conn).then((row) => row?.id ?? findOrCreate(conn, 'cities', { name, state: 'Maharashtra' }));
};
export const areaId = (conn, city, name) => (city && name ? findOrCreate(conn, 'areas', { city_id: city, name }) : null);
export const collegeId = (conn, name) => (name ? findOrCreate(conn, 'colleges', { name }) : null);
