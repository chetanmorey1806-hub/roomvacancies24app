import { z } from 'zod';

const trimmed = (max, label) => z.string({ error: `Enter ${label}.` }).trim().max(max, `Keep this under ${max} characters.`);
const required = (max, label, min = 1) => trimmed(max, label).min(min, min === 1 ? `Enter ${label}.` : `Enter ${label} (at least ${min} characters).`);
// Forms send '' for an empty optional field.
const optional = (schema) => z.preprocess((v) => (v === '' || v === undefined ? null : v), schema.nullable());
const whole = (min, max) => z.coerce.number({ error: 'Enter a number.' }).int('Enter a whole number.').min(min, `Must be ${min} or more.`).max(max, `Must be ${max.toLocaleString('en-IN')} or less.`);
const date = z.iso.date('Enter a valid date.');

const email = z.string({ error: 'Enter your email.' }).trim().toLowerCase().max(120).pipe(z.email('Enter a valid email address.'));
const mobile = z.string({ error: 'Enter your mobile number.' }).transform((v) => v.replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '')).pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number.'));
const password = z.string({ error: 'Enter a password.' }).min(8, 'Use at least 8 characters.')
  .refine((v) => Buffer.byteLength(v) <= 72, 'Use a shorter password.') // bcrypt ignores anything past 72 bytes
  .refine((v) => /[a-z]/i.test(v) && /\d/.test(v), 'Use at least one letter and one number.');
const gender = z.enum(['male', 'female', 'other'], 'Choose an option.');
const genderPreference = z.enum(['male', 'female', 'any'], 'Choose an option.');
const food = z.enum(['veg', 'nonveg', 'any'], 'Choose an option.');
const birthDate = date.refine((d) => {
  const limit = new Date();
  limit.setFullYear(limit.getFullYear() - 16);
  return new Date(d) <= limit && d > '1940-01-01';
}, 'You must be at least 16 years old.');

const studies = {
  college: required(150, 'your college'),
  course: required(80, 'your course'),
  branch: optional(trimmed(80, 'branch')),
  academicYear: optional(trimmed(20, 'year')),
  city: required(60, 'your city'),
};

