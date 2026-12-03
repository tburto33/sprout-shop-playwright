import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { JobStore, type Job } from '../src/db.ts';
import type { Executor } from '../src/executor.ts';
import type { Notifier, RunReport } from '../src/notifier/types.ts';
import { Worker } from '../src/worker.ts';
import { counts } from './helpers.ts';

class RecordingNotifier implements Notifier {
  readonly name = 'recording';
  readonly reports: RunReport[] = [];
  async notify(report: RunReport) {
    this.reports.push(report);
  }
}

const quiet = () => {};

/** Starts a worker, waits until `done()` is true, then stops it. */
async function runUntil(worker: Worker, done: () => boolean) {
  worker.start();
  const deadline = Date.now() + 5000;
  while (!done()) {
    if (Date.now() > deadline) throw new Error('timed out waiting for the worker');
    await new Promise((r) => setTimeout(r, 10));
  }
  await worker.stop();
}

describe('worker', () => {
  test('runs a job, marks it passed and sends one report', async () => {
    const store = new JobStore(':memory:');
    const notifier = new RecordingNotifier();
    const executor: Executor = async () => ({ counts: counts(4), failures: [], durationMs: 100 });
    const job = store.enqueue('@smoke', 'alex');
    const worker = new Worker({ store, executor, notifiers: [notifier], pollMs: 10, log: quiet, reportUrl: (j) => `http://r/${j.id}` });

    await runUntil(worker, () => notifier.reports.length === 1);

    const saved = store.get(job.id)!;
    assert.equal(saved.status, 'passed');
    assert.deepEqual(saved.counts, counts(4));
    assert.ok(saved.notifiedAt);
    assert.equal(notifier.reports[0].job.status, 'passed');
    assert.equal(notifier.reports[0].reportUrl, `http://r/${job.id}`);
  });

  test('marks a run with failing tests as failed and passes the failures on', async () => {
    const store = new JobStore(':memory:');
    const notifier = new RecordingNotifier();
    const executor: Executor = async () => ({ counts: counts(3, 1), failures: ['cart › badge [firefox]'], durationMs: 1 });
    store.enqueue('@smoke', 'alex');
    await runUntil(new Worker({ store, executor, notifiers: [notifier], pollMs: 10, log: quiet }), () => notifier.reports.length === 1);

    assert.equal(notifier.reports[0].job.status, 'failed');
    assert.deepEqual(notifier.reports[0].job.failures, ['cart › badge [firefox]']);
  });

  test('marks a run that blows up as error and still notifies', async () => {
    const store = new JobStore(':memory:');
    const notifier = new RecordingNotifier();
    const executor: Executor = async () => {
      throw new Error('no tests matched @nope');
    };
    store.enqueue('@nope', 'alex');
    await runUntil(new Worker({ store, executor, notifiers: [notifier], pollMs: 10, log: quiet }), () => notifier.reports.length === 1);

    assert.equal(notifier.reports[0].job.status, 'error');
    assert.equal(notifier.reports[0].job.error, 'no tests matched @nope');
  });

  test('runs jobs one at a time, in order', async () => {
    const store = new JobStore(':memory:');
    const notifier = new RecordingNotifier();
    let active = 0;
    let maxActive = 0;
    const order: number[] = [];
    const executor: Executor = async (job) => {
      active++;
      maxActive = Math.max(maxActive, active);
      order.push(job.id);
      await new Promise((r) => setTimeout(r, 20));
      active--;
      return { counts: counts(1), failures: [], durationMs: 20 };
    };
    const ids = [1, 2, 3].map(() => store.enqueue('@smoke', 'alex').id);
    await runUntil(new Worker({ store, executor, notifiers: [notifier], pollMs: 10, log: quiet }), () => notifier.reports.length === 3);

    assert.equal(maxActive, 1);
    assert.deepEqual(order, ids);
  });

  test('a failing notifier does not stop the others and is recorded on the job', async () => {
    const store = new JobStore(':memory:');
    const good = new RecordingNotifier();
    const broken: Notifier = {
      name: 'smtp',
      notify: async () => {
        throw new Error('connection refused');
      },
    };
    const executor: Executor = async () => ({ counts: counts(1), failures: [], durationMs: 1 });
    const job = store.enqueue('@smoke', 'alex');
    await runUntil(new Worker({ store, executor, notifiers: [broken, good], pollMs: 10, log: quiet }), () => good.reports.length === 1);

    assert.equal(store.get(job.id)!.notifyError, 'smtp: connection refused');
  });

  test('stopping mid-run returns the job to the queue without spending an attempt', async () => {
    const store = new JobStore(':memory:');
    let started = false;
    const executor: Executor = (_job, signal) =>
      new Promise((_resolve, reject) => {
        started = true;
        signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    const job = store.enqueue('@smoke', 'alex');
    await runUntil(new Worker({ store, executor, notifiers: [], pollMs: 10, log: quiet }), () => started);

    const saved = store.get(job.id)!;
    assert.equal(saved.status, 'queued');
    assert.equal(saved.attempts, 0);
  });

  test('on start, sends reports that a crash cut off', async () => {
    const store = new JobStore(':memory:');
    const notifier = new RecordingNotifier();
    const job: Job = store.enqueue('@smoke', 'alex');
    store.claimNext();
    store.finish(job.id, { status: 'passed', counts: counts(2), failures: [] }); // crashed before notifying
    const executor: Executor = async () => assert.fail('nothing should run');

    await runUntil(new Worker({ store, executor, notifiers: [notifier], pollMs: 10, log: quiet }), () => notifier.reports.length === 1);
    assert.equal(notifier.reports[0].job.id, job.id);
    assert.ok(store.get(job.id)!.notifiedAt);
  });
});
