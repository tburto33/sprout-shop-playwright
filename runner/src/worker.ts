// Pulls one job at a time off the SQLite queue, runs it, stores the result, then notifies.
//
// One at a time is deliberate: every run drives three browsers and Playwright already
// parallelizes inside a run, so concurrent runs would just fight over CPU and make
// timing-sensitive tests flaky.
import type { Job, JobStore } from './db.ts';
import type { Executor } from './executor.ts';
import type { Notifier } from './notifier/types.ts';

export interface WorkerOptions {
  store: JobStore;
  executor: Executor;
  notifiers: Notifier[];
  /** Returns the public report URL for a finished job, or undefined if there is no report. */
  reportUrl?: (job: Job) => string | undefined;
  /** Fallback poll interval; enqueue() also wakes the worker immediately via wake(). */
  pollMs?: number;
  log?: (line: string) => void;
}

export class Worker {
  private readonly opts: WorkerOptions;
  private running = false;
  private loop: Promise<void> | undefined;
  private wakeUp: (() => void) | undefined;
  private current: { job: Job; abort: AbortController } | undefined;

  constructor(opts: WorkerOptions) {
    this.opts = opts;
  }

  private log(line: string) {
    (this.opts.log ?? console.log)(line);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.loop = this.run();
  }

  /** Called after enqueueing so a new job starts now instead of on the next poll. */
  wake(): void {
    this.wakeUp?.();
  }

  /** Stops after aborting the current run (if any) and returning it to the queue. */
  async stop(): Promise<void> {
    this.running = false;
    this.current?.abort.abort();
    this.wake();
    await this.loop;
  }

  get busyWith(): number | undefined {
    return this.current?.job.id;
  }

  private async run(): Promise<void> {
    // Finish any report emails that a previous crash cut off.
    for (const job of this.opts.store.unnotifiedFinished()) await this.notify(job);

    while (this.running) {
      const job = this.opts.store.claimNext();
      if (!job) {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, this.opts.pollMs ?? 1000);
          this.wakeUp = () => {
            clearTimeout(timer);
            resolve();
          };
        });
        this.wakeUp = undefined;
        continue;
      }
      await this.process(job);
    }
  }

  private async process(job: Job): Promise<void> {
    const abort = new AbortController();
    this.current = { job, abort };
    this.log(`run ${job.id}: started ${job.tag} (attempt ${job.attempts}) for ${job.requestedBy}`);

    let finished: Job;
    try {
      const summary = await this.opts.executor(job, abort.signal);
      finished = this.opts.store.finish(job.id, {
        status: summary.counts.failed > 0 ? 'failed' : 'passed',
        counts: summary.counts,
        failures: summary.failures,
      });
    } catch (err) {
      if (abort.signal.aborted) {
        // Shutting down: put it back so the next start picks it up again.
        this.opts.store.release(job.id);
        this.log(`run ${job.id}: interrupted by shutdown, returned to queue`);
        this.current = undefined;
        return;
      }
      finished = this.opts.store.fail(job.id, err instanceof Error ? err.message : String(err));
    }
    this.current = undefined;
    this.log(`run ${job.id}: ${finished.status}${finished.error ? ` (${finished.error})` : ''}`);
    await this.notify(finished);
  }

  private async notify(job: Job): Promise<void> {
    const errors: string[] = [];
    const reportUrl = this.opts.reportUrl?.(job);
    // One notifier failing (e.g. SMTP down) must not stop the others or crash the worker.
    for (const notifier of this.opts.notifiers) {
      try {
        await notifier.notify({ job, reportUrl });
      } catch (err) {
        const message = `${notifier.name}: ${err instanceof Error ? err.message : String(err)}`;
        errors.push(message);
        this.log(`run ${job.id}: notify failed (${message})`);
      }
    }
    this.opts.store.markNotified(job.id, errors.length ? errors.join('; ') : null);
  }
}
