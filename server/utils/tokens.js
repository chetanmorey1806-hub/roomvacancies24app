import { createHash, randomBytes, randomInt } from 'node:crypto';

export const sha256 = (value) => createHash('sha256').update(value).digest('hex');
export const randomToken = () => randomBytes(32).toString('hex');
export const otpCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');

// No 0/O or 1/I, so an ID can be read out over the phone.
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const listingId = () => `RV24-${Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')}`;
