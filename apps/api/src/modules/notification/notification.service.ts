import { CommissionAlertService } from '../commission/commission-alert.service';
import { MoneyAlertService } from '../finance/money-alert.service';
import { Injectable } from '@nestjs/common';
import { NotificationRepository } from '../../repositories/notification.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { OwnerTransferRepository } from '../../repositories/owner-transfer.repository';
import { StaffVacancyGateService } from '../staff/staff-vacancy-gate.service';
import { CompanyNoticeRepository } from '../../repositories/company-notice.repository';
import { InsurerGateRepository } from '../../repositories/insurer-gate.repository';
import { ErasureRepository } from '../../repositories/erasure.repository';
import { RecordDeletionRepository } from '../../repositories/record-deletion.repository';
import { OfficeStandardRepository } from '../../repositories/office-standard.repository';
import { PrivacyReportRepository } from '../../repositories/privacy-report.repository';
import { SlaPolicyRepository } from '../../repositories/sla-policy.repository';
import { UnsavedPaperRepository } from '../../repositories/unsaved-paper.repository';
import {
  formAddressWithPapers,
  UNSAVED_PAPER_RINGS_AFTER_MINUTES,
} from '../paper/unsaved-paper.config';
import { privacyReportDue } from '../privacy-report/privacy-report.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { PermissionsService } from '../rbac/services/permissions.service';
import { noticeFor } from '../rbac/new-permission-mark.config';
import { legalValueNameAr } from '../compliance-risk/legal-value-names.config';
import type { AuthenticatedUser } from '../auth/auth.types';
import { lastDayOf } from '../access-request/temporary-day';
import { PrivacyRoundService } from '../privacy-program/privacy-round.service';
import { PrivacySampleService } from '../privacy-program/privacy-sample.service';
import { AccessGrantRepository } from '../../repositories/access-grant.repository';
import { AccessRecertificationRepository } from '../../repositories/access-recertification.repository';
import {
  BOOK_WIDE_SOURCES,
  slaTargetsFor,
  type NotificationItem,
} from './notification.config';

/**
 * The notification bell, derived rather than stored.
 *
 * There is no `Notification` table and nothing writes one. Every item is a
 * live count taken at read time from the rows that already record the work:
 * SLA timers past their deadline, unresolved claim follow-ups, open AML
 * alerts, pending screening matches, and the reader's own assigned service
 * requests and un-onboarded customers.
 *
 * That choice has consequences worth stating plainly, because they are what a
 * stored table would buy: there is no history (an item vanishes the moment the
 * work is done, and no record says it was ever shown), no cross-device
 * read/unread state, and no event granularity — this says "3 claims are
 * awaiting an insurer response", never "claim CL-41 moved to APPROVED at
 * 14:02", because status CHANGES are not recorded as notifiable events
 * anywhere in this system. See README § Known gaps.
 *
 * Counts, never rows. Reading a screening match or a claim is an
 * `isSensitiveDataAccess` audit event here; a bell rendered on every page load
 * would write one per navigation per user and put customer names into a
 * payload whose only job is to say how many things need attention. The
 * screening module already separates a count endpoint from its list for
 * exactly this reason.
 */
@Injectable()
export class NotificationService {
  constructor(
    private readonly repo: NotificationRepository,
    private readonly permissions: PermissionsService,
    private readonly organizations: OrganizationRepository,
    /** Owner decisions 185/187 — the REPOSITORY, never `TransferService`. See `TransferModule`. */
    private readonly transfers: OwnerTransferRepository,
    /** Owner decision 135 — the REPOSITORY, for the same reason the line above names one. */
    private readonly legalValues: LegalValueRepository,
    private readonly gate: InsurerGateRepository,
    private readonly companyNotices: CompanyNoticeRepository,
    /** Module 16 — global, exported beside the licence gate that asks the same question. */
    private readonly vacancies: StaffVacancyGateService,
    private readonly erasures: ErasureRepository,
    private readonly deletions: RecordDeletionRepository,
    private readonly unsavedPapers: UnsavedPaperRepository,
    /** Module 8 — a service, because «near its day» is a law's row on the office's calendar. */
    private readonly money: MoneyAlertService,
    private readonly commission: CommissionAlertService,
    private readonly standards: OfficeStandardRepository,
    private readonly privacyReports: PrivacyReportRepository,
    private readonly policies: SlaPolicyRepository,
    private readonly rounds: PrivacyRoundService,
    private readonly samples: PrivacySampleService,
    private readonly access: AccessGrantRepository,
    private readonly accessReviews: AccessRecertificationRepository,
  ) {}

