import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { env } from './config/env.js';
import { handleError, notFound } from './middleware/errors.js';
import { apiLimit } from './middleware/rateLimit.js';
import { api } from './routes/index.js';

export const app = express();
if (env.production) app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: { directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"], // MUI writes style tags
    imgSrc: ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org'],
    connectSrc: ["'self'", env.clientUrl.replace(/^http/, 'ws')],
    mediaSrc: ["'self'", 'blob:'],
    upgradeInsecureRequests: env.production ? [] : null,
  } },
  strictTransportSecurity: env.production,
  crossOriginResourcePolicy: { policy: 'same-site' },
  crossOriginOpenerPolicy: env.production,
  originAgentCluster: env.production,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' }, // map tiles need a referrer
}));
app.use(cors({ origin: env.clientUrl, credentials: true }));

// File names are random and unguessable. Identity documents must never be stored here.
app.use('/uploads', express.static(env.uploadDir, { index: false, dotfiles: 'ignore', immutable: true, maxAge: '30d' }), notFound);

app.use('/api', apiLimit, express.json({ limit: '50kb' }), cookieParser(), api, notFound);

if (existsSync(env.clientDist)) {
  app.use(express.static(env.clientDist, { index: false }));
  app.get('/{*path}', (req, res) => res.sendFile(path.join(env.clientDist, 'index.html')));
}
app.use(notFound);
app.use(handleError);
