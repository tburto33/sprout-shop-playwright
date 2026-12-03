import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { sign, verify } from '../src/signature.ts';

const secret = 'test-secret';
const body = Buffer.from('{"tag":"@smoke","requestedBy":"alex"}');
const now = 1_800_000_000;

describe('webhook signature', () => {
  test('accepts a correctly signed, fresh request', () => {
    const result = verify({ secret, rawBody: body, timestamp: String(now), signature: sign(secret, now, body), nowSeconds: now });
    assert.deepEqual(result, { ok: true });
  });

  test('rejects a signature made with a different secret', () => {
    const result = verify({ secret, rawBody: body, timestamp: String(now), signature: sign('wrong', now, body), nowSeconds: now });
    assert.deepEqual(result, { ok: false, reason: 'signature mismatch' });
  });

  test('rejects a body changed after signing', () => {
    const tampered = Buffer.from('{"tag":"@regression","requestedBy":"alex"}');
    const result = verify({ secret, rawBody: tampered, timestamp: String(now), signature: sign(secret, now, body), nowSeconds: now });
    assert.equal(result.ok, false);
  });

  test('rejects a replay with a new timestamp but the old signature', () => {
    const later = now + 60;
    const result = verify({ secret, rawBody: body, timestamp: String(later), signature: sign(secret, now, body), nowSeconds: later });
    assert.deepEqual(result, { ok: false, reason: 'signature mismatch' });
  });

  test('rejects a request older than the tolerance', () => {
    const old = now - 301;
    const result = verify({ secret, rawBody: body, timestamp: String(old), signature: sign(secret, old, body), nowSeconds: now });
    assert.deepEqual(result, { ok: false, reason: 'timestamp outside tolerance' });
  });

  test('rejects a request dated too far in the future', () => {
    const future = now + 301;
    const result = verify({ secret, rawBody: body, timestamp: String(future), signature: sign(secret, future, body), nowSeconds: now });
    assert.deepEqual(result, { ok: false, reason: 'timestamp outside tolerance' });
  });

  test('accepts small clock skew inside the tolerance', () => {
    const skewed = now - 299;
    const result = verify({ secret, rawBody: body, timestamp: String(skewed), signature: sign(secret, skewed, body), nowSeconds: now });
    assert.equal(result.ok, true);
  });

  test('rejects missing headers, malformed timestamps and wrong-length signatures without throwing', () => {
    const sig = sign(secret, now, body);
    assert.equal(verify({ secret, rawBody: body, timestamp: undefined, signature: sig, nowSeconds: now }).ok, false);
    assert.equal(verify({ secret, rawBody: body, timestamp: String(now), signature: undefined, nowSeconds: now }).ok, false);
    assert.equal(verify({ secret, rawBody: body, timestamp: '12abc', signature: sig, nowSeconds: now }).ok, false);
    assert.equal(verify({ secret, rawBody: body, timestamp: String(now), signature: 'sha256=short', nowSeconds: now }).ok, false);
  });
});
