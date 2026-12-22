import { describe, expect, it } from 'vitest';

import {
  legalValueNoticeHref,
  newPermissionNoticeHref,
} from './notice-destination';
import type { MeResponse } from '../auth/auth-api';

/**
 * 🔴 WHERE A BELL NOTICE OPENS — WALK FINDINGS O17 AND S6, «ولا يُضغَط».
 *
 * ## ⚠️ WHY THIS IS A UNIT TEST AND NOT ONLY A LIVE ACT
 *
 * `owner-notes.live.spec.ts` proves the half the walk database can show: a notice is ONE line, and
 * one with no record is a BLOCK rather than a control that goes nowhere. It cannot prove the other
 * half, and the reason is a measured property of the seeded data rather than a gap in the harness:
 *
 *   · the only reader with legal-value notices is the office administrator, and `legal-value.read`
 *     is held by **zero of the twelve seeded roles** — made true on purpose so decision 173's rows
 *     28/29 would be the day-one state;
 *   · the provider operator holds a legal-values screen and has an EMPTY bell, because the notice
 *     is counted against the reader's own office and the thirteen figures are NULL-org rows;
 *   · and no `new_permission` notice fires on a from-empty database, because the office is created
 *     the same day as the newest dated code.
 *
 * ⟶ So the resolution is driven HERE, in both directions, and ⛔ nothing was granted to anybody to
 *   make a live act reach it. The day an office grants `legal-value.read`, the live half follows.
 */

/** A reader holding exactly these codes. */
function reader(codes: string[]): MeResponse {
  return { permissions: codes } as unknown as MeResponse;
}

describe('a bell notice opens the record THIS reader can reach', () => {
  it('a new-permission notice opens the role matrix for a holder of role.read', () => {
    expect(newPermissionNoticeHref(reader(['role.read']))).toBe(
      '/settings/roles',
    );
  });

  it('⛔ and NOT for a holder of user.manage alone — the matrix is role.read’s', () => {
    /*
     * The notice asks «who should hold this», and that is decided on the role matrix, which
     * `GET /rbac/roles` guards with `role.read`. An administrator who can provision accounts but
     * cannot read roles would be sent to a screen that refuses them — which is the defect walk
     * finding S3 named, arriving one screen later.
     */
    expect(newPermissionNoticeHref(reader(['user.manage']))).toBeNull();
  });

  it('a legal-value notice opens the PROVIDER register for the operator', () => {
    expect(
      legalValueNoticeHref(reader(['provider.legal-value.declare'])),
    ).toBe('/provider-legal-values');
  });

  it('and the OFFICE register for a holder of legal-value.read', () => {
    expect(legalValueNoticeHref(reader(['legal-value.read']))).toBe(
      '/office-legal-values',
    );
  });

  it('⚠️ the provider’s own register wins when a reader holds both', () => {
    /*
     * An account holding both codes is the provider operator, and the figure she is being notified
     * about is the one SHE entered — her own register is the record, not an office's read-only
     * view of it.
     */
    expect(
      legalValueNoticeHref(
        reader(['legal-value.read', 'provider.legal-value.declare']),
      ),
    ).toBe('/provider-legal-values');
  });

  it('⛔ and NULL for a reader holding neither — which is every seeded office role today', () => {
    /*
     * 🔴 THE CASE THAT IS THE PRODUCT'S ORDINARY STATE, and the one the live act observes. `null`
     * is what makes `BellNotice` render a block; a destination invented here would put a control
     * in front of a screen that refuses the reader.
     */
    expect(legalValueNoticeHref(reader(['role.update', 'user.manage']))).toBeNull();
  });

  it('⛔ and NULL for no reader at all, rather than throwing', () => {
    /* The bell renders before `/auth/me` resolves. A notice is a block until it does. */
    expect(legalValueNoticeHref(null)).toBeNull();
    expect(newPermissionNoticeHref(null)).toBeNull();
  });
});