export const register = z.object({
  fullName: required(80, 'your name', 2),
  email,
  mobile,
  password,
  gender,
  dateOfBirth: birthDate,
  ...studies,
  acceptTerms: z.literal(true, 'Accept the terms to register.'),
});
export const login = z.object({ identifier: required(120, 'your email or mobile number'), password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.').max(200) });
export const phoneToken = z.object({ idToken: z.string({ error: 'The phone check is missing.' }).min(20).max(5000) });
export const otp = z.object({ code: z.string({ error: 'Enter the code.' }).trim().regex(/^\d{6}$/, 'Enter the 6-digit code.') });
export const forgotPassword = z.object({ email });
export const resetPassword = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/, 'This reset link is not valid.'), password });
export const changePassword = z.object({ currentPassword: z.string().min(1, 'Enter your current password.').max(200), password });
export const confirmPassword = z.object({ password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.').max(200) });

export const profile = z.object({
  fullName: required(80, 'your name', 2),
  mobile,
  gender,
  dateOfBirth: birthDate,
  ...studies,
  preferredLocation: optional(trimmed(120, 'location')),
  monthlyBudget: optional(whole(500, 500000)),
  foodPreference: optional(food),
  roomTypePreference: optional(trimmed(20, 'room type')),
  preferredRoommateGender: optional(genderPreference),
  lifestyle: optional(trimmed(300, 'lifestyle')),
  about: optional(trimmed(600, 'about')),
  showProfile: z.boolean(),
});

const money = z.preprocess((v) => (v === '' || v == null ? 0 : v), whole(0, 5_000_000));
const coordinate = (limit) => optional(z.coerce.number().min(-limit).max(limit));
const listingFields = {
  title: required(100, 'a title', 5),
  category: required(20, 'a room type'),
  description: trimmed(2000, 'description').default(''),
  furnishing: z.enum(['unfurnished', 'semi', 'full']).default('unfurnished'),
  preferredGender: genderPreference.default('any'),
  availableBeds: whole(1, 50),
  currentRoommates: z.preprocess((v) => (v === '' || v == null ? 0 : v), whole(0, 50)),
  state: trimmed(60, 'state').default('Maharashtra').transform((v) => v || 'Maharashtra'),
  city: required(60, 'a city'),
  area: required(80, 'an area'),
  street: trimmed(200, 'street').default(''),
  postalCode: z.preprocess((v) => v ?? '', z.string().trim().regex(/^([1-9]\d{5})?$/, 'Enter a 6-digit PIN code.')),
  lat: coordinate(90),
  lng: coordinate(180),
  showExactLocation: z.boolean().default(false),
  shareMobile: z.boolean().default(false),
  college: optional(trimmed(150, 'college')),
  collegeDistanceKm: optional(z.coerce.number({ error: 'Enter a number.' }).min(0).max(200, 'Must be 200 or less.')),
  rent: whole(100, 500000),
  deposit: money,
  maintenance: money,
  electricity: money,
  water: money,
  brokerage: money,
  otherCharges: money,
  foodPreference: food.default('any'),
  smoking: z.enum(['allowed', 'not_allowed', 'any']).default('any'),
  sleepSchedule: z.enum(['early', 'late', 'any']).default('any'),
  tenantType: z.enum(['student', 'working', 'any']).default('student'),
  availableFrom: optional(date),
  expiresAt: optional(date),
  amenities: z.array(z.string().max(30)).max(40).default([]),
  // Order of photos: { id } is one already stored, { file } is the index of a new upload. The first photo is featured.
  media: z.array(z.union([z.object({ id: z.number().int() }), z.object({ file: z.number().int().min(0) })])).max(9).default([]),
};
const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10); // date in India
const notExpired = (v) => !v.expiresAt || v.expiresAt >= today();
const expiryError = { path: ['expiresAt'], message: 'Choose a date that has not passed.' };

export const listing = z.object(listingFields).refine(notExpired, expiryError);
// A draft needs only a title and room type; everything else may still be empty.
export const draft = z.object({
  ...listingFields,
  city: optional(trimmed(60, 'city')),
  area: optional(trimmed(80, 'area')),
  rent: optional(whole(100, 500000)),
  availableBeds: z.preprocess((v) => (v === '' || v == null ? 1 : v), whole(1, 50)),
});
export const listingStatus = z.object({ status: z.enum(['active', 'paused', 'filled']) });

const list = z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v ?? []), z.array(z.string().max(30)).max(20));
const filterNumber = z.preprocess((v) => (v === '' ? undefined : v), z.coerce.number().min(0).max(5_000_000).optional());
export const listingSearch = z.object({
  q: z.string().trim().max(80).default(''),
  category: list,
  gender: z.enum(['male', 'female', '']).default(''),
  minRent: filterNumber,
  maxRent: filterNumber,
  maxDeposit: filterNumber,
  maxCollegeDistance: filterNumber,
  availableBy: z.union([z.iso.date(), z.literal('')]).default(''),
  furnishing: z.enum(['unfurnished', 'semi', 'full', '']).default(''),
  food: z.enum(['veg', 'nonveg', '']).default(''),
  verified: z.enum(['1', '']).default(''),
  amenities: list,
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  sort: z.enum(['latest', 'rent_low', 'rent_high', 'deposit_low', 'nearest']).default('latest'),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12),
});

export const favorite = z.object({ listingId: z.string().max(11) });
export const contact = z.object({ name: required(80, 'your name', 2), email, message: required(2000, 'a message', 10) });

const userId = z.coerce.number().int().min(1);
const note = z.preprocess((v) => v ?? '', trimmed(500, 'message'));
const visitTime = z.iso.datetime({ offset: true, error: 'Choose a date and time.' }).transform((v) => new Date(v))
  .refine((d) => d > new Date(), 'Choose a time in the future.')
  .refine((d) => d < new Date(Date.now() + 90 * 86_400_000), 'Choose a date in the next 90 days.');

