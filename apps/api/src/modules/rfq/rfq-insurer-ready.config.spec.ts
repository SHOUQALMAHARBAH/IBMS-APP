import { officeMoments } from '../../common/period.util';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { WORKFLOW_TRANSITIONS } from '../workflow/workflow-transitions.config';
import { RFQ_INSURER_TARGET_STATUSES } from './dto/transition-rfq-insurer.dto';

/**
 * 🔴 OWNER DECISION 167/11 — «جاهز للإرسال» IS THE FIRST STATE, AND NOTHING THAT COUNTS OR TIMES
 * A SEND MAY COUNT A ROW THAT HAS NOT BEEN SENT.
 *
 * Her ruling gives the state and the button. The message that ordered it adds the half that is
 * easy to miss and expensive to get wrong: *«Nothing that counts or times "sent" (follow-up sweep,
 * insurer response time, performance) may count a ready row.»*
 *
 * ## WHY THIS IS A SOURCE-READING GUARD AND NOT A BEHAVIOURAL TEST
 *
 * Every one of those three readers is a Prisma query. A unit test mocking the client would assert
 * its own `where` object back to itself, and the api e2e that would really prove it cannot run on
 * the authoring host (the recorded db-test credential failure). What CAN be proven here, and
 * cannot go stale, is that each reader's selection still excludes an unsent row — read off the
 * source rather than remembered.
 *
 * ⚠️ AND THE EXCLUSIONS ARE OF TWO DIFFERENT KINDS, which is why each is asserted separately
 * rather than by one grep:
 *
 *   * the follow-up sweep excludes by STATUS — it selects SENT/VIEWED, and READY_TO_SEND is
 *     neither.
 *   * the insurer-performance read excludes by the `sentAt` WINDOW — a NULL satisfies neither
 *     `gte` nor `lt`, so an unsent row drops out of its own accord.
 *
 * The second is the fragile one: it holds because of how SQL treats NULL, not because anybody
 * wrote a clause about it. Someone replacing that window with `sentAt: { not: null }` or widening
 * it to the whole book would break it silently, and that is what this file is for.
 */

const API = join(__dirname, '..', '..');

function source(...parts: string[]): string {
  return readFileSync(join(API, ...parts), 'utf8');
}

/** Comment-free source. The comment-quotes-the-pattern class has been hit seventeen times in this
 *  repository, and this file would be the eighteenth: the very clauses asserted below are QUOTED
 *  in the comments explaining them. Newlines are kept so a reported position stays real. */
function code(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(
      /(^|[^:])\/\/[^\n]*/g,
      (m, p1: string) => p1 + m.slice(p1.length).replace(/./g, ' '),
    );
}

describe('owner decision 167/11 — the state and the one edge out of it', () => {
  it('READY_TO_SEND is a declared status with exactly ONE legal move: SENT', () => {
    expect(WORKFLOW_TRANSITIONS.RFQInsurer.READY_TO_SEND).toEqual(['SENT']);
  });

  it('⛔ and it cannot reach VIEWED, QUOTED, DECLINED or NO_RESPONSE', () => {
    // Every one of those is a statement about a company that was ASKED. A table that let an unsent
    // row reach them would let a quote be captured against a request nobody put in front of an
    // insurer — which is the whole reason this state exists.
    const out = WORKFLOW_TRANSITIONS.RFQInsurer.READY_TO_SEND;
    for (const forbidden of [
      'VIEWED',
      'QUOTED',
      'DECLINED',
      'NO_RESPONSE',
    ] as const) {
      expect(out).not.toContain(forbidden);
    }
  });

  it('⛔ nothing may move BACK to READY_TO_SEND once it has been sent', () => {
    // A send is a fact about the world, not a flag. "Un-sending" a request would make the send
    // time disappear and the follow-up clock restart on a company that is already holding the
    // request. Pinned over the whole table rather than per state, so a new status cannot quietly
    // acquire the edge.
    for (const [from, to] of Object.entries(WORKFLOW_TRANSITIONS.RFQInsurer)) {
      if (from === 'READY_TO_SEND') continue;
      expect(to, `${from} must not reach READY_TO_SEND`).not.toContain(
        'READY_TO_SEND',
      );
    }
  });

  it('⛔ SENT is NOT a target of the generic transition DTO', () => {
    // Reaching SENT through that route would produce a row with the status and NO send time —
    // the one state the nullable column exists to make impossible, and the one the follow-up
    // sweep would pick up with no clock to run. `mark-sent` is the only way in, and it stamps.
    expect(RFQ_INSURER_TARGET_STATUSES).not.toContain('SENT');
    expect(RFQ_INSURER_TARGET_STATUSES).not.toContain('READY_TO_SEND');
    // Non-vacuity: the list is not empty, so the two absences above mean something.
    expect(RFQ_INSURER_TARGET_STATUSES.length).toBeGreaterThan(0);
  });
});

