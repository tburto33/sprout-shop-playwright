// Entry point: node runner/src/index.ts
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { createApp } from './app.ts';
import { loadConfig, PROJECT_DIR, type Config } from './config.ts';
import { JobStore } from './db.ts';
import { playwrightExecutor, runDir } from './executor.ts';
import { ConsoleNotifier } from './notifier/console-notifier.ts';
import { EmailNotifier } from './notifier/email-notifier.ts';
import type { Notifier } from './notifier/types.ts';
import { Worker } from './worker.ts';

function buildNotifiers(config: Config): Notifier[] {
  switch (config.notifier) {
    case 'email':
      return [new EmailNotifier(config.smtp)];
    case 'console':
      return [new ConsoleNotifier()];
    case 'none':
      return [];
    default:
      throw new Error(`unknown NOTIFIER "${config.notifier}" (expected email, console or none)`);
  }
}

const config = loadConfig();
mkdirSync(config.runsDir, { recursive: true });

const store = new JobStore(config.dbFile);
const { requeued, abandoned } = store.recoverInterrupted();
if (requeued.length) console.log(`recovered interrupted runs, requeued: ${requeued.join(', ')}`);
if (abandoned.length) console.log(`gave up on runs interrupted too many times: ${abandoned.join(', ')}`);

const worker = new Worker({
  store,
  executor: playwrightExecutor({ projectDir: PROJECT_DIR, runsDir: config.runsDir, log: console.log }),
  notifiers: buildNotifiers(config),
  reportUrl: (job) =>
    existsSync(path.join(runDir(config.runsDir, job.id), 'report', 'index.html'))
      ? `${config.publicUrl}/runs/${job.id}/report/`
      : undefined,
});

const app = createApp({
  store,
  secret: config.secret,
  runsDir: config.runsDir,
  publicUrl: config.publicUrl,
  onEnqueued: () => worker.wake(),
});

const server = app.listen(config.port, () => {
  console.log(`runner listening on ${config.publicUrl} (notifier: ${config.notifier}, db: ${config.dbFile})`);
  worker.start();
});

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received, shutting down`);
  server.close();
  await worker.stop(); // aborts the current run and returns it to the queue
  store.close();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
