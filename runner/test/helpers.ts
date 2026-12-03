import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after } from 'node:test';

/** A throwaway directory, deleted when the test file finishes. */
export function tempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'sprout-runner-'));
  after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

export const counts = (passed: number, failed = 0, flaky = 0, skipped = 0) => ({ passed, failed, flaky, skipped });
