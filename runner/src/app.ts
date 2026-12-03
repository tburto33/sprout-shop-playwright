// HTTP API for the runner.
//   POST /runs               signed webhook, body { tag, requestedBy } -> 202 { id, status, statusUrl }
//   GET  /runs/:id           job status, counts and failures
//   GET  /runs/:id/report/   the run's Playwright HTML report
//   GET  /health             liveness for Docker
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import type { Job, JobStore } from './db.ts';
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verify } from './signature.ts';

export interface AppOptions {
  store: JobStore;
  secret: string;
  /** Where per-run output lives; reports are served from <runsDir>/<id>/report. */
  runsDir: string;
  /** Base URL used in links we hand out (statusUrl, reportUrl). */
  publicUrl: string;
  onEnqueued?: (job: Job) => void;
  /** Injectable clock (unix seconds) so tests can exercise the timestamp window. */
  now?: () => number;
}

// "@smoke", "@regression", "@checkout-flow". Keeps the value a plain tag: no regex tricks, no spaces.
const TAG_PATTERN = /^@[A-Za-z0-9_-]{1,50}$/;

export function publicJob(job: Job, publicUrl: string) {
  const done = job.status !== 'queued' && job.status !== 'running';
  return {
    ...job,
    statusUrl: `${publicUrl}/runs/${job.id}`,
    reportUrl: done && job.counts ? `${publicUrl}/runs/${job.id}/report/` : null,
  };
}

export function createApp(opts: AppOptions) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  // express.raw keeps the exact bytes the caller signed. Parsing JSON first and
  // re-serializing would change whitespace/key order and break the HMAC.
  app.post('/runs', express.raw({ type: '*/*', limit: '10kb' }), (req: Request, res: Response) => {
    const rawBody: Buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);

    const check = verify({
      secret: opts.secret,
      rawBody,
      signature: req.get(SIGNATURE_HEADER),
      timestamp: req.get(TIMESTAMP_HEADER),
      nowSeconds: opts.now?.(),
    });
    if (!check.ok) {
      // Same response for every failure reason; the specific reason only goes to the server log.
      console.warn(`rejected POST /runs: ${check.reason}`);
      res.status(401).json({ error: 'invalid signature' });
      return;
    }

    let body: unknown;
    try {
      body = JSON.parse(rawBody.toString('utf8'));
    } catch {
      res.status(400).json({ error: 'body must be JSON' });
      return;
    }
    const { tag, requestedBy } = (body ?? {}) as Record<string, unknown>;
    if (typeof tag !== 'string' || !TAG_PATTERN.test(tag)) {
      res.status(400).json({ error: 'tag must look like @smoke (letters, digits, - or _)' });
      return;
    }
    if (typeof requestedBy !== 'string' || !requestedBy.trim() || requestedBy.length > 100) {
      res.status(400).json({ error: 'requestedBy must be a non-empty string (max 100 chars)' });
      return;
    }

    const job = opts.store.enqueue(tag, requestedBy.trim());
    opts.onEnqueued?.(job);
    const view = publicJob(job, opts.publicUrl);
    res.status(202).location(view.statusUrl).json({ id: job.id, status: job.status, statusUrl: view.statusUrl });
  });

  app.get('/runs/:id', (req, res) => {
    const id = Number(req.params.id);
    const job = Number.isInteger(id) && id > 0 ? opts.store.get(id) : undefined;
    if (!job) {
      res.status(404).json({ error: 'run not found' });
      return;
    }
    res.json(publicJob(job, opts.publicUrl));
  });

  app.use('/runs/:id/report', (req, res, next) => {
    if (!/^\d+$/.test(req.params.id)) return next();
    express.static(path.join(opts.runsDir, req.params.id, 'report'))(req, res, next);
  });

  return app;
}
