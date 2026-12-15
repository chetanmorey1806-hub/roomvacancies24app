export const GENDER = { male: 'Boy', female: 'Girl', other: 'Other' };
export const PREFERRED = { any: 'Anyone', male: 'Boys only', female: 'Girls only' };
export const FURNISHING = { unfurnished: 'Unfurnished', semi: 'Semi-furnished', full: 'Furnished' };
export const FOOD = { any: 'Any food', veg: 'Vegetarian', nonveg: 'Non-vegetarian' };
export const SMOKING = { any: 'No preference', not_allowed: 'Not allowed', allowed: 'Allowed' };
export const SLEEP = { any: 'No preference', early: 'Early sleeper', late: 'Late sleeper' };
export const TENANT = { student: 'Students', working: 'Working people', any: 'Students or working' };
export const YEARS = ['1st year', '2nd year', '3rd year', '4th year', '5th year', 'Postgraduate', 'PhD', 'Coaching'];
export const STATUS = {
  draft: { label: 'Draft', color: 'default' }, pending: { label: 'Waiting for approval', color: 'warning' }, active: { label: 'Open', color: 'success' },
  paused: { label: 'Paused', color: 'warning' }, filled: { label: 'Filled', color: 'secondary' }, expired: { label: 'Expired', color: 'error' }, rejected: { label: 'Rejected', color: 'error' },
};

export const REASONS = { fake: 'Fake or already taken', fraud: 'Asking for money in advance', abuse: 'Rude, threatening or unsafe', wrong_info: 'Wrong details', other: 'Something else' };

export const EXPENSE = { rent: 'Rent', deposit: 'Deposit', electricity: 'Electricity', grocery: 'Groceries', wifi: 'Wi-Fi', water: 'Water', maintenance: 'Maintenance', cleaning: 'Cleaning', other: 'Other' };
export const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10); // date in India

export const rupees = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })}`;
export const shortDate = (value) => new Date(value.length === 10 ? `${value}T00:00` : value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const isFuture = (iso) => Boolean(iso) && new Date(`${iso}T00:00`) > new Date();
export const beds = (n) => `${n} ${n === 1 ? 'bed' : 'beds'} free`;
export const media = (name) => `/uploads/${name}`;
export const place = (...parts) => parts.filter(Boolean).join(', ');
export const choices = (map) => Object.entries(map).map(([value, label]) => ({ value, label }));
