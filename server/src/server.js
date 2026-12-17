import mongoose from 'mongoose';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { startReminderCron } from './modules/jobs/reminder.job.js';

async function start() {
  if (!env.mongodbUri) {
    console.error('MONGODB_URI is required in environment');
    process.exit(1);
  }

  await mongoose.connect(env.mongodbUri);
  console.info('Connected to MongoDB');

  startReminderCron();

  const app = createApp();
  app.listen(env.port, () => {
    console.info(`ChitManager server listening on port ${env.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