  async list(user: AuthenticatedUser): Promise<{
    items: NotificationItem[];
    total: number;
  }> {
    // Role IDS — resolving by name would union every same-named role's grants
    // across offices. See `PermissionRepository.findCodesForRoles`.
    const granted = await this.permissions.getCodesForUser(user);
    const now = new Date();
    const items: NotificationItem[] = [];

    // --- book-wide sources, each gated on the permission that guards its own
    // screen: you are only notified about work you could already open.
    const bookWide = BOOK_WIDE_SOURCES.filter((s) => granted.has(s.permission));
    const counts = await Promise.all(
      bookWide.map((s) => this.countFor(s.kind)),
    );
    bookWide.forEach((source, i) => {
      if (counts[i] > 0) {
        items.push({
          kind: source.kind,
          count: counts[i],
          severity: source.severity,
          href: source.href,
        });
      }
    });

    // --- SLA escalations addressed to a role this reader actually holds.
    // Four of the eight escalation targets name a function with no RBAC role
    // (see notification.config.ts); those reach nobody here by design.
    if (granted.has('sla-dashboard.view')) {
      const targets = slaTargetsFor(user);
      if (targets.length > 0) {
        const overdue = await this.repo.countOverdueSlaTimers(now, targets);
        if (overdue > 0) {
          items.push({
            kind: 'sla_overdue',
            count: overdue,
            severity: 'warning',
            href: '/sla-dashboard',
          });
        }
      }
    }

    /*
     * --- OWNER DECISION 131: a permission arrived and this office has not decided on it.
     *
     * GATED ON `role.update`, which is the permission that gates `PUT /roles/:id/permissions` —
     * the matrix itself. So the recipients are exactly the people who can act on it, which is
     * this file's own rule («you are only notified about work you could already open») and also
     * decision 131's requirement that the recipient set be a PERMISSION and never a role name.
     *
     * ⚠️ `findActiveHoldersOfPermission` is NOT called, and that is the shape rather than an
     * omission. The bell is DERIVED: each reader's own request asks whether THEY hold the code,
     * so the set of people who see this item IS the set of active holders, computed one reader
     * at a time. A fan-out would have to enumerate holders across every office from a context
     * with no caller — leaving the tenancy model to deliver a notification. See
     * `docs/module-1-new-permission-mark.md`.
     *
     * ⚠️ AND DECISION 135's SOURCE SHARES THIS BLOCK, which is why the office row is read once.
     * Both need `Organization.createdAt` as their floor for the same stated reason, and two reads
     * would be two answers about when this office joined.
     */
    if (granted.has('role.update')) {
      const office = await this.organizations.findById(user.organizationId);
      if (office) {
        const marked = await this.permissions.markedCodesForOffice(
          user.organizationId,
          office.createdAt,
        );
        if (marked.length > 0) {
          items.push({
            kind: 'new_permission',
            count: marked.length,
            severity: 'action',
            href: '/settings/roles',
            newPermissions: marked.map((code) => noticeFor(code)),
          });
        }

        /*
         * 🔴 OWNER DECISION 135 — «ويصل أدمن كل مكتب إشعار».
         *
         * ## ⚠️ GATED ON `role.update`, AND THAT IS A MEASURED CHOICE RATHER THAN A REUSE
         *
         * Her words are «أدمن كل مكتب», and the obvious candidate is `legal-value.read` — the code
         * whose own description is about reading these very figures. MEASURED on the fixture
         * generated from the seeded database, 2 December 2026: `legal-value.read` and
         * `legal-value.declare` hold **ZERO grants across all twelve seeded roles**. So gating on
         * either would mean a notification that reaches nobody in any office — decision 170's
         * empty-beneath-its-own-gate defect arriving as a notice that is never delivered, which is
         * the quietest possible failure because nothing errors.
         *
         * ⟶ `role.update` is the code that MEANS «office administrator» in this product, and it
         *   was not chosen here: decision 131's own notification established it one block up, and
         *   it reaches OFFICE_ADMINISTRATOR and SYSTEM_SECURITY_ADMINISTRATOR — measured, by name.
         *
         * ⛔ AND IT IS NOT A GRANT. No role receives anything; this reads a code two roles already
         * hold, which is the standing rule that a notification never widens anybody's access.
         *
         * ## THE COUNT AND THE LIST ARE TWO QUERIES, DELIBERATELY
         *
         * The list is capped at 20 (see the repository) because the bell renders on every page.
         * The COUNT is unbounded and is what the badge reads, so an office that has been away for
         * a year is told the true number and shown the most recent twenty.
         */
        const changedCount =
          await this.legalValues.countUnacknowledgedInstrumentChanges(
            user.organizationId,
            office.createdAt,
          );
        if (changedCount > 0) {
          const changes =
            await this.legalValues.findUnacknowledgedInstrumentChanges(
              user.organizationId,
              office.createdAt,
            );
          items.push({
            kind: 'legal_value_changed',
            count: changedCount,
            // `owner_transfer_received`'s reason: nothing the reader DOES removes it. It clears
            // when they see it.
            severity: 'warning',
            /*
             * ⚠️ HOME, AND THE FIRST ANSWER HERE WAS A DEAD LINK — `/provider-legal-values`, the
             * screen this figure is entered FROM. That screen carries
             * `provider.legal-value.declare`, a PLATFORM code no office role holds, so every
             * single recipient of this notice would have pressed it and been refused.
             *
             * ⟶ And there is no office screen that lists instrument figures either. MEASURED:
             *   `GET /legal-values` is gated on `legal-value.read`, which holds ZERO grants across
             *   all twelve seeded roles, so the screen an office administrator would be sent to
             *   does not exist and could not be reached if it did.
             *
             * ⛔ SO HOME, exactly as `owner_transfer_received` above — and here the argument is
             * stronger, because this item CARRIES ITS OWN CONTENT. Her rows 5 and 6 name the
             * figure, the old value, the new one, the date and the article, all of which travel in
             * `legalValueChanges`. The reader learns everything from the bell; the href is only
             * where the bell closes to.
             *
             * ⚠️ This is message 66 §31's nine dead links one message later, caught before it
             * shipped rather than after — and `api-hrefs-resolve.py` declares this file as a
             * source precisely so a third instance fails a gate instead of a reader.
             *
             * 🔴 AND `'/'` WAS STILL WRONG — WALK FINDING S3, 22 December 2026. Every clause of
             * the reasoning above holds and the CONCLUSION did not: pointing at home made the
             * row PRESSABLE and sent the reader to the page they are already on. «يُضغَط ولا
             * يحدث شيء.» The owner's rule in message 77 settles it — it opens the record, or it
             * is not shown — so this item takes `null` and the screen renders it as a block
             * carrying its own content, with no act label beside it.
             */
            href: null,
            legalValueChanges: changes.map(({ row, previous }) => ({
              code: row.code,
              nameAr: legalValueNameAr(row.code, row.sourceArticle),
              kind: row.kind,
              value:
                row.numericValue === null ? null : String(row.numericValue),
              previousValue:
                previous === null || previous.numericValue === null
                  ? null
                  : String(previous.numericValue),
              effectiveFrom: row.effectiveFrom.toISOString().slice(0, 10),
              article: row.sourceArticle,
              printedPage: row.sourcePrintedPage,
              isCorrection: row.correctsLegalValueId !== null,
            })),
          });
        }
      }
    }

    // --- the reader's own desk. No permission check: these are scoped to
    // their own user id, so there is nothing here they could not already see.

    // Owner decision 221 ruling 2 — «كل مكتب يحدّد وقته، والأصل ٤٨ ساعة»: the hours before a
    // cover note's end are THIS OFFICE's own, read from its row, never a constant.
    const coverNoteAlertHours =
      (await this.organizations.findById(user.organizationId))
        ?.coverNoteAlertHours ?? 48;
    const [assigned, pendingKyc, transferred, deemed, coverEnding] =
      await Promise.all([
        this.repo.countOpenServiceRequestsAssignedTo(user.id),
        this.repo.countOwnedCustomersPendingKyc(user.id),
        this.transfers.countUnacknowledgedFor(user.id),
        this.repo.countDeemedAcceptedApplicationsFor(user.id),
        this.repo.countCoverNotesEndingFor(
          user.id,
          now,
          new Date(now.getTime() + coverNoteAlertHours * 3_600_000),
        ),
      ]);
    /*
     * MODULE 19 ITEM 10. A company's people holding a gate code are told a request arrived; the
     * office employee who SENT a request is told something came back (owner decision 212/أ).
     * Each count is read under the reader's own organization, so a company counts only what was
     * sent to it and an employee only what they sent.
     */
    if (
      granted.has('gate.request.read') ||
      granted.has('gate.request.handle')
    ) {
      const arrived = await this.gate.countNewForCompany(user.organizationId);
      if (arrived > 0) {
        items.push({
          kind: 'gate_request_new',
          count: arrived,
          severity: 'action',
          href: '/company-gate',
        });
      }
    }
    if (granted.has('gate.receivable.record')) {
      const transferred = await this.gate.countTransfersToAnswer(
        user.organizationId,
      );
      if (transferred > 0) {
        items.push({
          kind: 'gate_transfer_new',
          count: transferred,
          severity: 'action',
          href: '/company-gate?pane=transfers',
        });
      }
    }
    if (granted.has('gate.policy.issue')) {
      const drafts = await this.companyNotices.draftsToAnswer(user.id);
      if (drafts > 0) {
        items.push({
          kind: 'gate_change_to_confirm',
          count: drafts,
          severity: 'action',
          href: '/company-gate?pane=changes',
        });
      }
    }
    const began = await this.companyNotices.countWaitingFor(
      user.organizationId,
      { id: user.id, permissions: granted },
    );
    if (began > 0) {
      items.push({
        kind: 'company_notice_new',
        count: began,
        severity: 'action',
        href: '/rfq-gate-replies?tab=notices',
      });
    }
    const replies = await this.gate.countAttentionForSender(
      user.organizationId,
      user.id,
    );
    if (replies > 0) {
      items.push({
        kind: 'gate_reply_received',
        count: replies,
        severity: 'action',
        href: '/rfq-gate-replies',
      });
    }
    const [waitingErasures, notices] = await Promise.all([
      this.erasures.waitingErasures(
        user.id,
        granted.has('retention.dispose.nominate'),
      ),
      this.deletions.noticesFor(user.id, {
        coBrokerage: granted.has('co-brokerage.manage'),
        importCorrection: granted.has('customer-import.correct'),
      }),
    ]);
    if (waitingErasures > 0) {
      items.push({
        kind: 'erasure_waiting',
        count: waitingErasures,
        severity: 'warning',
        href: '/retention-disposal?tab=batches',
      });
    }
    if (notices.papers.length > 0) {
      items.push({
        kind: 'paper_deletion_near',
        count: notices.papers.length,
        severity: 'action',
        href: `/co-brokerage?tab=papers&paper=${notices.papers[0]}`,
      });
    }
    if (granted.has('office-standard.read')) {
      const toRead = await this.standards.waitingFor(user.id);
      if (toRead > 0) {
        items.push({
          kind: 'office_standard_to_read',
          count: toRead,
          severity: 'action',
          href: '/office-standards?state=to-read',
        });
      }
    }
    if (granted.has('privacy-report.issue')) {
      const { dueOn } = await privacyReportDue(
        this.privacyReports,
        this.policies,
        user.organizationId,
      );
      if (dueOn && dueOn.getTime() <= todayInJordan().getTime()) {
        items.push({
          kind: 'privacy_report_due',
          count: 1,
          severity: 'warning',
          href: '/privacy-report',
        });
      }
    }
    items.push(
      ...unsavedPaperItems(
        await this.unsavedPapers.forBell(
          user.id,
          OFFICE_RECORDS_CODES.some((code) => granted.has(code)),
          UNSAVED_PAPER_RINGS_AFTER_MINUTES,
        ),
      ),
    );
    if (notices.rows > 0) {
      items.push({
        kind: 'import_rows_deletion_near',
        count: notices.rows,
        severity: 'action',
        href:
          notices.importBatchIds.length === 1
            ? `/settings/customer-import/${notices.importBatchIds[0]}`
            : '/settings/customer-import',
      });
    }
    if (deemed > 0) {
      items.push({
        kind: 'application_deemed_accepted',
        count: deemed,
        severity: 'action',
        href: '/insurance-applications?tab=applications',
      });
    }
    if (coverEnding > 0) {
      items.push({
        kind: 'cover_note_ending',
        count: coverEnding,
        severity: 'warning',
        href: '/insurance-applications?tab=cover-notes',
      });
    }
    if (assigned > 0) {
      items.push({
        kind: 'service_request_assigned',
        count: assigned,
        severity: 'action',
        href: '/service-requests',
      });
    }
    if (pendingKyc > 0) {
      items.push({
        kind: 'customer_pending_kyc',
        count: pendingKyc,
        severity: 'action',
        href: '/customers/kyc-queue',
      });
    }
    /*
     * 🔴 OWNER DECISIONS 185/187 — A BOOK MOVED TO THIS READER.
     *
     * ⚠️ THE href IS HOME, AND THAT IS A MEASURED CHOICE RATHER THAN A FALLBACK. One code moves
     * all three records (her ruling 2), so one item can be about a customer, a lead or a prospect
     * — and this file returns COUNTS, never rows, so it cannot say which. The three lists live at
     * `/customers`, `/leads` and `/prospects`, and naming any one of them would send a reader who
     * was handed a lead to the customers list and tell them nothing moved.
     *
     * ⟶ Home is the one screen whose whole subject is «what is mine» across every layer
     *   (decision 182, «شغلي اليوم»), and its own «mine» is the same
     *   `Customer.ownerUserId` this transfer just wrote.
     *
     * ⚠️ AND IT IS `'warning'`, NOT `'action'`. Every other source here is work waiting to be
     * done; this is a fact the reader must know and cannot act on. Calling it an action would put
     * a thing in the «to do» colour that no amount of work removes — it clears when the reader
     * SEES it, which is what `POST /owner-transfers/acknowledge` is for.
     */
    if (transferred > 0) {
      items.push({
        kind: 'owner_transfer_received',
        count: transferred,
        severity: 'warning',
        href: '/',
      });
    }

    if (granted.has('user.manage')) {
      const asked = await this.access.countWaiting(user.id);
      if (asked > 0) {
        items.push({
          kind: 'access_request_waiting',
          count: asked,
          severity: 'action',
          href: '/access-requests',
        });
      }
    }
    if (granted.has('user.manage') || granted.has('access.request')) {
      const waiting = await this.access.staffChangesFor(
        user.id,
        granted.has('user.manage'),
      );
      if (waiting.length > 0) {
        items.push({
          kind: granted.has('user.manage')
            ? 'staff_access_to_set'
            : 'staff_of_my_department',
          count: waiting.length,
          severity: 'action',
          href: '/access-requests?tab=staff',
        });
      }
    }
    const temporary = await this.access.temporaryOf(user.id, now);
    if (temporary.length > 0) {
      items.push({
        kind: 'temporary_permission_received',
        count: temporary.length,
        severity: 'warning',
        href: null,
        temporaryPermissions: temporary.map((row) => ({
          code: row.permission.code,
          untilDay: lastDayOf(row.endsAt),
        })),
      });
    }

    // `total` is the number of THINGS needing attention, not the number of
    // rows in `items` — the badge should read 7, not 3, when three sources
    // hold seven pieces of work between them.
    return { items, total: items.reduce((sum, i) => sum + i.count, 0) };
  }

