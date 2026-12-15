// Fills an empty database with clearly marked demo vacancies: npm run seed
// Remove them again with: npm run seed -- --clear
import { db, hashPassword } from './db.js';

const EMAIL = 'demo@roomvacancy24.test';
db.prepare('DELETE FROM users WHERE email = ?').run(EMAIL); // cascades to its vacancies

if (process.argv.includes('--clear')) {
  console.log('Demo data removed.');
} else {
  const PHONE = '0000000000'; // not a real number
  const { lastInsertRowid: userId } = db
    .prepare('INSERT INTO users (name, email, phone, college, password, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run('Demo Student', EMAIL, PHONE, 'Demo College', hashPassword('demo12345'), Date.now());
  const rooms = [
    ['1 roommate needed in 2 BHK', '2bhk', 4500, 9000, 1, 3, 'boys', 'Pune', 'Kothrud', 18.5074, 73.8077, ['wifi', 'kitchen', 'water', 'parking']],
    ['Single room near college', 'single', 6000, 10000, 1, 0, 'girls', 'Pune', 'Karve Nagar', 18.4899, 73.8201, ['furnished', 'bathroom', 'water']],
    ['1 BHK for two students', '1bhk', 11000, 25000, 2, 0, 'any', 'Nashik', 'Gangapur Road', 20.0112, 73.7636, ['kitchen', 'bathroom', 'power', 'parking']],
    ['Bed in shared room with mess', 'shared', 3500, 3500, 2, 1, 'boys', 'Kolhapur', 'Rajarampuri', 16.7003, 74.2433, ['mess', 'wifi', 'laundry']],
    ['Spacious room in Baner', 'single', 12000, 24000, 1, 0, 'any', 'Pune', 'Baner', 18.559, 73.7868, ['furnished', 'wifi', 'ac', 'bathroom', 'power']],
    ['2 girls needed for shared flat', 'shared', 5000, 10000, 2, 2, 'girls', 'Nagpur', 'Dharampeth', 21.1402, 79.0617, ['wifi', 'kitchen', 'water']],
  ];
  const insert = db.prepare(`INSERT INTO vacancies
    (title, type, rent, deposit, beds, occupants, gender, city, area, lat, lng, amenities, description, phone, user_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  rooms.forEach((room, i) => {
    const amenities = JSON.stringify(room.at(-1));
    insert.run(...room.slice(0, -1), amenities, 'Demo listing. This is not a real room.', PHONE, userId, Date.now() - (rooms.length - i) * 3600_000);
  });
  db.prepare('INSERT INTO seekers (user_id, type, budget, city, area, note, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(userId, 'shared', 5000, 'Pune', 'Shivajinagar', 'Demo entry. This is not a real student.', Date.now());
  console.log(`Added ${rooms.length} demo vacancies.`);
}
