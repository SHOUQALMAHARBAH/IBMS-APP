import { describe, expect, it, vi } from 'vitest';
import { LicenseGateService } from './license-gate.service';
import type { BrokerLicenseRepository } from '../../repositories/broker-license.repository';
import type { RegulatoryActionRepository } from '../../repositories/regulatory-action.repository';
import { instrumentLegalValues } from './legal-figures.double';
import type { DomainRefusalBody } from '../../common/domain-refusal-codes';

/**
 * 🔴 OWNER DECISION 126 CRITERION 4, VIA MESSAGE 67-B §3 — THE PER-BRANCH SUSPENSION BLOCKS, AND
 * IT SAYS SO IN ARABIC.
 *
 * ## WHAT WAS ALREADY TRUE, AND WHAT WAS NOT
 *
 * `license-gate.service.spec.ts` already proves the three asymmetric answers — blocked refuses,
 * unblocked permits, UNKNOWN refuses. ⛔ This file does not restate them. What it adds is the half
 * §3 asks for and that no test covered:
 *
 *   1. the refusal carries a CODE, so it survives the wire;
 *   2. the code is the PER-BRANCH one and not the whole-licence one;
 *   3. the refusal names the branch, in Arabic, as a parameter;
 *   4. LIFTING the suspension restores issuance;
 *   5. an office with its own clean standing is unaffected.
 *
 * ## 🔴 WHY (1) IS A REPAIR AND NOT A NEW FEATURE
 *
 * The gate has refused since art. 21/b/5's table landed, with a reasoned English sentence. Its own
 * comment said English was acceptable because *«every screen that attempts an issuance renders
 * `err.message` RAW from the api»* — TRUE when written. **Message 62 made it false and nothing
 * failed**: that batch took the api's prose off every screen, so `rfqs/new/page.tsx` reads
 * `refusalSentence(err, t) ?? t('rfqNewCreateError')` and an uncoded refusal becomes «تعذّر إنشاء
 * الطلب». So a broker stopped by the CBJ has been reading six generic words since.
 *
 * ⚠️ These assertions read the thrown BODY rather than the message text, deliberately: the message
 * is English by design and `check:error-sentences` exists to keep screens from reading it. The
 * code is the thing that crosses the boundary, so the code is what is pinned.
 */

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const MOTOR = 'line-motor';
const MEDICAL = 'line-medical';
const MOTOR_AR = 'تأمين المركبات';
/* ⛔ THE SECOND LINE'S ARABIC NAME IS GONE, AND THE FIRST VERSION HAD ONE. The unblocked line is
   PERMITTED, so no sentence ever names it and nothing read the constant —
   `@typescript-eslint/no-unused-vars` said so in CI step 7. Deleting it rather than hunting for a
   use is closure B item 31's own lesson, paid one workspace over in the same batch: a value
   nothing reads is dead code, and translating or keeping it would only have hidden that. */

type ScopeLine = {
  insuranceLineId: string | null;
  officeInsuranceLineId: string | null;
  insuranceLine?: { nameAr: string; nameEn: string } | null;
  officeInsuranceLine?: { nameAr: string; nameEn: string } | null;
};

type Act = {
  kind: 'SUSPENSION' | 'CANCELLATION' | 'REINSTATEMENT';
  basis: string;
  effectiveFrom: Date;
  suspendedUntil: Date | null;
  decisionRef: string;
  recordedAt: Date;
  id: string;
  scopeLines: ScopeLine[];
};

/** A term that is comfortably inside its printed dates, so nothing but the acts can refuse. */
function licences() {
  return {
    findTerms: vi.fn(() =>
      Promise.resolve([
        {
          issuedAt: d('2024-01-15'),
          expiresAt: d('2030-12-31'),
          renewalRequestedAt: null,
          licenseNumber: 'CBJ-SPEC-TERM',
        },
      ]),
    ),
  } as unknown as BrokerLicenseRepository;
}

function gateWith(acts: Act[]) {
  const repo = {
    findAll: vi.fn(() => Promise.resolve(acts)),
  } as unknown as RegulatoryActionRepository;
  return new LicenseGateService(licences(), repo, instrumentLegalValues());
}

/**
 * The motor line suspended, WITH its Arabic name on the scope line.
 *
 * ⚠️ The name matters to this file and to nothing else: `branchNames` is built from the acts
 * already in hand, and `license-gate.service.ts` records that its other doubles are RIGHT not to
 * carry a name because the gate does not need one. Here the sentence does.
 */
const motorSuspended = (): Act[] => [
  {
    kind: 'SUSPENSION',
    basis: 'SANCTION',
    effectiveFrom: d('2026-03-01'),
    suspendedUntil: null,
    decisionRef: 'CBJ-2026-91',
    recordedAt: d('2026-03-01'),
    id: 'act-1',
    scopeLines: [
      {
        insuranceLineId: MOTOR,
        officeInsuranceLineId: null,
        insuranceLine: { nameAr: MOTOR_AR, nameEn: 'Motor' },
      },
    ],
  },
];

const ref = (line: string): ScopeLine => ({
  insuranceLineId: line,
  officeInsuranceLineId: null,
});

/** The thrown refusal's BODY, which is what crosses the wire. */
async function refusalBody(run: Promise<unknown>): Promise<DomainRefusalBody> {
  try {
    await run;
  } catch (err: unknown) {
    const response = (err as { response?: unknown }).response;
    // NON-VACUITY: if the throw ever stops carrying a coded body, every `expect` below would be
    // reading `undefined` and `toBe(undefined)` would pass. This refuses that first.
    /* ⚠️ `typeof` RATHER THAN `expect.any(String)`. That matcher returns `any`, which this
       workspace lints as an error (`no-unsafe-assignment`) — the same rule message 66 §79 ran
       into with `expect.any(Number)`, where naming the real value found a product defect. Here
       the real property is that the body carries a NON-EMPTY string code, which is also a
       stronger statement than the matcher made. */
    const code = (response as { code?: unknown } | undefined)?.code;
    expect(
      typeof code,
      'the gate must throw a coded refusal body, not a bare string',
    ).toBe('string');
    expect(code as string).not.toBe('');
    return response as DomainRefusalBody;
  }
  throw new Error('expected the gate to refuse, and it permitted the act');
}

