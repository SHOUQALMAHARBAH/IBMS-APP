import { describe, expect, it } from 'vitest';
import { translate } from '../i18n/translations';
import { claimName, claimNumberOrReference, claimStateKey } from './claim-name';

const t = (key: Parameters<typeof translate>[1]) => translate('AR', key);

describe('what a claim is called — one function, every screen (decision 229, picture 2)', () => {
  it('its own number first, then the company’s reference, then «no number yet»', () => {
    expect(
      claimName({ claimNumber: 'CLM-7', insurerClaimReference: 'INS-REF-400' }, t),
    ).toBe('CLM-7');
    // The state the picture caught: no number of its own, a company reference on record.
    expect(
      claimName({ claimNumber: null, insurerClaimReference: 'INS-REF-400' }, t),
    ).toBe('INS-REF-400');
    expect(claimName({ claimNumber: null, insurerClaimReference: null }, t)).toBe(
      t('claimsQueueNoNumberYet'),
    );
  });

  it('a blank is not a number: spaces fall through to the next name', () => {
    expect(
      claimNumberOrReference({ claimNumber: '  ', insurerClaimReference: ' R-1 ' }),
    ).toBe('R-1');
    expect(
      claimNumberOrReference({ claimNumber: '', insurerClaimReference: '   ' }),
    ).toBeNull();
    // A payload from an older api carries neither field.
    expect(claimNumberOrReference({})).toBeNull();
  });
});

describe('the word for a claim’s state (decision 229, answers 2 and 5)', () => {
  it('answer 5 — closed because the customer could not be reached is NOT plain «closed»', () => {
    expect(
      claimStateKey({
        status: 'CLOSED',
        follow: { closedWithoutTellingCustomer: true },
      }),
    ).toBe('m10StateClosedUntold');
    // The other side: an ordinary close, and a payload with no `follow` at all.
    const plain = claimStateKey({
      status: 'CLOSED',
      follow: { closedWithoutTellingCustomer: false },
    });
    expect(plain).not.toBe('m10StateClosedUntold');
    expect(claimStateKey({ status: 'CLOSED' })).toBe(plain);
    // The flag means nothing on a claim that is not closed.
    expect(
      claimStateKey({
        status: 'COMPANY_DECIDED',
        follow: { closedWithoutTellingCustomer: true, decisionInForce: {} },
      }),
    ).not.toBe('m10StateClosedUntold');
  });

  it('answer 2 — settled before module 10 with no decision since keeps its old word; a decision since makes it ordinary', () => {
    const decided = claimStateKey({ status: 'COMPANY_DECIDED' });
    const oldWord = claimStateKey({
      status: 'COMPANY_DECIDED',
      follow: { statusBeforeModule10: 'SETTLED', decisionInForce: null },
    });
    expect(oldWord).not.toBe(decided);
    expect(t(oldWord)).not.toBe(t(decided));
    expect(
      claimStateKey({
        status: 'COMPANY_DECIDED',
        follow: { statusBeforeModule10: 'SETTLED', decisionInForce: { id: 'd' } },
      }),
    ).toBe(decided);
    // Only SETTLED: an old APPROVED claim is still waiting for its customer to be told.
    expect(
      claimStateKey({
        status: 'COMPANY_DECIDED',
        follow: { statusBeforeModule10: 'APPROVED', decisionInForce: null },
      }),
    ).toBe(decided);
  });
});
