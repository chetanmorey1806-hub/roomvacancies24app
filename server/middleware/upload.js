import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export const MAX_IMAGES = 8;
export const MAX_VIDEOS = 1;
const IMAGE_BYTES = 5 * 1024 * 1024;
const VIDEO_BYTES = 25 * 1024 * 1024;
for (const dir of [env.uploadDir, env.privateDir]) mkdirSync(dir, { recursive: true });

const storage = multer.memoryStorage();
export const listingMedia = multer({ storage, limits: { fileSize: VIDEO_BYTES, files: MAX_IMAGES + MAX_VIDEOS, fields: 2, fieldSize: 64 * 1024 } }).array('media', MAX_IMAGES + MAX_VIDEOS);
export const profilePhoto = multer({ storage, limits: { fileSize: IMAGE_BYTES, files: 1, fields: 0 } }).single('photo');

export const chatImage = multer({ storage, limits: { fileSize: IMAGE_BYTES, files: 1, fields: 2, fieldSize: 16 * 1024 } }).single('image');
export const identityDocument = multer({ storage, limits: { fileSize: IMAGE_BYTES, files: 1, fields: 2, fieldSize: 1024 } }).single('document');

// Decides the type from the file's own bytes. The name and type sent by the browser are ignored.
function detect(buffer) {
  if (buffer.subarray(0, 3).toString('hex') === 'ffd8ff') return { ext: 'jpg', type: 'image' };
  if (buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return { ext: 'png', type: 'image' };
  if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') return { ext: 'webp', type: 'image' };
  if (buffer.toString('latin1', 4, 8) === 'ftyp') return { ext: 'mp4', type: 'video' };
  if (buffer.subarray(0, 4).toString('hex') === '1a45dfa3') return { ext: 'webm', type: 'video' };
  return null;
}

export function inspect(files, { video = false } = {}) {
  return files.map((file) => {
    const kind = detect(file.buffer);
    if (!kind || (kind.type === 'video' && !video)) throw new AppError(400, video ? 'Use JPG, PNG or WebP photos, or an MP4 or WebM video.' : 'Use a JPG, PNG or WebP photo.', { field: 'media' });
    if (kind.type === 'image' && file.size > IMAGE_BYTES) throw new AppError(400, 'Each photo must be under 5 MB.', { field: 'media' });
    return { name: `${randomUUID()}.${kind.ext}`, type: kind.type, buffer: file.buffer };
  });
}

const write = (dir) => (files) => Promise.all(files.map((f) => writeFile(path.join(dir, f.name), f.buffer)));
const erase = (dir) => (names) => Promise.all(names.filter(Boolean).map((n) => rm(path.join(dir, path.basename(n)), { force: true })));
export const store = write(env.uploadDir);
export const discard = erase(env.uploadDir);
export const storePrivate = write(env.privateDir);
export const discardPrivate = erase(env.privateDir);
