import test from 'node:test';
import assert from 'node:assert/strict';
import { emailAddress, escapeRegex, id, passwordValue, text } from '../src/helpers.js';

test('text trims surrounding whitespace and enforces its length limits', () => {
  assert.equal(text('  Exam notes  ', 'Title', 2, 20), 'Exam notes');
  assert.throws(() => text(' ', 'Title', 1, 20), { status: 400 });
  assert.throws(() => text('too long', 'Title', 1, 3), { status: 400 });
  assert.throws(() => text(42, 'Title'), { status: 400 });
});

test('emailAddress normalizes valid addresses and rejects malformed input', () => {
  assert.equal(emailAddress('  Student@Example.COM '), 'student@example.com');
  assert.throws(() => emailAddress('not-an-email'), { status: 400 });
  assert.throws(() => emailAddress('student @example.com'), { status: 400 });
});

test('passwordValue enforces the minimum length and UTF-8 byte limit', () => {
  assert.equal(passwordValue('LongEnough123'), 'LongEnough123');
  assert.throws(() => passwordValue('short'), { status: 400 });
  assert.throws(() => passwordValue('é'.repeat(37)), { status: 400 });
});

test('id accepts Mongo object IDs and rejects malformed IDs', () => {
  const validId = '507f1f77bcf86cd799439011';
  assert.equal(id(validId), validId);
  assert.equal(id(validId.toUpperCase()), validId.toUpperCase());
  assert.throws(() => id('not-an-id'), { status: 400 });
  assert.throws(() => id(42), { status: 400 });
});

test('escapeRegex makes search text literal', () => {
  const escaped = escapeRegex('CLO-1 (draft).*');
  assert.equal(new RegExp(escaped).test('CLO-1 (draft).*'), true);
  assert.equal(new RegExp(escaped).test('CLO-1 draftXYZ'), false);
});
