import mongoose from 'mongoose';
import { config } from './config.js';
import { seedDemo, demoPassword, demoUsers } from './seed-data.js';

try {
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 5000 });
  const result = await seedDemo();
  console.log(`Seed complete. Added ${result.created} resources. Existing records were preserved.`);
  console.log('New demo accounts (local learning only):');
  for (const user of demoUsers) console.log(`${user.role}: ${user.email}`);
  console.log(`Initial demo password: ${demoPassword} (existing account passwords are unchanged).`);
} catch (error) {
  console.error(`Seed failed: ${error.message}`);
  console.error('Start MongoDB or configure an Atlas MONGODB_URI in server/.env.');
  process.exitCode = 1;
} finally { await mongoose.disconnect(); }
