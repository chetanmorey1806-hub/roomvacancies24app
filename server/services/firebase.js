import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

// The service account key from Firebase > Project settings > Service accounts. It never leaves the server.
const keyFile = path.join(env.privateDir, 'firebase-admin.json');
let auth = null;
if (!env.test && existsSync(keyFile)) auth = getAuth(initializeApp({ credential: cert(JSON.parse(readFileSync(keyFile, 'utf8'))) }, 'rv24'));

export const phoneConfigured = () => Boolean(auth);

// Checks the token Firebase gave the browser after the SMS code was right, and returns the 10-digit Indian number in it.
export async function verifiedPhone(idToken) {
  if (!auth) throw new AppError(503, 'Mobile verification is not set up on this server.');
  let decoded;
  try {
    decoded = await auth.verifyIdToken(idToken);
  } catch {
    throw new AppError(400, 'The phone check expired. Ask for a new code.');
  }
  const match = /^\+91([6-9]\d{9})$/.exec(decoded.phone_number ?? '');
  if (!match) throw new AppError(400, 'Only Indian mobile numbers can be verified.');
  // The Firebase user is only a means to check the number; nothing else is kept there.
  auth.deleteUser(decoded.uid).catch(() => {});
  return match[1];
}
