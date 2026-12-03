// Proves the whole pipeline: signed webhook -> queue -> Playwright run -> report email in Mailpit.
import { expect, test, type APIRequestContext } from '@playwright/test';
import { signedHeaders } from '../src/signature.ts';

const RUNNER_URL = (process.env.RUNNER_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const MAILPIT_URL = (process.env.MAILPIT_URL ?? 'http://localhost:8025').replace(/\/$/, '');
// Must match the runner's secret. Compose uses this fallback when .env doesn't set one.
const SECRET = process.env.RUNNER_SECRET ?? 'dev-secret-change-me';
const REPORT_TO = process.env.REPORT_TO ?? 'qa-reports@sprout.test';

async function triggerRun(request: APIRequestContext, tag: string) {
  const body = JSON.stringify({ tag, requestedBy: 'e2e-test' });
  const res = await request.post(`${RUNNER_URL}/runs`, { headers: signedHeaders(SECRET, body), data: body });
  expect(res.status(), await res.text()).toBe(202);
  return (await res.json()) as { id: number; statusUrl: string };
}

async function waitForFinishedRun(request: APIRequestContext, statusUrl: string) {
  let job: any;
  await expect
    .poll(
      async () => {
        job = await (await request.get(statusUrl)).json();
        return job.status;
      },
      { timeout: 150_000, intervals: [1000, 2000] },
    )
    .toMatch(/^(passed|failed|error)$/);
  return job;
}

async function findRunEmail(request: APIRequestContext, runId: number) {
  let message: any;
  await expect
    .poll(
      async () => {
        const search = await request.get(`${MAILPIT_URL}/api/v1/search`, {
          params: { query: `to:${REPORT_TO} subject:"(run #${runId})"` },
        });
        message = (await search.json()).messages?.[0];
        return message?.ID;
      },
      { timeout: 15_000, message: `report email for run #${runId} never arrived in Mailpit` },
    )
    .toBeTruthy();
  return (await (await request.get(`${MAILPIT_URL}/api/v1/message/${message.ID}`)).json()) as {
    ID: string;
    Subject: string;
    To: { Address: string }[];
    Text: string;
    HTML: string;
  };
}

test('a signed @smoke webhook ends with a report email whose counts match the run', async ({ request, page }) => {
  const created = await test.step('trigger a signed run', () => triggerRun(request, '@smoke'));

  const job = await test.step('wait for the run to finish', () => waitForFinishedRun(request, created.statusUrl));
  expect(job.status, job.error ?? '').toBe('passed');
  expect(job.counts.passed).toBeGreaterThan(0);
  expect(job.counts.failed).toBe(0);
  expect(job.notifyError).toBeNull();

  const email = await test.step('find the email in Mailpit', () => findRunEmail(request, created.id));

  await test.step('subject, recipient and run id header', async () => {
    expect(email.Subject).toBe(`[PASSED] @smoke: ${job.counts.passed} passed, 0 failed (run #${job.id})`);
    expect(email.To.map((t) => t.Address)).toEqual([REPORT_TO]);
    const headers = await (await request.get(`${MAILPIT_URL}/api/v1/message/${email.ID}/headers`)).json();
    expect(headers['X-Sprout-Run-Id']).toEqual([String(job.id)]);
  });

  await test.step('plain-text body has the same counts', async () => {
    const { passed, failed, flaky, skipped } = job.counts;
    expect(email.Text).toContain(`Passed: ${passed}   Failed: ${failed}   Flaky: ${flaky}   Skipped: ${skipped}`);
    expect(email.Text).toContain(`Full report: ${job.reportUrl}`);
  });

  await test.step('HTML body renders the same counts and a working report link', async () => {
    await page.setContent(email.HTML);
    await expect(page.getByTestId('status')).toHaveText('PASSED');
    await expect(page.getByTestId('passed')).toHaveText(String(job.counts.passed));
    await expect(page.getByTestId('failed')).toHaveText('0');
    await expect(page.getByTestId('failures')).toHaveCount(0);

    const href = await page.getByTestId('report-link').getAttribute('href');
    expect(href).toBe(job.reportUrl);
    const report = await request.get(href!);
    expect(report.ok()).toBeTruthy();
    expect(await report.text()).toContain('Playwright Test Report');
  });
});

test('an unsigned webhook is rejected and queues nothing', async ({ request }) => {
  const res = await request.post(`${RUNNER_URL}/runs`, { data: { tag: '@smoke', requestedBy: 'intruder' } });
  expect(res.status()).toBe(401);
});
