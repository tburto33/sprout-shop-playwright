import { renderReportEmail } from './email-template.ts';
import type { Notifier, RunReport } from './types.ts';

/** Prints the report to stdout. Handy for running the runner without Mailpit (NOTIFIER=console). */
export class ConsoleNotifier implements Notifier {
  readonly name = 'console';

  async notify(report: RunReport): Promise<void> {
    const { subject, text } = renderReportEmail(report);
    console.log(`\n=== ${subject} ===\n${text}\n`);
  }
}