describe('owner decision 167/11 — the three readers that must not count a ready row', () => {
  it('the FOLLOW-UP SWEEP selects SENT/VIEWED only, so an unsent row is never a candidate', () => {
    const src = code(source('repositories', 'rfq.repository.ts'));
    const at = src.indexOf('findOpenSubmissionsForFollowUp');
    expect(
      at,
      'findOpenSubmissionsForFollowUp is gone from rfq.repository.ts — the sweep moved and this ' +
        'assertion is now measuring nothing',
    ).toBeGreaterThanOrEqual(0);
    const body = src.slice(at, at + 400);
    expect(body).toContain("status: { in: ['SENT', 'VIEWED'] }");
    expect(body).not.toContain('READY_TO_SEND');
  });

  it('and the sweep COUNTS a candidate with no send time rather than running a clock on it', () => {
    // Belt and braces, and the compiler is what demanded it: `sentAt` became nullable and `tsc`
    // refused `isFollowUpDue(submission.sentAt, …)` by name. Counted rather than silently skipped,
    // because a non-zero figure means the selection above has been widened.
    const src = code(source('modules', 'rfq', 'rfq.service.ts'));
    expect(src).toContain('submission.sentAt === null');
    expect(src).toContain('notSentYet');
  });

  it('INSURER RESPONSE TIME reads a `sentAt` window, which a NULL cannot satisfy', () => {
    const src = code(
      source('repositories', 'insurer-performance.repository.ts'),
    );
    const at = src.indexOf('findRespondedRfqInsurers');
    expect(
      at,
      'findRespondedRfqInsurers is gone — the response-time read moved and this assertion is ' +
        'measuring nothing',
    ).toBeGreaterThanOrEqual(0);
    const body = src.slice(at, at + 600);
    // ⚠️ THE FRAGILE ONE. This holds because SQL says a NULL satisfies neither bound — not because
    // anybody wrote a clause about unsent rows. Replace the window with `{ not: null }` or widen
    // it to the whole book and an unsent row starts counting as a zero-day response.
    expect(body).toMatch(/sentAt:\s*officeMoments\(from,\s*to\)/);
    // Both bounds, whatever the office's own hours do to them.
    expect(
      Object.keys(
        officeMoments(new Date('2026-12-01'), new Date('2027-01-01')),
      ).sort(),
    ).toEqual(['gte', 'lt']);
    expect(body).toContain('respondedAt: { not: null }');

    /*
     * 🔴 AND THE WINDOW MUST BE THE ONLY `sentAt` CLAUSE, WHICH THE ASSERTION ABOVE DOES NOT SAY.
     *
     * A plant that wrapped it as `OR: [{ sentAt: { gte: from, lt: to } }, { sentAt: null }]` left
     * the match above GREEN — the window is still textually there, inside a disjunction that
     * readmits every unsent row. That is the «a plant that fails to bite reads exactly like a
     * guard that works» shape, found by planting it.
     *
     * ⟶ So the real claim is COUNTED, not matched: exactly one `sentAt` clause in the WHERE, and
     * no disjunction around it.
     *
     * ⚠️ IN THE `where` AND NOT IN THE QUERY, which a first version got wrong: this method also
     * names `sentAt` in its `select` — the projection the response-time arithmetic reads — so a
     * whole-query count reads 2 on correct code. Counting the wrong region would have made this
     * assertion fail on the tree it was written against, which is the loud direction but still
     * wrong, and would have invited whoever met it to relax the number rather than the region.
     */
    const whereAt = body.indexOf('where: {');
    expect(
      whereAt,
      'findRespondedRfqInsurers no longer has a `where` — the exclusion moved',
    ).toBeGreaterThanOrEqual(0);
    const selectAt = body.indexOf('select: {', whereAt);
    const where = body.slice(
      whereAt,
      selectAt > whereAt ? selectAt : whereAt + 300,
    );
    const sentAtClauses = [...where.matchAll(/sentAt:/g)].length;
    expect(
      sentAtClauses,
      'findRespondedRfqInsurers names `sentAt` more than once. The window is what excludes an ' +
        'unsent row, and a second clause beside it — an OR, a `not: null`, a fallback — readmits ' +
        'every one of them as a zero-day response.',
    ).toBe(1);
    expect(where).not.toContain('OR:');
    expect(where).not.toContain('sentAt: null');
    // ⚠️ AND NOT A BARE `not: null` ABSENCE, which a first version asserted and which fails on
    // correct code: `respondedAt: { not: null }` is in this very `where` and is the clause that
    // makes the method mean "responded". The count above is the real guard — it is what killed
    // the plant — and these two absences only name the specific shapes that would readmit a null.
    expect(where).not.toContain('sentAt: { not: null }');
    // Non-vacuity for the slice itself: the window has to be IN the region counted, or the three
    // absences above are absences from an empty string.
    expect(where).toMatch(/sentAt:\s*officeMoments\(/);
  });

  it('⛔ and ART. 15/d still counts the SHORTLIST, which is right and is not an oversight', () => {
    // The three-insurer minimum is about how many companies the request GOES to, and that is the
    // officer's decision at creation — before anything is sent. Counting only MARKED-SENT rows
    // would make the legal check depend on how far through the sending an officer had got, and
    // would refuse a compliant request for a clerical reason. Pinned so the reasoning survives.
    const src = code(source('modules', 'rfq', 'rfq.service.ts'));
    expect(src).toContain('insurerCount: insurerIds.length');
    expect(src).not.toContain('insurerCount: insurerIds.filter');
  });
});
