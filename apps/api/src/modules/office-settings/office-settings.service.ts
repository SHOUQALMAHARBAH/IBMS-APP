import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import {
  addMoney,
  compareMoney,
  formatMoney,
  quantizeMoney,
} from '../../common/money.util';
import { Module6SmallItemsRepository } from '../../repositories/module-6-small-items.repository';

import { OrganizationRepository } from '../../repositories/organization.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';

export interface OfficeSettingsView {
  /** 🔴 OWNER DECISION 167/15 — whole days a lead may sit in one stage before it reads «راكد». */
  leadStaleAfterDays: number;
  /** Owner decision 218 ruling 5 — the office's own quotation validity; null until it sets one. */
  quotationValidityDays: number | null;
  /**
   * 🔴 OWNER DECISION 221 RULING 1 — whether this office's commission is printed on the paper its
   * customer sees. STARTS OFF; the office that wants it turns it on. ⛔ Nothing about how a
   * commission is CALCULATED reads this.
   */
  showCommissionOnCustomerPaper: boolean;
  /** Owner decision 221 ruling 2 — hours before a cover note's end at which the office is alerted. */
  coverNoteAlertHours: number;
}

export interface CapitalSplitView {
  /** The ONE figure the office has always had, untouched by any split. Null when unrecorded. */
  paidUpCapital: string | null;
  /** The split in force, or null — and null is «not split», never «zero each». */
  split: { generalAmount: string; lifeAmount: string; since: string } | null;
  history: {
    generalAmount: string;
    lifeAmount: string;
    from: string;
    to: string;
  }[];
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
    private readonly smallItems: Module6SmallItemsRepository,
  ) {}

  async setQuotationValidityDays(
    days: number | null,
    actor: AuthenticatedUser,
  ): Promise<OfficeSettingsView> {
    const before = await this.get(actor);
    const after = await this.smallItems.setQuotationValidityDays(
      actor.organizationId,
      days,
    );
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Organization',
      entityId: actor.organizationId,
      beforeValue: { quotationValidityDays: before.quotationValidityDays },
      afterValue: { quotationValidityDays: after },
    });
    return { ...before, quotationValidityDays: after };
  }

  async setShowCommissionOnCustomerPaper(
    show: boolean,
    actor: AuthenticatedUser,
  ): Promise<OfficeSettingsView> {
    const before = await this.get(actor);
    const after = await this.smallItems.setShowCommissionOnCustomerPaper(
      actor.organizationId,
      show,
    );
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Organization',
      entityId: actor.organizationId,
      beforeValue: {
        showCommissionOnCustomerPaper: before.showCommissionOnCustomerPaper,
      },
      afterValue: { showCommissionOnCustomerPaper: after },
    });
    return { ...before, showCommissionOnCustomerPaper: after };
  }

  async setCoverNoteAlertHours(
    hours: number,
    actor: AuthenticatedUser,
  ): Promise<OfficeSettingsView> {
    const before = await this.get(actor);
    const after = await this.smallItems.setCoverNoteAlertHours(
      actor.organizationId,
      hours,
    );
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Organization',
      entityId: actor.organizationId,
      beforeValue: { coverNoteAlertHours: before.coverNoteAlertHours },
      afterValue: { coverNoteAlertHours: after },
    });
    return { ...before, coverNoteAlertHours: after };
  }

  async capitalSplit(actor: AuthenticatedUser): Promise<CapitalSplitView> {
    const [capital, rows] = await Promise.all([
      this.smallItems.paidUpCapital(actor.organizationId),
      this.smallItems.capitalSplits(),
    ]);
    const inForce = rows.find((row) => row.effectiveTo === null) ?? null;
    return {
      paidUpCapital: capital === null ? null : formatMoney(capital),
      split:
        inForce === null
          ? null
          : {
              generalAmount: formatMoney(inForce.generalAmount),
              lifeAmount: formatMoney(inForce.lifeAmount),
              since: inForce.effectiveFrom.toISOString(),
            },
      history: rows
        .filter((row) => row.effectiveTo !== null)
        .map((row) => ({
          generalAmount: formatMoney(row.generalAmount),
          lifeAmount: formatMoney(row.lifeAmount),
          from: row.effectiveFrom.toISOString(),
          to: (row.effectiveTo as Date).toISOString(),
        })),
    };
  }

  /**
   * 🔴 «Keep an existing figure as it is, and let the office split it. Never guess the split.»
   *
   * The recorded capital is NOT edited here and is not derived from the two parts: the office
   * states how its one figure divides between general and life, and the two must add up to it
   * exactly, to the fils. Nothing is pre-filled, halved or inferred from the licence's types.
   */
  async setCapitalSplit(
    generalAmount: string,
    lifeAmount: string,
    actor: AuthenticatedUser,
  ): Promise<CapitalSplitView> {
    const capital = await this.smallItems.paidUpCapital(actor.organizationId);
    if (capital === null) {
      throw new UnprocessableEntityException(
        refusal(
          'CAPITAL_NOT_RECORDED',
          'The office has no paid-up capital on record, so there is no figure to split.',
        ),
      );
    }
    const general = quantizeMoney(generalAmount);
    const life = quantizeMoney(lifeAmount);
    if (compareMoney(addMoney(general, life), capital) !== 0) {
      throw new UnprocessableEntityException(
        refusal(
          'CAPITAL_SPLIT_DOES_NOT_ADD_UP',
          `The two amounts must add up to the recorded paid-up capital (${formatMoney(capital)}).`,
        ),
      );
    }
    const row = await this.smallItems.setCapitalSplit({
      generalAmount: general,
      lifeAmount: life,
      recordedByUserId: actor.id,
      at: new Date(),
    });
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'OrganizationCapitalSplit',
      entityId: row.id,
      afterValue: {
        generalAmount: formatMoney(general),
        lifeAmount: formatMoney(life),
      },
    });
    return this.capitalSplit(actor);
  }

  async get(actor: AuthenticatedUser): Promise<OfficeSettingsView> {
    const office = await this.organizations.findById(actor.organizationId);
    if (!office) throw new NotFoundException('Organization not found');
    return {
      leadStaleAfterDays: office.leadStaleAfterDays,
      quotationValidityDays: office.quotationValidityDays,
      showCommissionOnCustomerPaper: office.showCommissionOnCustomerPaper,
      coverNoteAlertHours: office.coverNoteAlertHours,
    };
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

    return {
      leadStaleAfterDays: after.leadStaleAfterDays,
      quotationValidityDays: after.quotationValidityDays,
      showCommissionOnCustomerPaper: after.showCommissionOnCustomerPaper,
      coverNoteAlertHours: after.coverNoteAlertHours,
    };
  }
}
