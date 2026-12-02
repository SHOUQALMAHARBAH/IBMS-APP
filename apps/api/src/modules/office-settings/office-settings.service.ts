import { Injectable, NotFoundException } from '@nestjs/common';

import { OrganizationRepository } from '../../repositories/organization.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';

export interface OfficeSettingsView {
  /** 🔴 OWNER DECISION 167/15 — whole days a lead may sit in one stage before it reads «راكد». */
  leadStaleAfterDays: number;
}

/**
 * Reading and changing the office's own operating values.
 *
 * See `office-settings.controller.ts` for why this module exists rather than decision 138's
 * screen, and why the permission is `duty-segregation.mode.declare`.
 */
@Injectable()
export class OfficeSettingsService {
  constructor(
    private readonly organizations: OrganizationRepository,
    private readonly audit: AuditService,
  ) {}

  async get(actor: AuthenticatedUser): Promise<OfficeSettingsView> {
    const office = await this.organizations.findById(actor.organizationId);
    if (!office) throw new NotFoundException('Organization not found');
    return { leadStaleAfterDays: office.leadStaleAfterDays };
  }

  /**
   * ⚠️ IT WRITES AN AUDIT ROW, WHICH A COSMETIC SETTING WOULD NOT NEED.
   *
   * This one is not cosmetic: the threshold decides which rows the pipeline marks «راكد», so
   * raising it is how an office makes a backlog stop looking like a backlog. The before/after
   * pair is what lets a reviewer see that a figure was moved rather than that the work was done —
   * the same reason `dutySegregationMode` records who declared it.
   *
   * ⛔ AND A NO-OP IS STILL RECORDED. It is one integer, the write is idempotent, and refusing it
   * would mean the screen had to tell the reader their own number back as an error. That differs
   * from decision 168's deactivation, where the act writes a REASON into an append-only trail and
   * a no-op would put a justification on a record for something that did not happen.
   */
  async setLeadStaleAfterDays(
    days: number,
    actor: AuthenticatedUser,
  ): Promise<OfficeSettingsView> {
    const before = await this.organizations.findById(actor.organizationId);
    if (!before) throw new NotFoundException('Organization not found');

    const after = await this.organizations.setLeadStaleAfterDays(
      actor.organizationId,
      days,
    );

    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Organization',
      entityId: actor.organizationId,
      beforeValue: { leadStaleAfterDays: before.leadStaleAfterDays },
      afterValue: { leadStaleAfterDays: after.leadStaleAfterDays },
    });

    return { leadStaleAfterDays: after.leadStaleAfterDays };
  }
}