  private countFor(kind: NotificationItem['kind']): Promise<number> {
    switch (kind) {
      case 'claim_followup':
        return this.repo.countOpenClaimFollowUps();
      case 'aml_alert':
        return this.repo.countOpenTransactionMonitoringAlerts();
      case 'screening_match':
        return this.repo.countPendingScreeningMatches();
      case 'kyc_awaiting_decision':
        return this.repo.countKycRecordsAwaitingDecision();
      // OWNER DECISION 167/10 — the three the walk found missing.
      case 'import_rows_refused':
        return this.repo.countImportsWithRefusedRows();
      case 'mandate_link_closed':
        return this.repo.countMandateLinksClosedByWrongAnswers();
      case 'claim_new':
        return this.repo.countNewClaims();
      case 'policy_awaiting_check':
        return this.repo.countPoliciesAwaitingCheck();
      case 'recommendation_awaiting_disclosure':
        return this.repo.countRecommendationsAwaitingDisclosure();
      // Module 15 item 13 — a number only, to a holder of `suspicion.manage` only.
      case 'staff_acts_after_term':
        return this.vacancies.actsAfterTheTerm();
      case 'suspicion_report_new':
        return this.repo.countSuspicionReportsAwaitingDecision();
      case 'remittance_due':
      case 'cheque_due':
      case 'cheque_returned':
      case 'claim_money_held':
      case 'refund_to_pay':
      case 'money_difference_open':
      case 'debt_closure_waiting':
      case 'voucher_cancellation_waiting':
      case 'carried_payment_waiting':
      case 'carried_payment_to_make':
      case 'ledger_request_waiting':
        return this.money.count(kind);
      case 'commission_late':
      case 'commission_late_life':
      case 'commission_difference':
      case 'commission_difference_life':
      case 'commission_invoice_owed':
      case 'commission_invoice_owed_life':
      case 'commission_credit_note_owed':
      case 'commission_credit_note_owed_life':
      case 'commission_rate_missing':
      case 'partner_share_owed':
      case 'partner_share_owed_life':
        return this.commission.count(kind);
      case 'privacy_round_due':
        return this.rounds.countDue();
      case 'privacy_sample_to_check':
        return this.samples.countWaiting();
      case 'access_review_to_close':
        return this.accessReviews.countReadyToClose();
      default:
        return Promise.resolve(0);
    }
  }
}

