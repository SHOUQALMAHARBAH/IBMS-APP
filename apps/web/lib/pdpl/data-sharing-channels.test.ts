import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { SECURE_CHANNELS } from './data-sharing-approval-api';

it('the secure channels a request may name are the api’s own', () => {
  const source = readFileSync(
    join(__dirname, '../../../api/src/modules/security/secure-channel.util.ts'),
    'utf8',
  );
  const at = source.indexOf('SECURE_DATA_SHARING_CHANNELS');
  const list = source.slice(at, source.indexOf('];', at));
  expect([...list.matchAll(/'([A-Z_]+)'/g)].map((m) => m[1])).toEqual([
    ...SECURE_CHANNELS,
  ]);
});
