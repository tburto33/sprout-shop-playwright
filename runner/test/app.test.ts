import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, test } from 'node:test';
import { createApp } from '../src/app.ts';
import { JobStore } from '../src/db.ts';
import { sign, signedHeaders } from '../src/signature.ts';
import { tempDir } from './helpers.ts';

const secret = 'app-test-secret';
let baseUrl: string;
let store: JobStore;
let close: () => void;
const enqueued: number[] = [];

before(async () => {
  store = new JobStore(':memory:');
  const app = createApp({
    store,
    secret,
    runsDir: tempDir(),
    publicUrl: 'http://runner.test',
    onEnqueued: (job) => enqueued.push(job.id),
  });
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});
after(() => close());

const post = (body: string, headers: Record<string, string>) =>
  fetch(`${baseUrl}/runs`, { method: 'POST', headers, body });

describe('POST /runs', () => {
  test('queues a correctly signed run and wakes the worker', async () => {
    const body = JSON.stringify({ tag: '@smoke', requestedBy: 'alex' });
    const res = await post(body, signedHeaders(secret, body));
    assert.equal(res.status, 202);
    const json = await res.json();
    assert.equal(json.status, 'queued');
    assert.equal(json.statusUrl, `http://runner.test/runs/${json.id}`);
    assert.equal(res.headers.get('location'), json.statusUrl);
    assert.ok(enqueued.includes(json.id));
  });

  test('rejects a bad signature with 401 and queues nothing', async () => {
    const before = enqueued.length;
    const body = JSON.stringify({ tag: '@smoke', requestedBy: 'alex' });
    const res = await post(body, signedHeaders('not-the-secret', body));
    assert.equal(res.status, 401);
    assert.deepEqual(await res.json(), { error: 'invalid signature' });
    assert.equal(enqueued.length, before);
  });

  test('rejects a stale timestamp', async () => {
    const body = JSON.stringify({ tag: '@smoke', requestedBy: 'alex' });
    const res = await post(body, signedHeaders(secret, body, Math.floor(Date.now() / 1000) - 600));
    assert.equal(res.status, 401);
  });

  test('rejects a request with no signature headers', async () => {
    const res = await post(JSON.stringify({ tag: '@smoke', requestedBy: 'alex' }), { 'content-type': 'application/json' });
    assert.equal(res.status, 401);
  });

  test('verifies the exact bytes sent, so whitespace changes break the signature', async () => {
    const signedBody = '{"tag":"@smoke","requestedBy":"alex"}';
    const sentBody = '{ "tag": "@smoke", "requestedBy": "alex" }';
    const ts = Math.floor(Date.now() / 1000);
    const res = await post(sentBody, {
      'content-type': 'application/json',
      'x-sprout-timestamp': String(ts),
      'x-sprout-signature': sign(secret, ts, signedBody),
    });
    assert.equal(res.status, 401);
  });

  for (const [name, payload] of [
    ['a tag without @', { tag: 'smoke', requestedBy: 'alex' }],
    ['a tag with regex characters', { tag: '@smoke|.*', requestedBy: 'alex' }],
    ['a tag that looks like a CLI flag', { tag: '--headed', requestedBy: 'alex' }],
    ['a missing requestedBy', { tag: '@smoke' }],
    ['a blank requestedBy', { tag: '@smoke', requestedBy: '   ' }],
  ] as const) {
    test(`rejects ${name} with 400`, async () => {
      const body = JSON.stringify(payload);
      const res = await post(body, signedHeaders(secret, body));
      assert.equal(res.status, 400);
    });
  }

  test('rejects a signed body that is not JSON', async () => {
    const res = await post('not json', signedHeaders(secret, 'not json'));
    assert.equal(res.status, 400);
  });
});

describe('GET /runs/:id', () => {
  test('returns the job status', async () => {
    const job = store.enqueue('@regression', 'sam');
    const res = await fetch(`${baseUrl}/runs/${job.id}`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.id, job.id);
    assert.equal(json.tag, '@regression');
    assert.equal(json.status, 'queued');
    assert.equal(json.reportUrl, null);
  });

  test('returns 404 for unknown or invalid ids', async () => {
    assert.equal((await fetch(`${baseUrl}/runs/99999`)).status, 404);
    assert.equal((await fetch(`${baseUrl}/runs/abc`)).status, 404);
  });
});

test('GET /health', async () => {
  assert.deepEqual(await (await fetch(`${baseUrl}/health`)).json(), { ok: true });
});
