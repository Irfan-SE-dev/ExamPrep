import mongoose from 'mongoose';

export function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

export function text(value, label, min = 1, max = 200) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    fail(400, `${label} must be ${min}–${max} characters.`);
  }
  return value.trim();
}

export function id(value, label = 'ID') {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value) || !mongoose.isValidObjectId(value)) {
    fail(400, `Invalid ${label}.`);
  }
  return value;
}

export function emailAddress(value) {
  const email = text(value, 'Email', 3, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid email address.');
  return email;
}

export function passwordValue(value) {
  if (typeof value !== 'string' || value.length < 10 || Buffer.byteLength(value, 'utf8') > 72) {
    fail(400, 'Password must be at least 10 characters and at most 72 UTF-8 bytes.');
  }
  return value;
}

export const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