describe('owner decision 126 criterion 4 — one insurance branch stopped', () => {
  it('refuses issuance in the suspended branch with the PER-BRANCH code', async () => {
    const body = await refusalBody(
      gateWith(motorSuspended()).assertMayPractise(
        'PLACE_POLICY',
        ref(MOTOR),
        d('2026-07-01'),
      ),
    );
    expect(body.code).toBe('LICENCE_BLOCKED_IN_THIS_INSURANCE_BRANCH');
    // ⛔ AND NOT THE WHOLE-LICENCE CODE. The office may still practise — `mayPractise` is true —
    // so a refusal claiming the licence is not in force would be a false statement about the
    // office on the screen a broker reads to find out what they may do.
    expect(body.code).not.toBe('LICENCE_NOT_IN_FORCE');
    expect(body.code).not.toBe('LICENCE_SUSPENDED_OR_CANCELLED_BY_CBJ');
  });

  it('names the branch in ARABIC, so the reader knows which one', async () => {
    const body = await refusalBody(
      gateWith(motorSuspended()).assertMayPractise(
        'PLACE_POLICY',
        ref(MOTOR),
        d('2026-07-01'),
      ),
    );
    expect(body.params).toEqual({ branch: MOTOR_AR });
    // ⛔ NEVER THE KEY OR THE ID. A token in a slot renders as a token on the screen —
    // `domainRefusalParams` passes params through untouched by design.
    expect(JSON.stringify(body.params)).not.toContain(MOTOR);
  });

  it('every OTHER insurance branch keeps working', async () => {
    // The compound property, and the one that makes a partial suspension partial. Either half
    // alone passes against a defect: a gate that refused everything satisfies the test above.
    await expect(
      gateWith(motorSuspended()).assertMayPractise(
        'PLACE_POLICY',
        ref(MEDICAL),
        d('2026-07-01'),
      ),
    ).resolves.toMatchObject({ currentLicenseNumber: 'CBJ-SPEC-TERM' });
  });

  it('LIFTING the suspension restores issuance in that same branch', async () => {
    /*
     * A REINSTATEMENT scoped to the same line, after the suspension. ⚠️ The fold is append-only and
     * ordered, so «lifted» is a later act rather than a deleted one — which is why this is worth a
     * test: a gate that read only «is there a suspension anywhere in the history» would refuse
     * forever, and the office would be locked out of a branch the CBJ had already given back.
     */
    const lifted: Act[] = [
      ...motorSuspended(),
      {
        kind: 'REINSTATEMENT',
        basis: 'SANCTION',
        effectiveFrom: d('2026-06-01'),
        suspendedUntil: null,
        decisionRef: 'CBJ-2026-140',
        recordedAt: d('2026-06-01'),
        id: 'act-2',
        scopeLines: [
          {
            insuranceLineId: MOTOR,
            officeInsuranceLineId: null,
            insuranceLine: { nameAr: MOTOR_AR, nameEn: 'Motor' },
          },
        ],
      },
    ];
    await expect(
      gateWith(lifted).assertMayPractise(
        'PLACE_POLICY',
        ref(MOTOR),
        d('2026-07-01'),
      ),
    ).resolves.toMatchObject({ currentLicenseNumber: 'CBJ-SPEC-TERM' });

    // NON-VACUOUS: the same instant BEFORE the reinstatement takes effect is still refused, so
    // this is the act being honoured rather than the suspension never having applied.
    const body = await refusalBody(
      gateWith(lifted).assertMayPractise(
        'PLACE_POLICY',
        ref(MOTOR),
        d('2026-04-01'),
      ),
    );
    expect(body.code).toBe('LICENCE_BLOCKED_IN_THIS_INSURANCE_BRANCH');
  });

  it('another office, reading its own standing, is unaffected', async () => {
    /*
     * ⚠️ WHAT THIS DOES AND DOES NOT PROVE, stated rather than implied. The standing is derived
     * from the acts the repository returns, and that repository is tenant-scoped by
     * `tenantScopeExtension` — so «another office» at THIS layer is an office whose own read
     * returns no act. That is what is asserted: the suspension is a property of the standing and
     * not of the gate, so it cannot leak into an office that has none.
     *
     * ⛔ The CROSS-OFFICE isolation on real rows under RLS is an e2e property and belongs to CI
     * step 29, not to a unit spec with fake repositories.
     */
    await expect(
      gateWith([]).assertMayPractise(
        'PLACE_POLICY',
        ref(MOTOR),
        d('2026-07-01'),
      ),
    ).resolves.toMatchObject({ currentLicenseNumber: 'CBJ-SPEC-TERM' });
  });

  it('a request that cannot name its branch is refused with its OWN code', async () => {
    const body = await refusalBody(
      gateWith(motorSuspended()).assertMayPractise(
        'PLACE_POLICY',
        null,
        d('2026-07-01'),
      ),
    );
    // ⛔ A SEPARATE CODE, because the two sentences say opposite things about the office: this one
    // is a gap in the REQUEST and the office may well be free to act. Sharing a code would tell a
    // broker their licence is limited in a branch nobody has established their act belongs to.
    expect(body.code).toBe('LICENCE_INSURANCE_BRANCH_UNRESOLVED');
    expect(body.params).toBeUndefined();
  });
});
