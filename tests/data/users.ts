// Credentials come from the environment (.env locally, secrets in CI) with the
// site's public demo values as a fallback, so `npm test` works out of the box.
export const PASSWORD = process.env.TEST_PASSWORD ?? 'leafy_pass';

export const USERS = {
  standard: process.env.TEST_USERNAME ?? 'standard_user',
  lockedOut: 'locked_out_user',
  problem: 'problem_user',
  performanceGlitch: 'performance_glitch_user',
  error: 'error_user',
  visual: 'visual_user',
} as const;
