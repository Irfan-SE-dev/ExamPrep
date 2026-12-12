import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const serverRoot = fileURLToPath(new URL('../', import.meta.url));
dotenv.config({ path: path.join(serverRoot, '.env'), quiet: true });

export const config = {
  port: Number(process.env.PORT || 5000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/examprep',
  jwtSecret: process.env.JWT_SECRET || '',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  production: process.env.NODE_ENV === 'production',
  trustProxyHops: /^\d+$/.test(process.env.TRUST_PROXY_HOPS || '') ? Number(process.env.TRUST_PROXY_HOPS) : 0,
  uploadDir: path.resolve(process.env.UPLOAD_DIR || path.join(serverRoot, 'uploads')),
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  groqApiKey: process.env.GROQ_API_KEY || '',
};

export function validateConfig() {
  if (config.jwtSecret.length < 32 || config.jwtSecret.startsWith('replace-this')) {
    throw new Error('Set JWT_SECRET in server/.env to a random secret of at least 32 characters. See README.');
  }
}
