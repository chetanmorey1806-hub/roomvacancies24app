import { one, query } from '../config/db.js';
import { blockBetween } from './blocks.js';
import { rating } from './reviews.js';
import { cityId, collegeId } from './reference.js';

export const byEmail = (email) => one('SELECT * FROM users WHERE email = ?', [email]);
export const byIdentifier = (value) => {
  const digits = value.replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '');
  return value.includes('@') ? byEmail(value.toLowerCase()) : one('SELECT * FROM users WHERE mobile = ?', [digits]);
};

const COLUMNS = {
  fullName: 'full_name', gender: 'gender', dateOfBirth: 'date_of_birth', course: 'course', branch: 'branch', academicYear: 'academic_year',
  preferredLocation: 'preferred_location', monthlyBudget: 'monthly_budget', foodPreference: 'food_preference', roomTypePreference: 'room_type_preference',
  preferredRoommateGender: 'preferred_roommate_gender', lifestyle: 'lifestyle', about: 'about', showProfile: 'show_profile',
};
export async function profileColumns(conn, input) {
  const row = Object.fromEntries(Object.entries(COLUMNS).filter(([k]) => k in input).map(([k, column]) => [column, input[k]]));
  return { ...row, college_id: await collegeId(conn, input.college), city_id: await cityId(conn, input.city) };
}

const PROFILE = `SELECT p.*, u.email, u.mobile, u.role, u.status, u.email_verified_at, u.mobile_verified_at, u.created_at AS joined_at, c.name AS college, ci.name AS city
  FROM users u JOIN student_profiles p ON p.user_id = u.id LEFT JOIN colleges c ON c.id = p.college_id LEFT JOIN cities ci ON ci.id = p.city_id WHERE u.id = ?`;

export async function ownProfile(userId) {
  const row = await one(PROFILE, [userId]);
  const profile = {
    id: row.user_id, email: row.email, mobile: row.mobile, mobileVerified: Boolean(row.mobile && row.mobile_verified_at), role: row.role, emailVerified: Boolean(row.email_verified_at), photo: row.photo,
    collegeEmail: row.college_email, collegeEmailVerified: Boolean(row.college_email_verified_at), idVerified: Boolean(row.id_verified_at),
    college: row.college, city: row.city, joinedAt: row.joined_at,
    ...Object.fromEntries(Object.entries(COLUMNS).map(([k, column]) => [k, row[column]])),
    showProfile: Boolean(row.show_profile),
  };
  const counted = ['photo', 'fullName', 'college', 'course', 'branch', 'academicYear', 'city', 'preferredLocation', 'monthlyBudget', 'foodPreference', 'roomTypePreference', 'preferredRoommateGender', 'lifestyle', 'about'];
  const filled = counted.filter((k) => profile[k]).length + Number(profile.emailVerified);
  return { ...profile, completion: Math.round((filled / (counted.length + 1)) * 100) };
}

// What other students may see. Contact details and date of birth are never included.
export async function publicProfile(userId, viewerId) {
  const row = await one(PROFILE, [userId]);
  if (!row || row.status !== 'active' || row.role !== 'student' || (!row.show_profile && userId !== viewerId) || await blockBetween(userId, viewerId)) return null;
  return {
    id: row.user_id, fullName: row.full_name, photo: row.photo, gender: row.gender, college: row.college, course: row.course, branch: row.branch,
    academicYear: row.academic_year, city: row.city, foodPreference: row.food_preference, lifestyle: row.lifestyle, about: row.about,
    emailVerified: Boolean(row.email_verified_at), collegeEmailVerified: Boolean(row.college_email_verified_at), idVerified: Boolean(row.id_verified_at), joinedAt: row.joined_at,
    rating: await rating('subject_user_id', userId),
  };
}

export const mediaOf = (userId, conn) => query(`SELECT photo AS name FROM student_profiles WHERE user_id = ? AND photo IS NOT NULL
  UNION ALL SELECT i.file_name FROM room_images i JOIN room_listings l ON l.id = i.listing_id WHERE l.user_id = ?`, [userId, userId], conn);
