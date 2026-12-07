import multer from 'multer';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { fileTypeFromBuffer } from 'file-type';
import { config } from './config.js';
import { fail } from './helpers.js';

export const maxFileSize = 25 * 1024 * 1024;
const types = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.txt': 'text/plain' };
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxFileSize, files: 1, fields: 7, fieldSize: 10000, parts: 8 },
  fileFilter(req, file, cb) {
    const expected = types[path.extname(file.originalname).toLowerCase()];
    if (!expected || file.mimetype !== expected) {
      return cb(Object.assign(new Error('Upload a PDF, PNG, JPEG, or TXT file with a matching file type.'), { status: 400 }));
    }
    cb(null, true);
  },
}).single('file');

export async function validateFile(file) {
  if (!file || !file.buffer.length) fail(400, 'Choose a non-empty file.');
  if (file.size > maxFileSize) fail(413, 'Files must be 25 MB or smaller.');
  const extension = path.extname(file.originalname).toLowerCase();
  const expected = types[extension];
  if (!expected || file.mimetype !== expected) fail(400, 'Unsupported file type.');
  if (expected === 'text/plain') {
    try {
      const value = new TextDecoder('utf-8', { fatal: true }).decode(file.buffer);
      if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(value)) fail(400, 'TXT files must contain plain UTF-8 text.');
    } catch {
      fail(400, 'TXT files must contain plain UTF-8 text.');
    }
  } else {
    let detected;
    try { detected = await fileTypeFromBuffer(file.buffer); } catch { /* Report malformed content below. */ }
    if (detected?.mime !== expected) fail(400, 'File contents do not match the selected PDF or image format.');
  }
  return extension;
}

export async function storeFile(file) {
  const extension = await validateFile(file);
  await mkdir(config.uploadDir, { recursive: true });
  const storageName = `${randomUUID()}${extension}`;
  await writeFile(path.join(config.uploadDir, storageName), file.buffer, { flag: 'wx' });
  const originalName = path.basename(file.originalname.replaceAll('\\', '/'))
    .replace(/[\x00-\x1F\x7F"<>]/g, '_').slice(-180) || `resource${extension}`;
  return { storageName, originalName, mimeType: file.mimetype, size: file.buffer.length };
}

export async function removeFile(storageName) {
  await unlink(path.join(config.uploadDir, storageName)).catch(error => {
    if (error.code !== 'ENOENT') console.error('Unable to clean up an upload:', error.message);
  });
}
