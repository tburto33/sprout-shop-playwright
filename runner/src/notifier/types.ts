import type { Job } from '../db.ts';

export interface RunReport {
  job: Job;
  /** Link to the HTML report served by the runner. Absent when the run produced no report. */
  reportUrl?: string;
}

/**
 * Anything that can announce a finished run. The worker only knows this interface, so
 * moving from email to Slack (or adding both) means writing one class, not touching the worker.
 */
export interface Notifier {
  readonly name: string;
  notify(report: RunReport): Promise<void>;
}
