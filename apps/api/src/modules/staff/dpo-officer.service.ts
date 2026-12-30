import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma, type DpoCondition } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import type { ServedPaper } from '../../common/record-paper.util';
import { DocumentRepository } from '../../repositories/document.repository';
import {
  StaffRepository,
  type OfficerRow,
} from '../../repositories/staff.repository';
import { AuditService } from '../audit/audit.service';
import { SlaTimerService } from '../sla/sla-timer.service';
import {
  notAfterToday,
  servedPaper,
  todayInJordan,
} from '../regulatory-returns/regulatory-shared';
import { dayFromIso } from '../regulatory-returns/regulatory-returns.config';
import type {
  EndOfficerDto,
  OfficerConditionDto,
  OfficerDto,
  UpdateOfficerDto,
} from './dto/staff.dto';
import { expiryState, hasEnded, isoDay } from './staff.config';
import {
  claimPapers,
  dayOrNull,
  inOrder,
  isoOrNull,
  safeAudit,
  storeStaffPaper,
  staffAlertDays,
} from './staff-shared';

const PAPERS = 'REGULATORY_RECORD_PAPER' as const;

/** The five conditions said at the Central Bank session, day two — in the paper's own order. */
export const DPO_CONDITIONS: readonly DpoCondition[] = [
  'JORDANIAN',
  'GOOD_CONDUCT',
  'KNOWLEDGE_OF_THE_FIELD',
  'NO_CONFLICTING_DUTIES',
  'REPORTS_TO_TOP_MANAGEMENT',
];

/** What the officer's record still lacks. Declared, never held. */
export type OfficerGap =
  | 'NO_OFFICER'
  | 'CONTACTS'
  | 'CONTRACT'
  | 'CONTRACT_ENDED'
  | 'UNIT_NOTICE'
  | 'CONDITIONS'
  | 'CONDITION_NOT_MET';

export function officerGaps(
  officer: OfficerRow | null,
  today: Date,
): OfficerGap[] {
  if (officer === null) return ['NO_OFFICER'];
  const gaps: OfficerGap[] = [];
  if (officer.phone === null && officer.email === null) gaps.push('CONTACTS');
  if (officer.placement === 'OUTSIDE') {
    if (
      officer.contractSignedOn === null ||
      officer.contractDocumentId === null
    ) {
      gaps.push('CONTRACT');
    }
    if (hasEnded(officer.contractEndsOn, today)) {
      gaps.push('CONTRACT_ENDED');
    }
  }
  if (
    officer.unitNotifiedOn === null ||
    officer.unitNoticeDocumentId === null
  ) {
    gaps.push('UNIT_NOTICE');
  }
  const latest = latestConditions(officer);
  if (latest.size < DPO_CONDITIONS.length) gaps.push('CONDITIONS');
  if ([...latest.values()].some((c) => !c.met)) gaps.push('CONDITION_NOT_MET');
  return gaps;
}

/** The newest row of each condition: a corrected one is a new row over the old. */
function latestConditions(officer: OfficerRow) {
  const latest = new Map<DpoCondition, OfficerRow['conditions'][number]>();
  for (const row of officer.conditions) {
    if (!latest.has(row.condition)) latest.set(row.condition, row);
  }
  return latest;
}

/**
 * MODULE 16 items 12 and 13 — the data-protection officer, inside the office or outside it.
 *
 * ⛔ AN OUTSIDE OFFICER IS A NAME AND PAPERS, NOT AN ACCOUNT: nothing here creates a user or
 * grants a code. Combining the officer with the office manager keeps its own declaration
 * (`duty-segregation`, decisions 167/2 and 179) exactly as built.
 */
@Injectable()
export class DpoOfficerService {
  private readonly logger = new Logger(DpoOfficerService.name);

  constructor(
    private readonly repo: StaffRepository,
    private readonly documents: DocumentRepository,
    private readonly audit: AuditService,
    private readonly durations: SlaTimerService,
  ) {}