/** Whoever may open «مستندات بلا سجل», where a closed account's unsaved papers are listed with their days. */
const OFFICE_RECORDS_CODES = [
  'retention-schedule.read',
  'retention-schedule.update',
  'retention-schedule.confirm',
] as const;

/**
 * OWNER DECISION 241/5 — «one notice for a form, not one for each paper».
 *
 * A person's own papers are grouped by the form they were chosen in, and the item opens that form with
 * the papers named in its address. A form says «about to be deleted» as soon as ONE of its papers was
 * told about; until then it says only that papers wait in it, and only once they were left behind.
 * A paper sent with no address is told about with nothing to open. Papers of a closed account, which
 * nobody can save any more, are one item for whoever reads the office's records.
 */
export function unsavedPaperItems(
  papers: readonly {
    id: string;
    formPath: string | null;
    mine: boolean;
    noticed: boolean;
    leftBehind: boolean;
  }[],
): NotificationItem[] {
  const items: NotificationItem[] = [];
  const forms = new Map<string | null, { ids: string[]; noticed: boolean }>();
  let ofClosedAccounts = 0;
  for (const paper of papers) {
    if (!paper.mine) {
      ofClosedAccounts += 1;
      continue;
    }
    if (!paper.noticed && !paper.leftBehind) continue;
    const form = forms.get(paper.formPath) ?? { ids: [], noticed: false };
    form.ids.push(paper.id);
    form.noticed ||= paper.noticed;
    forms.set(paper.formPath, form);
  }
  for (const [formPath, form] of forms) {
    // Nothing to open and nothing about to happen: there is no act to offer.
    if (formPath === null && !form.noticed) continue;
    items.push({
      kind: form.noticed
        ? 'unsaved_paper_deletion_near'
        : 'unsaved_paper_waiting',
      count: form.ids.length,
      severity: 'action',
      href:
        formPath === null ? null : formAddressWithPapers(formPath, form.ids),
    });
  }
  if (ofClosedAccounts > 0) {
    items.push({
      kind: 'unsaved_paper_deletion_near',
      count: ofClosedAccounts,
      severity: 'warning',
      href: '/office-records?tab=ownerless',
    });
  }
  return items;
}
