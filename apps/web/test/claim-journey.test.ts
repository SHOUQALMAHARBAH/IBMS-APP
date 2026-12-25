import { describe, expect, it } from 'vitest';

import {
  CLAIM_JOURNEY_STAGES,
  claimJourney,
} from '../lib/claim/claim-journey';
import { LIGHT_CLAIM_STATES } from '../lib/claim/claim-api';
import { ENUM_LABEL } from '../lib/i18n/enum-labels';

/**
 * MODULE 10 — THE CLAIM'S PATH IN THE LIGHT FORM («قرارات ٩ تشرين الأول» رقم ٤٣).
 *
 * This file used to pin six stages and three assessment outcomes: notified · registered ·
 * documentation · assessment · settled · closed. The office no longer assesses or settles, so
 * those six tests asserted a path that no longer exists; they are REPLACED here, one for one in
 * purpose (every state placed, first stage, an in-between state, the last stage), and the
 * report names the replacement.
 */
describe('a claim shows where it has got to, in the light form', () => {
  it('🔴 the path and the one in-stage state together account for every LIGHT state', () => {
    // «طلبت الشركة أوراقاً» is the only light state that is not a stage of its own.
    const accounted = [...CLAIM_JOURNEY_STAGES, 'COMPANY_ASKED_FOR_PAPERS'].sort();
    expect(accounted).toEqual([...LIGHT_CLAIM_STATES].sort());
  });

  it('every light state has a label, and so does every word the status history still holds', () => {
    for (const state of LIGHT_CLAIM_STATES) {
      expect(ENUM_LABEL.ClaimStatus[state], state).toBeTruthy();
    }
    // The eight words before the change: read in the history, never offered as a stage.
    for (const old of ['NOTIFIED', 'REGISTERED', 'UNDER_ASSESSMENT', 'SETTLED'] as const) {
      expect(ENUM_LABEL.ClaimStatus[old], old).toBeTruthy();
      expect((CLAIM_JOURNEY_STAGES as readonly string[]).includes(old)).toBe(false);
    }
  });

  it('a reported claim is current at the first stage and nothing is behind it', () => {
    expect(claimJourney('REPORTED').map((s) => s.state)).toEqual([
      'current',
      'todo',
      'todo',
      'todo',
      'todo',
    ]);
  });

  it('🔴 «the company asked for papers» stays ON the sent stage and says so — it is not a step forward', () => {
    const steps = claimJourney('COMPANY_ASKED_FOR_PAPERS');
    expect(steps.map((s) => s.state)).toEqual(['done', 'current', 'todo', 'todo', 'todo']);
    expect(steps[1]).toEqual({
      stage: 'SENT_TO_COMPANY',
      state: 'current',
      within: 'COMPANY_ASKED_FOR_PAPERS',
    });
    // The other side of the boundary: a claim simply at the company carries no such note.
    expect(claimJourney('SENT_TO_COMPANY')[1]).toEqual({
      stage: 'SENT_TO_COMPANY',
      state: 'current',
    });
  });

  it('a decided claim whose customer has not been told is current at «decided», not past it', () => {
    expect(claimJourney('COMPANY_DECIDED').map((s) => s.state)).toEqual([
      'done',
      'done',
      'current',
      'todo',
      'todo',
    ]);
  });

  it('a closed claim has every earlier stage behind it', () => {
    expect(claimJourney('CLOSED').map((s) => s.state)).toEqual([
      'done',
      'done',
      'done',
      'done',
      'current',
    ]);
  });

  it('⛔ a status that is still one of the old words places NO stage as current — nothing is guessed', () => {
    expect(claimJourney('UNDER_ASSESSMENT').every((s) => s.state === 'todo')).toBe(true);
  });
});