  async view(now: Date = new Date()) {
    const today = todayInJordan(now);
    const officers = await this.repo.officers();
    const alertDays = await staffAlertDays(this.durations, now);
    const names = await this.repo.userNames(
      officers.flatMap((o) => [
        o.recordedByUserId,
        o.userId,
        ...o.conditions.map((c) => c.recordedByUserId),
      ]),
    );
    const show = (o: OfficerRow) => {
      const latest = latestConditions(o);
      return {
        id: o.id,
        placement: o.placement,
        fullName: o.fullName,
        phone: o.phone,
        email: o.email,
        address: o.address,
        startedOn: isoDay(o.startedOn),
        endedOn: isoOrNull(o.endedOn),
        // OWNER DECISION 242/5 — the account of an officer from inside the office, where linked.
        account:
          o.userId === null
            ? null
            : { userId: o.userId, name: names.get(o.userId) ?? null },
        contract: {
          signedOn: isoOrNull(o.contractSignedOn),
          endsOn: isoOrNull(o.contractEndsOn),
          expiry: expiryState(o.contractEndsOn, today, alertDays),
          documentId: o.contractDocumentId,
        },
        unitNotice: {
          on: isoOrNull(o.unitNotifiedOn),
          documentId: o.unitNoticeDocumentId,
        },
        conditions: DPO_CONDITIONS.map((condition) => {
          const row = latest.get(condition) ?? null;
          return {
            condition,
            met: row?.met ?? null,
            evidence: row?.evidence ?? null,
            documentId: row?.documentId ?? null,
            recordedByName:
              row === null ? null : (names.get(row.recordedByUserId) ?? null),
            recordedAt: row?.recordedAt.toISOString() ?? null,
          };
        }),
        recordedByName: names.get(o.recordedByUserId) ?? null,
        recordedAt: o.recordedAt.toISOString(),
        updatedAt: o.updatedAt.toISOString(),
      };
    };
    const serving = officers.find((o) => o.endedOn === null) ?? null;
    return {
      today: isoDay(today),
      serving: serving === null ? null : show(serving),
      gaps: officerGaps(serving, today),
      earlier: officers.filter((o) => o.endedOn !== null).map(show),
    };
  }

  /** OWNER DECISION 242/5 — the people an inside officer's account is chosen from. */
  accounts() {
    return this.repo.activeAccounts();
  }

  /**
   * OWNER DECISION 242/5 — the account is named only for an officer from INSIDE the office (the
   * database refuses another), and it is one of this office's own people who can sign in.
   */
  private async checkedAccount(dto: OfficerDto): Promise<string | null> {
    if (dto.userId === undefined) return null;
    if (dto.placement !== 'INSIDE') {
      throw new UnprocessableEntityException(
        refusal(
          'DPO_ACCOUNT_IS_FOR_AN_INSIDE_OFFICER',
          'An account is linked only to an officer from inside the office. An officer from outside signs on paper.',
        ),
      );
    }
    if (!(await this.repo.isActiveAccount(dto.userId))) {
      throw new UnprocessableEntityException(
        refusal(
          'DPO_ACCOUNT_NOT_FOUND',
          'The account chosen for the officer is not one of this office’s active accounts.',
        ),
      );
    }
    return dto.userId;
  }

  uploadPaper(file: Express.Multer.File | undefined, actorUserId: string) {
    return storeStaffPaper(this.repo, PAPERS, file, actorUserId);
  }

  private async find(id: string): Promise<OfficerRow> {
    const officer = await this.repo.findOfficer(id);
    if (officer === null) throw new NotFoundException('Officer not found');
    return officer;
  }

  async paper(
    id: string,
    documentId: string,
    actorUserId: string,
  ): Promise<ServedPaper> {
    const o = await this.find(id);
    if (
      ![
        o.contractDocumentId,
        o.unitNoticeDocumentId,
        ...o.conditions.map((c) => c.documentId),
      ].includes(documentId)
    ) {
      throw new NotFoundException('Paper not found');
    }
    const paper = await servedPaper(this.documents, documentId);
    await this.audit.record({
      userId: actorUserId,
      action: 'READ',
      entityType: 'DataProtectionOfficer',
      entityId: id,
      afterValue: { documentId },
    });
    return paper;
  }

