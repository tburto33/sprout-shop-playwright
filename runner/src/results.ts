// Turns Playwright's JSON reporter output into the counts and failure list we store and email.
// Only the fields we read are typed; see https://playwright.dev/docs/test-reporters#json-reporter
import type { Counts } from './db.ts';

interface JsonTest {
  projectName: string;
  status: 'expected' | 'unexpected' | 'flaky' | 'skipped';
}
interface JsonSpec {
  title: string;
  tests: JsonTest[];
}
interface JsonSuite {
  title: string;
  specs?: JsonSpec[];
  suites?: JsonSuite[];
}
export interface JsonReport {
  suites: JsonSuite[];
  errors?: { message?: string }[];
  stats: { expected: number; unexpected: number; flaky: number; skipped: number; duration: number };
}

export interface RunSummary {
  counts: Counts;
  failures: string[];
  durationMs: number;
}

export function summarize(report: JsonReport): RunSummary {
  const failures: string[] = [];

  const walk = (suite: JsonSuite, path: string[]) => {
    const here = suite.title ? [...path, suite.title] : path;
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        if (test.status === 'unexpected') failures.push(`${[...here, spec.title].join(' › ')} [${test.projectName}]`);
      }
    }
    for (const child of suite.suites ?? []) walk(child, here);
  };
  for (const suite of report.suites) walk(suite, []);

  // "expected" covers normal passes and test.fail() tests that failed as documented.
  return {
    counts: {
      passed: report.stats.expected,
      failed: report.stats.unexpected,
      flaky: report.stats.flaky,
      skipped: report.stats.skipped,
    },
    failures,
    durationMs: Math.round(report.stats.duration),
  };
}
