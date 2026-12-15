import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

const transport = env.smtp && nodemailer.createTransport({
  host: env.smtp.host,
  port: env.smtp.port,
  secure: env.smtp.port === 465,
  auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.password } : undefined,
});

export const emailConfigured = Boolean(transport);
export const outbox = []; // filled only during tests

async function send(to, subject, text) {
  if (env.test) return void outbox.push({ to, subject, text });
  if (transport) return void await transport.sendMail({ from: env.mailFrom, to, subject, text });
  // env.js stops production from starting without SMTP, so this is development only.
  console.log(`\n--- EMAIL NOT SENT (SMTP is not set up) ---\nTo: ${to}\nSubject: ${subject}\n\n${text}\n---\n`);
}

export const sendOtp = (to, code) => send(to, `${code} is your RoomVacancy24 code`, `Your verification code is ${code}. It works for 10 minutes.\n\nIf you did not register on RoomVacancy24, ignore this email.`);
export const sendReset = (to, token) => send(to, 'Reset your RoomVacancy24 password', `Open this link to choose a new password. It works once, for 30 minutes.\n\n${env.clientUrl}/reset-password#${token}\n\nIf you did not ask for this, ignore this email.`);
export const sendNotification = (to, title, body, link) => send(to, title, `${body ? `${body}\n\n` : ''}${link ? `Open: ${env.clientUrl}${link}\n\n` : ''}You can turn these emails off in Notifications on RoomVacancy24.`);
export const sendInvite = (to, role, token) => send(to, `You are now a RoomVacancy24 ${role}`, `An account was made for you. Open this link to choose a password. It works once, for 30 minutes. After that, use "Forgot password" on the login page.\n\n${env.clientUrl}/reset-password#${token}`);
export const sendAccountNotice = (to, subject, text) => send(to, subject, `${text}\n\n${env.clientUrl}/contact`);
