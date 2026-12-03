import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, test } from 'node:test';
import { JobStore, MAX_ATTEMPTS } from '../src/db.ts';
import { counts, tempDir } from './helpers.ts';

describe('job store', () => {
  test('moves a job through queued -> running -> passed', () => {
    const store = new JobStore(':memory:');
    const job = store.enqueue('@smoke', 'alex');
    assert.equal(job.status, 'queued');
    assert.equal(job.attempts, 0);

    const claimed = store.claimNext()!;
    assert.equal(claimed.id, job.id);
    assert.equal(claimed.status, 'running');
    assert.equal(claimed.attempts, 1);
    assert.ok(claimed.startedAt);

    const done = store.finish(job.id, { status: 'passed', counts: counts(5), failures: [] });
    assert.equal(done.status, 'passed');
    assert.deepEqual(done.counts, counts(5));
    assert.ok(done.finishedAt);
  });

  test('records failures and errors', () => {
    const store = new JobStore(':memory:');
    const a = store.enqueue('@smoke', 'alex');
    const b = store.enqueue('@smoke', 'alex');
    store.claimNext();
    const failed = store.finish(a.id, { status: 'failed', counts: counts(3, 1), failures: ['login › fails [chromium]'] });
    assert.deepEqual(failed.failures, ['login › fails [chromium]']);

    store.claimNext();
    const errored = store.fail(b.id, 'browser crashed');
    assert.equal(errored.status, 'error');
    assert.equal(errored.error, 'browser crashed');
    assert.equal(errored.counts, null);
  });

  test('claims jobs oldest first, one at a time', () => {
    const store = new JobStore(':memory:');
    const first = store.enqueue('@smoke', 'a');
    const second = store.enqueue('@regression', 'b');
    assert.equal(store.claimNext()!.id, first.id);
    assert.equal(store.claimNext()!.id, second.id);
    assert.equal(store.claimNext(), undefined);
  });

  test('cannot finish a job that is not running', () => {
    const store = new JobStore(':memory:');
    const job = store.enqueue('@smoke', 'alex');
    assert.throws(() => store.finish(job.id, { status: 'passed', counts: counts(1), failures: [] }), /not running/);
  });

  test('rejects an unknown status at the database level', () => {
    const store = new JobStore(':memory:');
    const job = store.enqueue('@smoke', 'alex');
    assert.throws(() => store.db.prepare(`UPDATE jobs SET status = 'banana' WHERE id = ?`).run(job.id), /CHECK constraint/);
  });

  test('jobs survive closing and reopening the database file', () => {
    const file = path.join(tempDir(), 'runner.db');
    const store = new JobStore(file);
    const queued = store.enqueue('@smoke', 'alex');
    store.close();

    const reopened = new JobStore(file);
    assert.equal(reopened.get(queued.id)?.status, 'queued');
    reopened.close();
  });

  test('after a restart, an interrupted running job is requeued and runs again', () => {
    const file = path.join(tempDir(), 'runner.db');
    const before = new JobStore(file);
    const job = before.enqueue('@smoke', 'alex');
    before.claimNext();
    before.close(); // simulated crash: the job is left "running"

    const after = new JobStore(file);
    assert.deepEqual(after.recoverInterrupted(), { requeued: [job.id], abandoned: [] });
    assert.equal(after.get(job.id)?.status, 'queued');

    const retried = after.claimNext()!;
    assert.equal(retried.id, job.id);
    assert.equal(retried.attempts, 2);
    after.close();
  });

  test(`gives up after ${MAX_ATTEMPTS} interrupted attempts instead of looping forever`, () => {
    const store = new JobStore(':memory:');
    const job = store.enqueue('@smoke', 'alex');
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      store.claimNext();
      store.recoverInterrupted();
    }
    const final = store.get(job.id)!;
    assert.equal(final.status, 'error');
    assert.match(final.error!, /interrupted by a runner restart 2 time/);
  });

  test('graceful release returns a job to the queue without spending an attempt', () => {
    const store = new JobStore(':memory:');
    const job = store.enqueue('@smoke', 'alex');
    store.claimNext();
    store.release(job.id);
    const released = store.get(job.id)!;
    assert.equal(released.status, 'queued');
    assert.equal(released.attempts, 0);
  });

  test('finds finished jobs whose report was never sent', () => {
    const store = new JobStore(':memory:');
    const a = store.enqueue('@smoke', 'alex');
    const b = store.enqueue('@smoke', 'alex');
    store.claimNext();
    store.finish(a.id, { status: 'passed', counts: counts(1), failures: [] });
    store.markNotified(a.id);
    store.claimNext();
    store.finish(b.id, { status: 'passed', counts: counts(1), failures: [] });
    assert.deepEqual(store.unnotifiedFinished().map((j) => j.id), [b.id]);
  });
});