  /** The dates and texts of the form, checked. Papers already on this record are kept as named. */
  private async checked(
    dto: OfficerDto,
    kept: (string | null)[],
    actorUserId: string,
    now: Date,
  ) {
    const today = todayInJordan(now);
    const startedOn = dayFromIso(dto.startedOn);
    const contractSignedOn = dayOrNull(dto.contractSignedOn);
    const contractEndsOn = dayOrNull(dto.contractEndsOn);
    const unitNotifiedOn = dayOrNull(dto.unitNotifiedOn);
    for (const on of [startedOn, contractSignedOn, unitNotifiedOn]) {
      if (on !== null) notAfterToday(on, today);
    }
    inOrder(contractSignedOn, contractEndsOn);
    const userId = await this.checkedAccount(dto);
    await claimPapers(
      this.repo,
      PAPERS,
      [dto.contractDocumentId, dto.unitNoticeDocumentId].filter(
        (id) => id === undefined || !kept.includes(id),
      ),
      actorUserId,
    );
    return {
      placement: dto.placement,
      fullName: dto.fullName,
      phone: dto.phone ?? null,
      email: dto.email ?? null,
      address: dto.address ?? null,
      startedOn,
      contractSignedOn,
      contractEndsOn,
      contractDocumentId: dto.contractDocumentId ?? null,
      unitNotifiedOn,
      unitNoticeDocumentId: dto.unitNoticeDocumentId ?? null,
      userId,
    };
  }

  async create(dto: OfficerDto, actorUserId: string, now: Date = new Date()) {
    const data = await this.checked(dto, [], actorUserId, now);
    const row = await this.repo
      .createOfficer({ ...data, recordedByUserId: actorUserId })
      .catch((err: unknown) => {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002'
        ) {
          throw new ConflictException(
            refusal(
              'DPO_ALREADY_SERVING',
              'An officer is already recorded as serving. End that record first, then record the new one.',
            ),
          );
        }
        throw err;
      });
    await safeAudit(this.audit, this.logger, {
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'DataProtectionOfficer',
      entityId: row.id,
      afterValue: {
        placement: dto.placement,
        startedOn: dto.startedOn,
        accountUserId: data.userId,
      },
    });
    return this.view(now);
  }

  private ended(): ConflictException {
    return new ConflictException(
      refusal(
        'DPO_RECORD_ENDED',
        'This officer’s record has ended and is kept as it was. Record the new officer.',
      ),
    );
  }

  /** The whole form is sent: an empty optional box is cleared, not kept. */
  async update(
    id: string,
    dto: UpdateOfficerDto,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    const before = await this.find(id);
    const data = await this.checked(
      dto,
      [before.contractDocumentId, before.unitNoticeDocumentId],
      actorUserId,
      now,
    );
    if (before.endedOn !== null) throw this.ended();
    if (
      !(await this.repo.updateServingOfficer(id, data, new Date(dto.openedAt)))
    ) {
      throw new ConflictException(
        refusal(
          'DPO_CHANGED_SINCE_OPENED',
          'A colleague changed this officer’s record after you opened it. Open it again before you save.',
        ),
      );
    }
    await safeAudit(this.audit, this.logger, {
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'DataProtectionOfficer',
      entityId: id,
      beforeValue: {
        placement: before.placement,
        contractSignedOn: isoOrNull(before.contractSignedOn),
        unitNotifiedOn: isoOrNull(before.unitNotifiedOn),
        accountUserId: before.userId,
      },
      afterValue: {
        placement: dto.placement,
        contractSignedOn: dto.contractSignedOn ?? null,
        unitNotifiedOn: dto.unitNotifiedOn ?? null,
        accountUserId: data.userId,
      },
    });
    return this.view(now);
  }

  async recordCondition(
    id: string,
    dto: OfficerConditionDto,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    const officer = await this.find(id);
    if (officer.endedOn !== null) throw this.ended();
    await claimPapers(this.repo, PAPERS, [dto.documentId], actorUserId);
    const row = await this.repo.createOfficerCondition({
      officerId: id,
      condition: dto.condition,
      met: dto.met,
      evidence: dto.evidence,
      documentId: dto.documentId ?? null,
      recordedByUserId: actorUserId,
    });
    await safeAudit(this.audit, this.logger, {
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'DataProtectionOfficerCondition',
      entityId: row.id,
      afterValue: { officerId: id, condition: dto.condition, met: dto.met },
    });
    return this.view(now);
  }

  async end(
    id: string,
    dto: EndOfficerDto,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    const officer = await this.find(id);
    const endedOn = dayFromIso(dto.endedOn);
    notAfterToday(endedOn, todayInJordan(now));
    inOrder(officer.startedOn, endedOn);
    if (!(await this.repo.updateServingOfficer(id, { endedOn }))) {
      throw this.ended();
    }
    await safeAudit(this.audit, this.logger, {
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'DataProtectionOfficer',
      entityId: id,
      afterValue: { endedOn: dto.endedOn },
    });
    return this.view(now);
  }
}
