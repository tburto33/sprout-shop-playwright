// Covers turning Playwright JSON into counts, and turning a job into the report email.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Job } from '../src/db.ts';
import { renderReportEmail } from '../src/notifier/email-template.ts';
import { summarize, type JsonReport } from '../src/results.ts';
import { counts } from './helpers.ts';

describe('summarize', () => {
  const report: JsonReport = {
    stats: { expected: 5, unexpected: 2, flaky: 1, skipped: 1, duration: 1234.5 },
    suites: [
      {
        title: 'login.spec.ts',
        specs: [],
        suites: [
          {
            title: 'Login',
            specs: [
              { title: 'standard user can log in', tests: [{ projectName: 'chromium', status: 'expected' }] },
              {
                title: 'rejects a wrong password',
                tests: [
                  { projectName: 'chromium', status: 'unexpected' },
                  { projectName: 'firefox', status: 'flaky' },
                ],
              },
            ],
          },
        ],
      },
      { title: 'cart.spec.ts', specs: [{ title: 'badge count', tests: [{ projectName: 'webkit', status: 'unexpected' }] }] },
    ],
  };

  test('maps Playwright stats to counts', () => {
    assert.deepEqual(summarize(report).counts, counts(5, 2, 1, 1));
    assert.equal(summarize(report).durationMs, 1235);
  });

  test('lists each failing test with its full title path and browser', () => {
    assert.deepEqual(summarize(report).failures, [
      'login.spec.ts › Login › rejects a wrong password [chromium]',
      'cart.spec.ts › badge count [webkit]',
    ]);
  });
});

describe('report email', () => {
  const base: Job = {
    id: 7,
    tag: '@smoke',
    requestedBy: 'alex',
    status: 'failed',
    attempts: 1,
    createdAt: '2026-12-10T10:00:00.000Z',
    startedAt: '2026-12-10T10:00:00.000Z',
    finishedAt: '2026-12-10T10:01:05.000Z',
    counts: counts(10, 2, 1, 0),
    failures: ['cart.spec.ts › <script>alert(1)</script> [chromium]'],
    error: null,
    notifiedAt: null,
    notifyError: null,
  };

  test('subject carries status, tag, counts and run id', () => {
    assert.equal(renderReportEmail({ job: base }).subject, '[FAILED] @smoke: 10 passed, 2 failed (run #7)');
  });

  test('plain text has the counts, duration, failures and link', () => {
    const { text } = renderReportEmail({ job: base, reportUrl: 'http://localhost:4000/runs/7/report/' });
    assert.match(text, /Passed: 10 {3}Failed: 2 {3}Flaky: 1 {3}Skipped: 0/);
    assert.match(text, /Duration: {5}1m 5s/);
    assert.match(text, /- cart\.spec\.ts › <script>/);
    assert.match(text, /Full report: http:\/\/localhost:4000\/runs\/7\/report\//);
  });

  test('HTML escapes test titles and includes the report link', () => {
    const { html } = renderReportEmail({ job: base, reportUrl: 'http://localhost:4000/runs/7/report/' });
    assert.ok(!html.includes('<script>'));
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.match(html, /<td data-test="failed"[^>]*>2<\/td>/);
    assert.match(html, /href="http:\/\/localhost:4000\/runs\/7\/report\/"/);
  });

  test('an errored run shows the error instead of counts', () => {
    const job: Job = { ...base, status: 'error', counts: null, failures: [], error: 'no tests matched @nope' };
    const { subject, text, html } = renderReportEmail({ job });
    assert.equal(subject, '[ERROR] @smoke (run #7)');
    assert.match(text, /Error: no tests matched @nope/);
    assert.ok(!html.includes('data-test="counts"'));
  });
});
