import nodemailer, { type Transporter } from 'nodemailer';
import { renderReportEmail } from './email-template.ts';
import type { Notifier, RunReport } from './types.ts';

export interface EmailNotifierOptions {
  host: string;
  port: number;
  from: string;
  to: string;
  /** Only needed for a real SMTP server. Mailpit accepts anything. */
  user?: string;
  pass?: string;
}

export class EmailNotifier implements Notifier {
  readonly name = 'email';
  private readonly transport: Transporter;
  private readonly opts: EmailNotifierOptions;

  constructor(opts: EmailNotifierOptions) {
    this.opts = opts;
    this.transport = nodemailer.createTransport({
      host: opts.host,
      port: opts.port,
      secure: opts.port === 465,
      auth: opts.user ? { user: opts.user, pass: opts.pass } : undefined,
    });
  }

  async notify(report: RunReport): Promise<void> {
    const { subject, html, text } = renderReportEmail(report);
    await this.transport.sendMail({
      from: this.opts.from,
      to: this.opts.to,
      subject,
      text,
      html,
      // Lets tooling (and the e2e test) find the email for a run without parsing the subject.
      headers: { 'X-Sprout-Run-Id': String(report.job.id) },
    });
  }
}
