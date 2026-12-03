// Builds the report email: a subject, an HTML body, and a plain-text body with the same facts.
// Pure function with no SMTP, so it's easy to unit test.
import type { RunReport } from './types.ts';

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function duration(job: RunReport['job']): string | undefined {
  if (!job.startedAt || !job.finishedAt) return undefined;
  const s = Math.round((Date.parse(job.finishedAt) - Date.parse(job.startedAt)) / 1000);
  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
}

export function renderReportEmail({ job, reportUrl }: RunReport): RenderedEmail {
  const status = job.status.toUpperCase();
  const c = job.counts;
  const took = duration(job);

  const subject = c
    ? `[${status}] ${job.tag}: ${c.passed} passed, ${c.failed} failed (run #${job.id})`
    : `[${status}] ${job.tag} (run #${job.id})`;

  // ---------- plain text ----------
  const text = [
    `Sprout Shop test run #${job.id}: ${status}`,
    '',
    `Tag:          ${job.tag}`,
    `Requested by: ${job.requestedBy}`,
    took && `Duration:     ${took}`,
    '',
    c && `Passed: ${c.passed}   Failed: ${c.failed}   Flaky: ${c.flaky}   Skipped: ${c.skipped}`,
    job.error && `Error: ${job.error}`,
    job.failures.length > 0 && ['', 'Failing tests:', ...job.failures.map((f) => `  - ${f}`)].join('\n'),
    reportUrl && `\nFull report: ${reportUrl}`,
  ]
    .filter((line) => line !== undefined && line !== null && line !== false)
    .join('\n');

  // ---------- HTML ----------
  // Inline styles only: most email clients ignore <style> blocks.
  const color = job.status === 'passed' ? '#2e7d32' : job.status === 'failed' ? '#c62828' : '#ef6c00';
  const cell = 'padding:8px 14px;text-align:center;border:1px solid #ddd;';
  const countsTable = c
    ? `<table data-test="counts" style="border-collapse:collapse;margin:16px 0;">
        <tr>${['Passed', 'Failed', 'Flaky', 'Skipped'].map((h) => `<th style="${cell}background:#f5f5f5;">${h}</th>`).join('')}</tr>
        <tr>
          <td data-test="passed" style="${cell}">${c.passed}</td>
          <td data-test="failed" style="${cell}">${c.failed}</td>
          <td data-test="flaky" style="${cell}">${c.flaky}</td>
          <td data-test="skipped" style="${cell}">${c.skipped}</td>
        </tr>
      </table>`
    : '';
  const failureList =
    job.failures.length > 0
      ? `<h3 style="margin:16px 0 4px;">Failing tests</h3>
         <ul data-test="failures">${job.failures.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul>`
      : '';

  const html = `<!doctype html>
<html><body style="font-family:Arial,Helvetica,sans-serif;color:#222;max-width:640px;">
  <h2 style="margin:0 0 4px;">🪴 Sprout Shop test run #${job.id}</h2>
  <p style="margin:0 0 12px;"><span data-test="status" style="background:${color};color:#fff;padding:3px 10px;border-radius:4px;font-weight:bold;">${status}</span></p>
  <p style="margin:0;">Tag <code>${escapeHtml(job.tag)}</code>, requested by ${escapeHtml(job.requestedBy)}${took ? `, took ${took}` : ''}.</p>
  ${countsTable}
  ${job.error ? `<p data-test="error" style="color:#c62828;"><strong>Error:</strong> ${escapeHtml(job.error)}</p>` : ''}
  ${failureList}
  ${reportUrl ? `<p><a data-test="report-link" href="${escapeHtml(reportUrl)}">Open the full HTML report</a></p>` : ''}
</body></html>`;

  return { subject, html, text };
}