export const pageOnly = z.object({ page: z.coerce.number().int().min(1).max(10000).default(1), limit: z.coerce.number().int().min(1).max(48).default(12) });
export const roommatePreferences = z.object({
  city: required(60, 'a city'),
  area: optional(trimmed(80, 'area')),
  monthlyBudget: optional(whole(500, 500000)),
  roomType: optional(trimmed(20, 'room type')),
  genderPreference: genderPreference.default('any'),
  food: optional(food),
  smoking: optional(z.enum(['yes', 'no'])),
  sleepSchedule: optional(z.enum(['early', 'late'])),
  cleanliness: optional(whole(1, 5)),
  studySchedule: optional(z.enum(['morning', 'night', 'flexible'])),
  hobbies: optional(trimmed(300, 'hobbies')),
  moveInDate: optional(date),
  isActive: z.boolean().default(true),
});
export const roommateRequest = z.object({ userId, message: note });
export const roommateAnswer = z.object({ status: z.enum(['accepted', 'rejected', 'cancelled']) });
export const block = z.object({ userId });
export const visitRequest = z.object({ listingId: z.string().max(11), kind: z.enum(['interest', 'visit']), visitAt: optional(visitTime), message: note })
  .refine((v) => v.kind === 'interest' || v.visitAt, { path: ['visitAt'], message: 'Choose a date and time.' });
export const visitChange = z.object({ action: z.enum(['accept', 'reject', 'suggest', 'complete', 'select', 'unselect', 'accept_time', 'ask_visit', 'cancel']), visitAt: optional(visitTime) });
export const openChat = z.object({ listingId: z.string().max(11).optional(), userId: userId.optional() }).refine((v) => v.listingId || v.userId, 'Choose who to chat with.');
export const message = z.object({ conversationId: z.union([z.string(), z.number()]).transform(String), body: z.preprocess((v) => v ?? '', z.string().trim().max(2000, 'Keep this under 2000 characters.')) });
export const notificationSettings = z.object({ email: z.boolean() });

/* Safety and reviews */
const targetId = z.union([z.string().max(20), z.number()]);
export const report = z.object({
  type: z.enum(['listing', 'user', 'message', 'review', 'post']), id: targetId,
  reason: z.enum(['fake', 'fraud', 'abuse', 'wrong_info', 'other'], 'Choose a reason.'),
  details: z.preprocess((v) => v ?? '', trimmed(1000, 'details')),
}).refine((v) => v.reason !== 'other' || v.details.length >= 5, { path: ['details'], message: 'Tell us what is wrong.' });
export const collegeEmail = z.object({ email });
export const checkRequest = z.object({ kind: z.enum(['student_id', 'listing']), listingId: z.string().max(11).optional() });
export const reviewSubject = z.object({ type: z.enum(['listing', 'user']), id: targetId });
export const review = z.object({ type: z.enum(['listing', 'user']), id: targetId, rating: z.coerce.number({ error: 'Choose a rating.' }).int().min(1, 'Choose a rating.').max(5), body: required(1000, 'your review', 10) });

