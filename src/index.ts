import cron from 'node-cron';
import { execute as executeTadawulRunner } from './runners/tadawul-exg-runner';
import { execute as executeTradingViewRunner } from './runners/trading-view-runner';

async function runWeeklyJob() {
  console.log(`Weekly job started: ${new Date().toISOString()}`);

  await executeTadawulRunner();
  await executeTradingViewRunner();

  console.log(`Weekly job completed: ${new Date().toISOString()}`);
}

// Schedule: every Friday at midnight
cron.schedule('0 0 * * 5', runWeeklyJob);

// Run once immediately for testing
runWeeklyJob();

console.log('Script started. Weekly job scheduled for Fridays 00:00.');
