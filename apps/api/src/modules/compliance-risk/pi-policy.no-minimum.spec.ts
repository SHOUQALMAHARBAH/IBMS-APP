import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Prisma } from '@ibms/db';
import { CreatePiPolicyDto } from './dto/create-pi-policy.dto';
import { derivePiPolicyView, piPolicyAuditSnapshot } from './pi-policy.config';

/**
 * MODULE 5 PART 2 — THE OFFICE'S OWN PROFESSIONAL-INDEMNITY POLICY TAKES A DEDUCTIBLE, AND
 * NOTHING IMPOSES A MINIMUM ON EITHER OF ITS AMOUNTS.
 *
 * Module paper §٤.٤: «مبلغُ التغطيةِ ومبلغُ التحمّلِ المقتطَع وتاريخُ السريان … ولا يُخترَع حدٌّ
 * أدنى … قبلَ صدورِ قرارِ البنك». And its prohibition 1: «ولا حدٌّ أدنى يُخترَع لوثيقةِ المسؤوليةِ
 * المهنية».
 *
 * So the assertion that matters here is an ABSENCE, and it is made three ways because each alone
 * could pass for the wrong reason:
 *
 *   1. the smallest amounts the format can express are ACCEPTED (a floor of any size refuses one);
 *   2. a deductible LARGER than the cover is accepted (a «must not exceed the limit» rule is a
 *      bound nobody decided — it is the over-tightening the owner's standing rule names);
 *   3. the DTO's SOURCE carries no numeric-bound decorator at all, comments stripped, so a floor
 *      cannot arrive on a value these cases happen not to try.
 *
 * The DATABASE half — that the table carries no CHECK constraint — is asserted by the migration
 * itself (`20270120140000_module_5_pi_policy_deductible`) and again over HTTP in
 * `insurer-agreement.e2e-spec.ts`.
 */

const BASE = {
  insurerName: 'Jordan Insurance Co.',
  coverageLimit: '500000.000',
  expiresAt: '2027-12-31',
};

async function failingProperties(body: object): Promise<string[]> {
  const errors = await validate(plainToInstance(CreatePiPolicyDto, body));
  return errors.map((e) => e.property).sort();
}

describe('the PI policy deductible — recorded, and no minimum imposed', () => {
  it('accepts the smallest amount the format can express, for BOTH amounts', async () => {
    expect(
      await failingProperties({
        ...BASE,
        coverageLimit: '0.001',
        deductible: '0.001',
      }),
    ).toEqual([]);
  });

  it('accepts zero for both amounts', async () => {
    expect(
      await failingProperties({ ...BASE, coverageLimit: '0', deductible: '0' }),
    ).toEqual([]);
  });

  it('accepts a deductible LARGER than the cover — the two are compared with nothing', async () => {
    expect(
      await failingProperties({
        ...BASE,
        coverageLimit: '1000.000',
        deductible: '250000.000',
      }),
    ).toEqual([]);
  });

  it('accepts a policy with NO deductible at all — it is never required', async () => {
    expect(await failingProperties(BASE)).toEqual([]);
    expect(await failingProperties({ ...BASE, deductible: '' })).toEqual([]);
  });

  /* NON-VACUITY: the validator IS running. Without this, an import that silently validated
     nothing would satisfy every case above. */
  it('still refuses something that is not an amount, naming the field', async () => {
    expect(await failingProperties({ ...BASE, deductible: 'lots' })).toEqual([
      'deductible',
    ]);
    expect(await failingProperties({ ...BASE, deductible: '-5' })).toEqual([
      'deductible',
    ]);
    expect(await failingProperties({ ...BASE, deductible: '1.0005' })).toEqual(
      ['deductible'],
    );
  });

  it('carries no numeric-bound decorator anywhere in the DTO source (comments stripped)', () => {
    const source = readFileSync(
      join(__dirname, 'dto', 'create-pi-policy.dto.ts'),
      'utf8',
    )
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    // The scan is looking at the real file: both amounts are declared in what is left.
    expect(source).toContain('coverageLimit!: string');
    expect(source).toContain('deductible?: string');
    for (const bound of [
      '@Min(',
      '@Max(',
      '@IsPositive(',
      '@IsNegative(',
      '@MinLength(',
      'Validate(',
      'ValidateIf(',
    ]) {
      expect(source, `${bound} would be a bound on a PI amount`).not.toContain(
        bound,
      );
    }
  });

  it('serves and audits the deductible as a fils-precision string, and null when none', () => {
    const row = {
      id: 'pi-1',
      insurerName: 'Jordan Insurance Co.',
      coverageLimit: new Prisma.Decimal('500000'),
      deductible: new Prisma.Decimal('0.001'),
      expiresAt: new Date('2027-12-31T00:00:00.000Z'),
      claimsHistorySummary: null,
    };
    const now = new Date('2026-12-24T00:00:00.000Z');
    expect(derivePiPolicyView(row, now, 'pi-1').deductible).toBe('0.001');
    expect(piPolicyAuditSnapshot(row).deductible).toBe('0.001');
    expect(
      derivePiPolicyView({ ...row, deductible: null }, now, 'pi-1').deductible,
    ).toBeNull();
  });
});
