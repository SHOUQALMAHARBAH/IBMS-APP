import { afterAll } from 'vitest';
import { takeTrailFindings } from './audit-watch';

/**
 * Owner decision 240/1, asked of every e2e file at its end. Registered first, so it runs last: after the
 * file's own `afterAll` has closed its app and removed its offices.
 */
afterAll(() => {
  const found = takeTrailFindings();
  if (found.length > 0) {
    throw new Error(
      `A text somebody typed stands in the audit trail (owner decision 240/1):\n${found.slice(0, 20).join('\n')}`,
    );
  }
});
