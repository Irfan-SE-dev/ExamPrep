// Optional beginner-friendly local MongoDB process. Uses the real MongoDB binary,
// with WiredTiger files in a fixed directory so data survives restarts.
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { serverRoot } from '../src/config.js';

const { MongoClient } = mongoose.mongo;

// Reuse an installed service instead of starting a competing database process.
const client = new MongoClient('mongodb://127.0.0.1:27017', { serverSelectionTimeoutMS: 1500 });
let serviceRunning = false;
try {
  await client.connect();
  await client.db('admin').command({ ping: 1 });
  serviceRunning = true;
} catch { /* Fall back to the optional local server when no service is available. */ }
finally { await client.close(); }
if (serviceRunning) {
  console.log('MongoDB is already running at 127.0.0.1:27017. Use your installed service; no extra database process is needed.');
  process.exit(0);
}

const dbPath = path.join(serverRoot, '.local-mongodb');
await mkdir(dbPath, { recursive: true });
let mongo;
try {
  mongo = await MongoMemoryServer.create({
    binary: { downloadDir: path.join(serverRoot, '.mongodb-binaries') },
    instance: { port: 27017, portGeneration: false, ip: '127.0.0.1', dbPath, storageEngine: 'wiredTiger', dbName: 'examprep' },
  });
  console.log('Local MongoDB is running at mongodb://127.0.0.1:27017/examprep');
  console.log(`Persistent data: ${dbPath}`);
  console.log('Keep this terminal open. Press Ctrl+C to stop safely.');
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    await mongo.stop({ doCleanup: false, force: false });
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
} catch (error) {
  console.error(`Local MongoDB failed: ${error.message}`);
  console.error('The first run requires internet access to download MongoDB. If port 27017 is already used, use your existing MongoDB service instead.');
  process.exitCode = 1;
}
