import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { isCalendarDate } from '../../common/is-calendar-date.validator';
import { Prisma } from '@ibms/db';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import { CommissionSettlementRepository } from '../../repositories/commission-settlement.repository';
import { CommissionAccrualService } from './commission-accrual.service';
import {
  CommissionRepository,
  type AgreementWithInsurer,
} from '../../repositories/commission.repository';
import { InsuranceLineRepository } from '../../repositories/insurance-line.repository';
import {
  agreementAuditSnapshot,
  COMMISSION_MAX_RATE_PERCENT,
  COMMISSION_MAX_VAT_RATE_PERCENT,
  deriveAgreementView,
  type CommissionAgreementView,
} from './commission.config';
import type { CreateCommissionAgreementDto } from './dto/create-commission-agreement.dto';
import type { ListCommissionAgreementsQueryDto } from './dto/list-commission-agreements-query.dto';
import {
  insurerName,
  resolveInsurerNamePair,
} from '../../repositories/insurer-identity';
import { assertWithinRoleScope } from '../../common/role-scope';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { InsuranceLineCategory } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002'
  );
}

/**
 * Process 35 — the governed commission-rate table (`CommissionAgreement`).
 * `commission-rate.manage` is `[BRANCH_DEPARTMENT_MANAGER]`.
 *
 * ⚠️ IT READ `[COMPLIANCE_OFFICER, BRANCH_DEPARTMENT_MANAGER]` UNTIL 2026-12-05,
 * and decision 167/7 removed Compliance from it on 30 November —
 * «الالتزام يرى النسب ولا يغيّرها». Compliance holds `commission-rate.read`
 * alone (decision 181 ruling 1), which reaches both GET routes and no write.
 * Kept as history because a comment naming a grant that no longer exists is a
 * false record where a reader looks first, and the seed never revokes, so the
 * stale grant can survive in any database seeded before that date.
 *
 * — Finance may *apply* the governed rate (`commission.calculate`) but never
 * *alter* the table (`roles-and-segregation-of-duties.md`: Finance "Cannot
 * alter commission rate tables without approval"). A rate change opens a new
 * window and closes the prior one at the same instant; the partial UNIQUE
 * index (`CommissionAgreement_one_open_per_insurer_line`) is the race
 * backstop.
 */
@Injectable()
export class CommissionAgreementService {
  private readonly logger = new Logger(CommissionAgreementService.name);

  constructor(
    private readonly commission: CommissionRepository,
    private readonly audit: AuditService,
    private readonly lines: InsuranceLineRepository,
    private readonly settlements: CommissionSettlementRepository,
    private readonly accrual: CommissionAccrualService,
  ) {}

  /**
   * The catalogue line a typed `insuranceLine` names, or a 422.
   *
   * REFUSING is the point. Migration `20261019100000` gave this table a line FK and nothing
   * populated it, so every agreement written afterwards was unmapped — and this is the table that
   * decides what the broker is PAID, matched to a Policy by line. Refusing an unresolvable line at
   * the write boundary is what makes the unmapped set stop growing, which is the precondition the
   * deferred string-column drop has been waiting for (IMPROVEMENTS.md § 1.40).
   *
   * Resolution is EXACT — the catalogue `code`, or the catalogue `nameEn` trimmed and
   * case-insensitively — and deliberately not a similarity match. Name similarity on a matching
   * path is the defect this whole line of work removes; a caller who typed something the catalogue
   * does not have gets told so and given where to look, rather than having a line guessed for
   * them on a money table.
   *
   * Office-added lines are NOT resolvable here, and that is a real limitation rather than an
   * oversight: `CommissionAgreement` already carries an `officeInsuranceLineId` column, but
   * nothing in this DTO can name one unambiguously by string, because two offices' private lines
   * may share a name. It becomes reachable when the rate screen passes a line ID — recorded as
   * the follow-up, not worked around with a name lookup here.
   */
  private async resolveCatalogueLine(
    typed: string,
    // `category` is returned since Module 0 item (h): the role-scope decision needs it and the
    // catalogue row already carries it, so returning it here is free — a second lookup would be
    // a second place the category could be read differently.
  ): Promise<{
    id: string;
    code: string;
    nameEn: string;
    category: InsuranceLineCategory;
  }> {
    const wanted = typed.trim().toLowerCase();
    const catalogue = await this.lines.listStandard();
    const match = catalogue.find(
      (l) =>
        l.code.toLowerCase() === wanted ||
        l.nameEn.trim().toLowerCase() === wanted ||
        // Arabic is the platform's PRIMARY language, so the Arabic name is an ordinary way to
        // name a line rather than a fallback. `toLowerCase` is a no-op on Arabic and harmless:
        // the comparison is exact equality, so nothing here relies on case or orthographic
        // folding.
        l.nameAr.trim().toLowerCase() === wanted,
    );
    if (!match) {
      throw new UnprocessableEntityException(
        refusal(
          'COMMISSION_LINE_NOT_IN_CATALOGUE',
          `"${typed}" is not a line in the managed catalogue, so a commission agreement cannot be recorded against it — this table decides what the broker is paid, and a rate on a line nothing else can match is a rate that will never be applied. Send a catalogue code (e.g. PROPERTY_ALL_RISKS) or a catalogue name in either language, exactly; GET /insurance-lines lists all 32 with both names. An office's own added line is not yet supported here.`,
        ),
      );
    }
    return {
      id: match.id,
      code: match.code,
      nameEn: match.nameEn,
      category: match.category,
    };
  }

