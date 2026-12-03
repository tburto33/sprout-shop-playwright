// Webhook signing: HMAC-SHA256 over "<timestamp>.<raw body>".
//
// Headers sent by the caller:
//   X-Sprout-Timestamp: unix seconds when the request was signed
//   X-Sprout-Signature: sha256=<hex digest>
//
// Signing the timestamp together with the body means an attacker can't take an old,
// validly signed request and resend it later with a fresh timestamp.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const SIGNATURE_HEADER = 'x-sprout-signature';
export const TIMESTAMP_HEADER = 'x-sprout-timestamp';
export const DEFAULT_TOLERANCE_SECONDS = 300;

export function sign(secret: string, timestamp: number | string, rawBody: string | Buffer): string {
  const digest = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest('hex');
  return `sha256=${digest}`;
}

/** Builds the headers a caller needs. Used by the trigger script and the tests. */
export function signedHeaders(secret: string, rawBody: string, nowSeconds = Math.floor(Date.now() / 1000)) {
  return {
    'content-type': 'application/json',
    [TIMESTAMP_HEADER]: String(nowSeconds),
    [SIGNATURE_HEADER]: sign(secret, nowSeconds, rawBody),
  };
}

export type VerifyResult = { ok: true } | { ok: false; reason: string };

export function verify(options: {
  secret: string;
  rawBody: Buffer;
  signature: string | undefined;
  timestamp: string | undefined;
  nowSeconds?: number;
  toleranceSeconds?: number;
}): VerifyResult {
  const { secret, rawBody, signature, timestamp } = options;
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = options.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS;

  if (!signature || !timestamp) return { ok: false, reason: 'missing signature or timestamp header' };
  if (!/^\d{1,12}$/.test(timestamp)) return { ok: false, reason: 'malformed timestamp' };
  // Reject both stale and future-dated requests; a small clock skew either way is fine.
  if (Math.abs(now - Number(timestamp)) > tolerance) return { ok: false, reason: 'timestamp outside tolerance' };

  const expected = Buffer.from(sign(secret, timestamp, rawBody));
  const received = Buffer.from(signature);
  // timingSafeEqual throws on different lengths, and comparing lengths up front reveals
  // nothing useful: every valid signature has the same length.
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return { ok: false, reason: 'signature mismatch' };
  }
  return { ok: true };
}
