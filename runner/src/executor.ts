// Runs `playwright test --grep <tag>` as a child process and reads back its JSON report.
// The worker depends on the Executor type, so tests can swap in a fake that doesn't launch browsers.
import { spawn } from 'node:child_process';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { Job } from './db.ts';
import { summarize, type JsonReport, type RunSummary } from './results.ts';

export type Executor = (job: Job, signal?: AbortSignal) => Promise<RunSummary>;

export interface PlaywrightExecutorOptions {
  /** Repo root: where playwright.config.ts lives. */
  projectDir: string;
  /** Per-run output lands in <runsDir>/<job id>/ (results.json, report/, artifacts/). */
  runsDir: string;
  /** Extra environment for the test process (e.g. BASE_URL). */
  env?: NodeJS.ProcessEnv;
  log?: (line: string) => void;
}

export function runDir(runsDir: string, jobId: number) {
  return path.join(runsDir, String(jobId));
}

export function playwrightExecutor(opts: PlaywrightExecutorOptions): Executor {
  // Run Playwright's CLI with this same Node binary. Avoids `npx`, which needs a shell on Windows.
  const cli = createRequire(path.join(opts.projectDir, 'package.json')).resolve('@playwright/test/cli');

  return async (job, signal) => {
    const dir = runDir(opts.runsDir, job.id);
    await rm(dir, { recursive: true, force: true }); // a requeued job starts clean
    await mkdir(dir, { recursive: true });
    const jsonFile = path.join(dir, 'results.json');

    // Arguments go straight to the process (no shell), so the tag can't inject commands.
    // The tag is also validated in the API before it ever reaches the queue.
    const args = [cli, 'test', '--grep', job.tag, '--reporter=json,html', `--output=${path.join(dir, 'artifacts')}`];
    const code = await new Promise<number | null>((resolve, reject) => {
      const child = spawn(process.execPath, args, {
        cwd: opts.projectDir,
        signal,
        env: {
          ...process.env,
          ...opts.env,
          PLAYWRIGHT_JSON_OUTPUT_FILE: jsonFile,
          PLAYWRIGHT_HTML_OUTPUT_DIR: path.join(dir, 'report'),
          PLAYWRIGHT_HTML_OPEN: 'never',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const forward = (chunk: Buffer) => {
        for (const line of chunk.toString().split(/\r?\n/)) if (line.trim()) opts.log?.(`[run ${job.id}] ${line}`);
      };
      child.stdout.on('data', forward);
      child.stderr.on('data', forward);
      child.on('error', reject);
      child.on('close', resolve);
    });

    // Exit code 1 just means "some tests failed", and the JSON is still there. Only a
    // missing or unreadable report means the run itself broke.
    let report: JsonReport;
    try {
      report = JSON.parse(await readFile(jsonFile, 'utf8'));
    } catch {
      throw new Error(`playwright exited with code ${code} and wrote no JSON report`);
    }
    const summary = summarize(report);
    const total = Object.values(summary.counts).reduce((a, b) => a + b, 0);
    if (total === 0) {
      const detail = report.errors?.map((e) => e.message).filter(Boolean).join('; ');
      throw new Error(detail ? `run produced no test results: ${detail}` : `no tests matched ${job.tag}`);
    }
    return summary;
  };
}
