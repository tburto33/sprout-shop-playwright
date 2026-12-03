import fs from 'node:fs';
import path from 'node:path';

export const PROJECT_DIR = path.resolve(import.meta.dirname, '..', '..');

// Same optional .env as the test suite (Node's built-in loader). Real env vars win.
const envFile = path.join(PROJECT_DIR, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const env = process.env;

function required(name: string): string {
  const value = env[name];
  if (!value) throw new Error(`${name} must be set (see .env.example)`);
  return value;
}

export function loadConfig() {
  const port = Number(env.RUNNER_PORT ?? 4000);
  const dataDir = path.resolve(PROJECT_DIR, env.RUNNER_DATA_DIR ?? 'runner-data');
  return {
    port,
    secret: required('RUNNER_SECRET'),
    publicUrl: (env.RUNNER_PUBLIC_URL ?? `http://localhost:${port}`).replace(/\/$/, ''),
    dataDir,
    dbFile: path.join(dataDir, 'runner.db'),
    runsDir: path.join(dataDir, 'runs'),
    notifier: env.NOTIFIER ?? 'email', // email | console | none
    smtp: {
      host: env.SMTP_HOST ?? 'localhost',
      port: Number(env.SMTP_PORT ?? 1025),
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
      from: env.REPORT_FROM ?? 'Sprout Runner <runner@sprout.test>',
      to: env.REPORT_TO ?? 'qa-reports@sprout.test',
    },
  };
}

export type Config = ReturnType<typeof loadConfig>;
