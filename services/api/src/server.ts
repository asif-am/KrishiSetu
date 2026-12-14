// First import: puts the .env in place before any other module reads it.
import './config/loadEnv.js';
import { app } from './app.js';
import { connectDB, closeDB, ensureDbIndexes } from './config/db.js';
import { env } from './config/env.js';
import { seedDatabase } from './services/seed.js';
import { startDailyAlertScan } from './services/alertScan.js';
import { startFarmerJobs } from './services/farmerJobs.js';

const PORT = env.port;

async function start() {
  try {
    await connectDB();
  } catch (error) {
    console.error(`\n[API] Cannot start. ${(error as Error).message}\n`);
    process.exit(1);
  }

  await ensureDbIndexes().catch((error) => console.warn('[DB] Index build skipped:', (error as Error).message));

  await seedDatabase().catch((error) => console.warn('[Seed] Skipped:', (error as Error).message));

  startDailyAlertScan();
  startFarmerJobs();

  const host = process.env.HOST?.trim() || '0.0.0.0';

  app.listen(PORT, host, () => {
    console.log(`\nHarvesta API\n  API:      http://localhost:${PORT}\n  Health:   http://localhost:${PORT}/health\n  Database: MongoDB\n`);
  });
}

async function shutdown(signal: string) {
  console.log(`[API] ${signal} received. Shutting down.`);
  await closeDB();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

void start();
