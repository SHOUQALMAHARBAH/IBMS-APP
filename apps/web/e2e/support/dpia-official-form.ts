import { createRequire } from 'node:module';
import path from 'node:path';
import type { DpiaOfficialForm } from '../../lib/pdpl/dpia-assessment-api';

/*
 * The directorate's form as the api holds it, so a fixture answers with the same words.
 *
 * ⚠️ Loaded by its path and not by an import: the web image is built without the api beside it, and
 * its build type-checks this folder too.
 */
const HELD_AT = path.resolve(
  __dirname,
  '../../../api/src/modules/pdpl/dpia-official-form.config.ts',
);

export const { DPIA_OFFICIAL_FORM } = createRequire(__filename)(HELD_AT) as {
  DPIA_OFFICIAL_FORM: Omit<DpiaOfficialForm, 'signatureRows'>;
};