/* Admin */
const page = z.coerce.number().int().min(1).max(10000).default(1);
const q = z.string().trim().max(80).default('');
const among = (...values) => z.enum([...values, '']).default('');
const reason = required(500, 'a reason', 5);
const optionalNote = z.preprocess((v) => v ?? '', trimmed(500, 'note'));
export const adminStudents = z.object({ q, page, status: among('active', 'suspended', 'deactivated') });
export const adminListings = z.object({ q, page, status: among('pending', 'active', 'paused', 'filled', 'rejected', 'draft'), check: among('1') });
export const adminReports = z.object({ page, status: among('open', 'investigating', 'resolved', 'dismissed') });
export const adminDecisions = z.object({ page, status: among('pending', 'approved', 'rejected') });
export const adminActivity = z.object({ page, kind: z.enum(['visits', 'roommates']).default('visits') });
export const adminContacts = z.object({ page, status: among('new', 'answered') });
export const studentAction = z.object({ action: z.enum(['suspend', 'activate', 'unverify']), reason: optionalNote }).refine((v) => v.action !== 'suspend' || v.reason.length >= 5, { path: ['reason'], message: 'Enter a reason (at least 5 characters).' });
export const rejection = z.object({ reason });
export const verified = z.object({ verified: z.boolean() });
export const reportDecision = z.object({ status: z.enum(['open', 'investigating', 'resolved', 'dismissed']), note: optionalNote });
export const decision = z.object({ status: z.enum(['approved', 'rejected']), note: optionalNote }).refine((v) => v.status === 'approved' || v.note.length >= 5, { path: ['note'], message: 'Enter a reason (at least 5 characters).' });
export const contactStatus = z.object({ status: z.enum(['new', 'answered']) });
export const placeSearch = z.object({ q, page, cityId: optional(userId), review: among('1') });
export const place = z.object({
  name: required(150, 'a name', 2), state: optional(trimmed(60, 'state')), cityId: optional(userId), lat: coordinate(90), lng: coordinate(180),
  emailDomain: z.preprocess((v) => (v ? String(v).trim().toLowerCase().replace(/^@/, '') : null), z.string().max(100).regex(/^([a-z0-9-]+\.)+[a-z]{2,}$/, 'Enter a domain like college.ac.in.').nullable()),
  sortOrder: whole(0, 250).optional(), isActive: z.boolean().optional(),
});
export const mergePlace = z.object({ into: userId });
export const faq = z.object({ question: required(200, 'a question', 5), answer: required(1000, 'an answer', 5), sortOrder: whole(0, 250).default(0), isActive: z.boolean().default(true) });
export const announcement = z.object({ title: required(150, 'a title', 5), body: required(500, 'a message', 5) });
export const appSettings = z.object({
  listingApproval: z.boolean(),
  supportEmail: z.union([z.literal(''), email]), supportPhone: z.string().trim().regex(/^(\+?[0-9 -]{8,16})?$/, 'Enter a phone number.'),
});
export const teamMember = z.object({ fullName: required(80, 'a name', 2), email, role: z.enum(['moderator', 'admin']) });
export const teamChange = z.object({ role: z.enum(['moderator', 'admin']).optional(), active: z.boolean().optional() });
export const staffProfile = z.object({ fullName: required(80, 'your name', 2) });

/* Student tools */
const rupeesAndPaise = z.coerce.number({ error: 'Enter an amount.' }).min(0, 'Enter an amount.').max(9_999_999, 'This amount is too large.').refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'Use at most 2 decimal places.');
export const expense = z.object({
  title: required(100, 'a name'),
  category: z.enum(['rent', 'deposit', 'electricity', 'grocery', 'wifi', 'water', 'maintenance', 'cleaning', 'other'], 'Choose an option.'),
  amount: rupeesAndPaise.refine((v) => v > 0, 'Enter an amount.'), spentOn: date, dueOn: optional(date), paidBy: userId,
  split: z.enum(['equal', 'custom']).default('equal'),
  participants: z.array(z.object({ userId, share: optional(rupeesAndPaise) })).min(1, 'Choose who shares this.').max(20),
});
export const expenseSearch = z.object({ month: z.string().regex(/^(20\d{2}-(0[1-9]|1[0-2]))?$/, 'Choose a month.').default('') });
export const sharePaid = z.object({ userId, paid: z.boolean() });
export const settleUp = z.object({ userId });
export const listName = z.object({ name: required(40, 'a name') });
export const moveToList = z.object({ listId: userId.nullable() });
export const compareRooms = z.object({ ids: z.string().max(60).transform((v) => [...new Set(v.split(',').filter(Boolean))]).pipe(z.array(z.string().max(11)).min(1).max(4, 'Compare up to 4 rooms.')) });
export const budget = z.object({ moneyIn: money, rent: money, food: money, travel: money, bills: money, study: money, other: money });
export const checklistItem = z.object({ body: required(150, 'what to do') });
export const tick = z.object({ done: z.boolean() });
export const communitySearch = z.object({ city: z.string().trim().max(60).default(''), page });
export const communityPost = z.object({ body: required(1500, 'your question', 10), city: optional(trimmed(60, 'city')) });
export const communityReply = z.object({ body: required(1500, 'your answer', 2) });
