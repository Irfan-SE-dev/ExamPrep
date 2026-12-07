import path from 'node:path';
import { config } from './config.js';

// Strategy pattern: each allowed file type owns its safe inline preview policy.
const deliveryStrategies = new Map([
  ['application/pdf', { contentSecurityPolicy: "default-src 'none'; style-src 'unsafe-inline'" }],
  ['image/png', { contentSecurityPolicy: "sandbox; default-src 'none'; style-src 'unsafe-inline'" }],
  ['image/jpeg', { contentSecurityPolicy: "sandbox; default-src 'none'; style-src 'unsafe-inline'" }],
  ['text/plain', { contentSecurityPolicy: "sandbox; default-src 'none'; style-src 'unsafe-inline'" }],
]);

export function fileDeliveryHeaders(resource, download) {
  const strategy = deliveryStrategies.get(resource.mimeType);
  if (!strategy) throw Object.assign(new Error('Unsupported stored file type.'), { status: 400 });
  return {
    'Cache-Control': 'private, no-store',
    'Content-Type': resource.mimeType,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': strategy.contentSecurityPolicy,
    'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(resource.originalName)}`,
  };
}

export function storedFilePath(resource) {
  return path.join(config.uploadDir, resource.storageName);
}