  async create(
    dto: CreateCommissionAgreementDto,
    // MODULE 0 ITEM (h) widened this from `actorId: string` to the full caller. The scope lives on
    // the caller's ROLES, so an id alone cannot answer the question — and the alternative, a second
    // lookup of the actor's roles inside this service, would be a second authorization read in a
    // module that has no business making one.
    actor: AuthenticatedUser,
  ): Promise<CommissionAgreementView> {
    if (!(await this.commission.insurerExists(dto.insurerId))) {
      throw new NotFoundException(`Insurer ${dto.insurerId} not found.`);
    }

    const rate = new Prisma.Decimal(dto.ratePercent);
    if (rate.lessThan(0) || rate.greaterThan(COMMISSION_MAX_RATE_PERCENT)) {
      throw new UnprocessableEntityException(
        refusal(
          'COMMISSION_RATE_OUT_OF_RANGE',
          `ratePercent (${rate.toFixed(2)}%) is outside 0..${COMMISSION_MAX_RATE_PERCENT}.`,
          { الأعلى: COMMISSION_MAX_RATE_PERCENT },
        ),
      );
    }

    const vatRate = new Prisma.Decimal(dto.vatRatePercent ?? '0');
    if (
      vatRate.lessThan(0) ||
      vatRate.greaterThan(COMMISSION_MAX_VAT_RATE_PERCENT)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'COMMISSION_VAT_RATE_OUT_OF_RANGE',
          `vatRatePercent (${vatRate.toFixed(2)}%) is outside 0..${COMMISSION_MAX_VAT_RATE_PERCENT}.`,
          { الأعلى: COMMISSION_MAX_VAT_RATE_PERCENT },
        ),
      );
    }

    const effectiveFrom = this.parseEffectiveFrom(dto.effectiveFrom);
    const insuranceLine = dto.insuranceLine.trim();
    // Resolved BEFORE the open-window checks, so an unresolvable line is refused before anything
    // is superseded. The typed string is still what gets STORED — this resolves the identity, it
    // does not rewrite what the administrator wrote.
    const line = await this.resolveCatalogueLine(insuranceLine);

    /*
     * MODULE 0 ITEM (h) — the role scope, on the line this rate governs.
     *
     * A commission agreement decides what the broker is PAID for business in a line, so a role
     * scoped to one insurance type setting the rate for the other is the sharpest case the scope
     * exists for. `line` is the catalogue row resolved above, so the category is free here.
     *
     * FIRST, ahead of the open-window and effective-date checks, and that position was found by a
     * re-run rather than by reasoning: placed after them, a previous run's open agreement answered
     * 422 about a superseding date BEFORE the scope was consulted — so an officer who may not touch
     * the line at all was told about a date instead, and the spec that proves the refusal passed
     * once and then stopped. Refuse on the thing the caller cannot change by editing the request.
     *
     * THIS CHECK WAS ALSO MISSING FOR ONE BUILD and `no-unused-vars` is what said so: the import
     * landed and the call did not, which compiles cleanly and refuses nothing. The same lint rule
     * caught two unwired combined-duty act ids once before.
     */
    assertWithinRoleScope(
      actor,
      { category: line.category, lineId: line.id },
      'set a commission rate',
    );

    const open = await this.commission.findOpenAgreement(
      dto.insurerId,
      insuranceLine,
    );
    /*
     * MODULE 9 items 11 and 13 — a rate recorded late. The days before the first window have no rate, and the
     * policies issued in them wait for one: a window may be written for those days, up to where the first
     * begins. ⛔ Nothing recorded changes: a day that has a rate keeps it.
     */
    const first =
      open && open.effectiveFrom.getTime() > effectiveFrom.getTime()
        ? await this.commission.firstWindowOf(dto.insurerId, insuranceLine)
        : null;
    const until =
      first && first.getTime() > effectiveFrom.getTime() ? first : null;
    if (
      open &&
      !until &&
      open.effectiveFrom.getTime() > effectiveFrom.getTime()
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'COMMISSION_SUPERSEDING_RATE_TOO_EARLY',
          `The open agreement for this insurer / line took effect ${open.effectiveFrom
            .toISOString()
            .slice(
              0,
              10,
            )}; a superseding rate cannot take effect earlier than that.`,
        ),
      );
    }
    if (
      open &&
      open.effectiveFrom.getTime() === effectiveFrom.getTime() &&
      open.ratePercent.equals(rate) &&
      open.vatRatePercent.equals(vatRate)
    ) {
      // Idempotent re-post of the same open rate (commission AND VAT) — return
      // it, don't churn the window.
      const rows = await this.commission.findAgreements({
        insurerId: dto.insurerId,
        insuranceLine,
      });
      const existing = rows.find((r) => r.id === open.id);
      if (existing)
        return deriveAgreementView({
          ...existing,
          insurerName: insurerName(existing.insurer),
          insurerNameAr: resolveInsurerNamePair(existing.insurer).nameAr,
          insuranceLineAr: CommissionAgreementService.lineAr(existing),
        });
    }

    let created: AgreementWithInsurer;
    try {
      created = await this.commission.supersedeAndCreateAgreement({
        create: {
          insurerId: dto.insurerId,
          insuranceLine,
          insuranceLineId: line.id,
          ratePercent: rate,
          vatRatePercent: vatRate,
          effectiveFrom,
          ...(until ? { effectiveTo: until } : {}),
        },
        supersedeId: until ? null : (open?.id ?? null),
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException(
          `A commission agreement window for this insurer / line was opened concurrently — reload and retry.`,
        );
      }
      throw err;
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'CommissionAgreement',
      entityId: created.id,
      afterValue: agreementAuditSnapshot({
        agreementId: created.id,
        insurerId: created.insurerId,
        insuranceLine: created.insuranceLine,
        ratePercent: created.ratePercent,
        vatRatePercent: created.vatRatePercent,
        effectiveFrom: created.effectiveFrom,
        effectiveTo: created.effectiveTo,
        supersededAgreementId: until ? null : (open?.id ?? null),
      }),
    });
    if (open && !until) {
      await this.safeAudit({
        userId: actor.id,
        action: 'UPDATE',
        entityType: 'CommissionAgreement',
        entityId: open.id,
        afterValue: {
          agreementId: open.id,
          effectiveTo: effectiveFrom.toISOString(),
          supersededByAgreementId: created.id,
        },
      });
    }

    // Item 13 — the policies that waited for this rate get their commission now, each at the rate of its own day.
    for (const id of await this.settlements.policiesAwaitingRate(
      dto.insurerId,
    )) {
      await this.accrual.bringQuietly(id, actor.id);
    }

    return deriveAgreementView({
      ...created,
      insurerName: insurerName(created.insurer),
      insurerNameAr: resolveInsurerNamePair(created.insurer).nameAr,
      insuranceLineAr: CommissionAgreementService.lineAr(created),
    });
  }

  /**
   * 🔴 §3 FINDING 10 — the line's Arabic name, pulled off the relation the repository now selects.
   *
   * ⚠️ ONE HELPER AND NOT THREE EXPRESSIONS. `deriveAgreementView` is called from three places
   * here, and the compiler named all three the moment the field became required — which is the
   * point of making it required. Three copies of `?? null` would be three chances to disagree
   * about what an unmapped line renders as.
   */
  private static lineAr(row: {
    insuranceLine_managed?: { nameAr: string } | null;
  }): string | null {
    return row.insuranceLine_managed?.nameAr ?? null;
  }

  async list(
    query: ListCommissionAgreementsQueryDto,
  ): Promise<CommissionAgreementView[]> {
    const rows = await this.commission.findAgreements({
      insurerId: query.insurerId,
      insuranceLine: query.insuranceLine,
    });
    return rows.map((r) =>
      deriveAgreementView({
        ...r,
        insurerName: insurerName(r.insurer),
        insurerNameAr: resolveInsurerNamePair(r.insurer).nameAr,
        insuranceLineAr: CommissionAgreementService.lineAr(r),
      }),
    );
  }

  listInsurers(): Promise<{ id: string; name: string }[]> {
    return this.commission.listInsurers();
  }

  /** `YYYY-MM-DD` → a UTC-midnight instant. Only rejects a string that is not
   * a real calendar date; future dates are allowed (a scheduled rate change).
   * An omitted date defaults to **today at UTC midnight** (not `new Date()`)
   * so the same-rate/same-date idempotency short-circuit — which compares
   * `getTime()` exactly — engages for the no-date double-submit too. */
  private parseEffectiveFrom(raw: string | undefined): Date {
    if (raw == null) {
      const now = new Date();
      return new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
      );
    }
    // A ROUND TRIP, not just a NaN check. The NaN check alone catches
    // `2026-13-01` and `2032-04-00`, and misses the one that matters:
    // `2026-02-30` parses cleanly to 2 MARCH. On this field that is not cosmetic
    // — `effectiveFrom` decides which agreement governs a policy, so an
    // administrator typing 30 February would silently set the date the broker's
    // commission rate starts applying from, and the stored record would show a
    // day she never entered. Found while fixing the same hole on the holiday
    // calendar (IMPROVEMENTS § 1.64).
    if (!isCalendarDate(raw)) {
      throw new UnprocessableEntityException(
        refusal(
          'COMMISSION_EFFECTIVE_FROM_NOT_A_DATE',
          `effectiveFrom ${raw} is not a valid calendar date.`,
        ),
      );
    }
    return new Date(`${raw}T00:00:00.000Z`);
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Commission-agreement audit (${input.action} ${input.entityType} ${input.entityId}) failed after the write committed: ${(err as Error).message}`,
      );
    }
  }
}
