import mongoose from 'mongoose';
import { config, validateConfig } from './config.js';
import { createApp } from './app.js';
import { User, Subject, Resource, Rating, Feedback, Notification, AccountToken, SecurityBucket, UploadLease, SecurityEvent } from './models.js';

try {
  validateConfig();
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([User.init(), Subject.init(), Resource.init(), Rating.init(), Feedback.init(), Notification.init(), AccountToken.init(), SecurityBucket.init(), UploadLease.init(), SecurityEvent.init()]);
  const server = createApp().listen(config.port, () => console.log(`ExamPrep API: http://localhost:${config.port}`));
  server.on('error', error => { console.error(`Server failed: ${error.message}`); process.exit(1); });
  const shutdown = () => server.close(async () => { await mongoose.disconnect(); process.exit(0); });
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
} catch (error) {
  console.error(`ExamPrep could not start: ${error.message}`);
  console.error('Check server/.env, start MongoDB or use an Atlas URI, then try again.');
  await mongoose.disconnect();
  process.exitCode = 1;
}
