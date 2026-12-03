// Persistent job queue on SQLite (Node's built-in node:sqlite, no native addon to compile).
//
// Lifecycle:  queued -> running -> passed | failed | error
// A job only leaves "running" when the worker finishes it. If the process dies mid-run,
// recoverInterrupted() on the next start puts it back in the queue (or gives up after
// MAX_ATTEMPTS), which is the whole point of not keeping the queue in memory.
import { DatabaseSync } from 'node:sqlite';

export type JobStatus = 'queued' | 'running' | 'passed' | 'failed' | 'error';

export interface Counts {
  passed: number;
  failed: number;
  flaky: number;
  skipped: number;
}

export interface Job {
  id: number;
  tag: string;
  requestedBy: string;
  status: JobStatus;
  attempts: number;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  counts: Counts | null;
  failures: string[];
  error: string | null;
  notifiedAt: string | null;
  notifyError: string | null;
}

export const MAX_ATTEMPTS = 2;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS jobs (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    tag           TEXT    NOT NULL,
    requested_by  TEXT    NOT NULL,
    status        TEXT    NOT NULL DEFAULT 'queued'
                  CHECK (status IN ('queued', 'running', 'passed', 'failed', 'error')),
    attempts      INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    started_at    TEXT,
    finished_at   TEXT,
    passed        INTEGER,
    failed        INTEGER,
    flaky         INTEGER,
    skipped       INTEGER,
    failures      TEXT    NOT NULL DEFAULT '[]', -- JSON array of failing test titles
    error         TEXT,
    notified_at   TEXT,
    notify_error  TEXT
  );
  CREATE INDEX IF NOT EXISTS jobs_status_id ON jobs (status, id);
`;

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`;

type Row = Record<string, unknown>;

function toJob(row: Row | undefined): Job | undefined {
  if (!row) return undefined;
  return {
    id: Number(row.id),
    tag: String(row.tag),
    requestedBy: String(row.requested_by),
    status: row.status as JobStatus,
    attempts: Number(row.attempts),
    createdAt: String(row.created_at),
    startedAt: (row.started_at as string | null) ?? null,
    finishedAt: (row.finished_at as string | null) ?? null,
    counts:
      row.passed == null
        ? null
        : {
            passed: Number(row.passed),
            failed: Number(row.failed),
            flaky: Number(row.flaky),
            skipped: Number(row.skipped),
          },
    failures: JSON.parse(String(row.failures)),
    error: (row.error as string | null) ?? null,
    notifiedAt: (row.notified_at as string | null) ?? null,
    notifyError: (row.notify_error as string | null) ?? null,
  };
}

export class JobStore {
  readonly db: DatabaseSync;

  constructor(filename: string) {
    this.db = new DatabaseSync(filename);
    // WAL lets GET /runs/:id read while the worker writes. busy_timeout waits briefly on a lock instead of failing.
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
    this.db.exec(SCHEMA);
  }

  enqueue(tag: string, requestedBy: string): Job {
    const row = this.db
      .prepare('INSERT INTO jobs (tag, requested_by) VALUES (?, ?) RETURNING *')
      .get(tag, requestedBy) as Row;
    return toJob(row)!;
  }

  get(id: number): Job | undefined {
    return toJob(this.db.prepare('SELECT * FROM jobs WHERE id = ?').get(id) as Row | undefined);
  }

  /**
   * Atomically moves the oldest queued job to "running". A single UPDATE ... RETURNING
   * means two workers can never claim the same job, even though we only run one today.
   */
  claimNext(): Job | undefined {
    const row = this.db
      .prepare(
        `UPDATE jobs
            SET status = 'running', started_at = ${NOW}, attempts = attempts + 1
          WHERE id = (SELECT id FROM jobs WHERE status = 'queued' ORDER BY id LIMIT 1)
        RETURNING *`,
      )
      .get() as Row | undefined;
    return toJob(row);
  }

  finish(id: number, result: { status: 'passed' | 'failed'; counts: Counts; failures: string[] }): Job {
    const row = this.db
      .prepare(
        `UPDATE jobs
            SET status = ?, finished_at = ${NOW},
                passed = ?, failed = ?, flaky = ?, skipped = ?, failures = ?, error = NULL
          WHERE id = ? AND status = 'running'
        RETURNING *`,
      )
      .get(
        result.status,
        result.counts.passed,
        result.counts.failed,
        result.counts.flaky,
        result.counts.skipped,
        JSON.stringify(result.failures),
        id,
      ) as Row | undefined;
    if (!row) throw new Error(`job ${id} is not running`);
    return toJob(row)!;
  }

  fail(id: number, error: string): Job {
    const row = this.db
      .prepare(`UPDATE jobs SET status = 'error', finished_at = ${NOW}, error = ? WHERE id = ? RETURNING *`)
      .get(error, id) as Row | undefined;
    if (!row) throw new Error(`job ${id} not found`);
    return toJob(row)!;
  }

  /** Graceful shutdown: hand a running job back to the queue without spending one of its attempts. */
  release(id: number): void {
    this.db
      .prepare(`UPDATE jobs SET status = 'queued', started_at = NULL, attempts = attempts - 1 WHERE id = ? AND status = 'running'`)
      .run(id);
  }

  markNotified(id: number, notifyError: string | null = null): void {
    this.db
      .prepare(`UPDATE jobs SET notified_at = ${NOW}, notify_error = ? WHERE id = ?`)
      .run(notifyError, id);
  }

  /**
   * Called once at startup. Anything still "running" was interrupted by a crash or restart:
   * requeue it, unless it has already used up its attempts.
   */
  recoverInterrupted(maxAttempts = MAX_ATTEMPTS): { requeued: number[]; abandoned: number[] } {
    const requeued = (
      this.db
        .prepare(
          `UPDATE jobs SET status = 'queued', started_at = NULL
            WHERE status = 'running' AND attempts < ? RETURNING id`,
        )
        .all(maxAttempts) as Row[]
    ).map((r) => Number(r.id));
    const abandoned = (
      this.db
        .prepare(
          `UPDATE jobs SET status = 'error', finished_at = ${NOW},
                  error = 'interrupted by a runner restart ' || attempts || ' time(s); not retrying'
            WHERE status = 'running' RETURNING id`,
        )
        .all() as Row[]
    ).map((r) => Number(r.id));
    return { requeued, abandoned };
  }

  /** Finished jobs whose report email never went out (e.g. crashed between finishing and notifying). */
  unnotifiedFinished(): Job[] {
    return (
      this.db
        .prepare(`SELECT * FROM jobs WHERE status IN ('passed', 'failed', 'error') AND notified_at IS NULL ORDER BY id`)
        .all() as Row[]
    ).map((r) => toJob(r)!);
  }

  close(): void {
    this.db.close();
  }
}
