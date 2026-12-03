// Sends a signed run request to the runner and (by default) waits for the result.
//   node runner/scripts/trigger.ts @smoke
//   node runner/scripts/trigger.ts @regression --by alex --no-wait
// Reads RUNNER_SECRET / RUNNER_URL from the environment or .env.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { signedHeaders } from '../src/signature.ts';

const envFile = path.resolve(import.meta.dirname, '..', '..', '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { by: { type: 'string', default: process.env.USER ?? process.env.USERNAME ?? 'cli' }, 'no-wait': { type: 'boolean' } },
});

const tag = positionals[0] ?? '@smoke';
const url = (process.env.RUNNER_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const secret = process.env.RUNNER_SECRET;
if (!secret) {
  console.error('RUNNER_SECRET is not set (put it in .env, see .env.example)');
  process.exit(2);
}

const body = JSON.stringify({ tag, requestedBy: values.by });
const res = await fetch(`${url}/runs`, { method: 'POST', headers: signedHeaders(secret, body), body });
const created = await res.json();
if (res.status !== 202) {
  console.error(`runner answered ${res.status}:`, created);
  process.exit(1);
}
console.log(`queued run #${created.id}: ${created.statusUrl}`);
if (values['no-wait']) process.exit(0);

let job;
do {
  await new Promise((r) => setTimeout(r, 2000));
  job = await (await fetch(created.statusUrl)).json();
  process.stdout.write(`\r${job.status}...   `);
} while (job.status === 'queued' || job.status === 'running');

console.log(`\nrun #${job.id} ${job.status}`, job.counts ?? job.error);
if (job.reportUrl) console.log(`report: ${job.reportUrl}`);
process.exit(job.status === 'passed' ? 0 : 1);
