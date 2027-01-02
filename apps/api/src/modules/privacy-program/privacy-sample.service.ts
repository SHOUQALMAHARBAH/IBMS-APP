import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  ApplicationKind,
  DataClassification,
  DataSharingChannel,
  DataTransferKind,
  PrivacyRoundResult,
  PrivacySampleKind,
  RfqSendChannel,
} from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { type Paginated, pageWindow } from '../../common/pagination';
import { insurerNamePair } from '../../repositories/insurer-identity';
import {
  PrivacyProgramRepository,
  type SampledApproval,
  type SampledForm,
  type SampledTransfer,
} from '../../repositories/privacy-program.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  addDays,
  addMonths,
  isoDay,
} from '../regulatory-returns/regulatory-returns.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { SlaTimerService } from '../sla/sla-timer.service';
import type { CheckSampleItemDto } from './dto/privacy-program.dto';
import {
  PRIVACY_SAMPLES,
  PRIVACY_SAMPLE_KINDS,
  SAMPLE_SIZE,
} from './privacy-program.config';

interface LineName {
  nameAr: string;
  nameEn: string;
}

/** What is said of a picked thing, so that the person checking knows which one it is. */
/** A file that is closed to the office is its number alone. */
export interface SampledCustomer {
  number: number;
  name: string | null;
}
export type SampledThing =
  | {
      type: 'FORM';
      id: string;
      number: string;
      name: string;
      applicationKind: ApplicationKind | null;
      line: LineName | null;
      customer: SampledCustomer | null;
      by: string | null;
      day: string;
    }
  | {
      type: 'TRANSFER';
      kind: DataTransferKind;
      channel: RfqSendChannel;
      insurerName: string;
      customer: SampledCustomer;
      by: string | null;
      day: string;
    }
  | {
      type: 'APPROVAL';
      description: string;
      classification: DataClassification;
      channel: DataSharingChannel;
      vendorName: string | null;
      by: string | null;
      day: string | null;
    };

export interface SampleItemView {
  id: string;
  thing: SampledThing | null;
  result: PrivacyRoundResult | null;
  note: string | null;
  checkedBy: string | null;
  checkedOn: string | null;
}

export interface SampleView {
  id: string;
  periodStart: string;
  periodEnd: string;
  outOf: number;
  items: SampleItemView[];
}

/** PRIV-SOP-01 step 8 and PRIV-SOP-06 step 8 — the system picks at random, a person checks each one. */
@Injectable()
export class PrivacySampleService {
  constructor(
    private readonly program: PrivacyProgramRepository,
    private readonly users: UserRepository,
    private readonly sla: SlaTimerService,
    private readonly audit: AuditService,
  ) {}

  async list(
    kind: PrivacySampleKind,
    page?: number,
  ): Promise<
    Paginated<SampleView> & {
      nextOn: string | null;
      hasPeriod: boolean;
      mayDraw: boolean;
      size: number;
      waiting: number;
      year: { clean: number; faults: number };
    }
  > {
    const window = pageWindow(page, 5);
    const today = todayInJordan();
    const [{ rows, total }, next, waiting, year] = await Promise.all([
      this.program.samples(kind, window),
      this.nextOn(kind),
      this.program.waiting(kind),
      this.program.checked(kind, addMonths(today, -12)),
    ]);
    const items = rows.flatMap((r) => r.items);
    const ids = (of: (string | null)[]) =>
      of.filter((id): id is string => id !== null);
    const { transfers, approvals } = await this.program.shares(
      ids(items.map((i) => i.dataTransferRecordId)),
      ids(items.map((i) => i.dataSharingApprovalId)),
    );
    const names = await this.users.displayNamesForUserIds([
      ...items.map((i) => i.checkedByUserId),
      ...items.map((i) => i.filledForm?.createdByUserId),
      ...transfers.map((t) => t.sentByUserId),
      ...approvals.map((a) => a.requestedByUserId),
    ]);
    const transferOf = new Map(transfers.map((t) => [t.id, t]));
    const approvalOf = new Map(approvals.map((a) => [a.id, a]));
    return {
      items: rows.map((row) => ({
        id: row.id,
        periodStart: isoDay(row.periodStart),
        periodEnd: isoDay(row.periodEnd),
        outOf: row.outOf,
        items: row.items.map((i) => ({
          id: i.id,
          thing: i.filledForm
            ? aboutForm(i.filledForm, names)
            : aboutShare(
                transferOf.get(i.dataTransferRecordId ?? ''),
                approvalOf.get(i.dataSharingApprovalId ?? ''),
                names,
              ),
          result: i.result,
          note: i.note,
          checkedBy: i.checkedByUserId
            ? (names.get(i.checkedByUserId) ?? null)
            : null,
          checkedOn: i.checkedAt ? isoDay(todayInJordan(i.checkedAt)) : null,
        })),
      })),
      total,
      page: window.page,
      pageSize: window.pageSize,
      nextOn: next.day ? isoDay(next.day) : null,
      hasPeriod: next.hasPeriod,
      mayDraw:
        next.hasPeriod &&
        (next.last === null || (next.day !== null && next.day <= today)),
      size: SAMPLE_SIZE,
      waiting,
      year,
    };
  }

  /** «اسحب العيّنة الآن». The first may be drawn on any day; after it, when its period has passed. */
  async drawNow(
    kind: PrivacySampleKind,
    actor: AuthenticatedUser,
  ): Promise<{ id: string; picked: number }> {
    const next = await this.nextOn(kind);
    if (!next.hasPeriod) {
      throw new UnprocessableEntityException(
        refusal(
          'PRIVACY_SAMPLE_HAS_NO_PERIOD',
          'The office has no duration for this sample. Enter it among the durations first.',
        ),
      );
    }
    if (next.last && next.day && next.day > todayInJordan()) {
      throw alreadyDrawn(isoDay(next.day));
    }
    const drawn = await this.draw(kind, next.last, actor.id);
    if (drawn === null) {
      const after = await this.nextOn(kind);
      throw alreadyDrawn(after.day ? isoDay(after.day) : '');
    }
    return drawn;
  }

  /** Every night, for one office: each sample whose period has passed since the last one. */
  async drawDue(systemUserId: string): Promise<number> {
    let drawn = 0;
    for (const kind of PRIVACY_SAMPLE_KINDS) {
      const next = await this.nextOn(kind);
      if (next.day === null || next.day > todayInJordan()) continue;
      if (await this.draw(kind, next.last, systemUserId)) drawn += 1;
    }
    return drawn;
  }

  countWaiting(): Promise<number> {
    return this.program.waiting();
  }

  async check(
    id: string,
    dto: CheckSampleItemDto,
    actor: AuthenticatedUser,
  ): Promise<{ id: string }> {
    if (!(await this.program.findItem(id))) {
      throw new NotFoundException('This was not found in a sample.');
    }
    if (dto.result === 'FAULT_FOUND' && !dto.note) {
      throw new UnprocessableEntityException(
        refusal(
          'PRIVACY_SAMPLE_FAULT_NEEDS_A_NOTE',
          'A fault was found: write what it is.',
        ),
      );
    }
    if (
      !(await this.program.check(id, {
        result: dto.result,
        note: dto.note ?? null,
        checkedByUserId: actor.id,
      }))
    ) {
      throw new ConflictException(
        refusal(
          'PRIVACY_SAMPLE_ITEM_ALREADY_CHECKED',
          'A colleague has already checked this one.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'PrivacySampleItem',
      entityId: id,
      afterValue: { result: dto.result },
    });
    return { id };
  }

  private async nextOn(kind: PrivacySampleKind) {
    const workflow = PRIVACY_SAMPLES[kind];
    const [next, last, since] = await Promise.all([
      this.sla.officeDuration(workflow),
      this.program.lastSample(kind),
      this.program.askedSince([workflow]),
    ]);
    const from = last?.periodEnd ?? todayInJordan(since.get(workflow));
    return {
      hasPeriod: next !== null,
      day: next ? todayInJordan(next(from)) : null,
      last,
    };
  }

  private async draw(
    kind: PrivacySampleKind,
    last: { periodEnd: Date; drawnAt: Date } | null,
    userId: string,
  ): Promise<{ id: string; picked: number } | null> {
    const today = todayInJordan();
    const since = (await this.program.askedSince([PRIVACY_SAMPLES[kind]])).get(
      PRIVACY_SAMPLES[kind],
    );
    const drawn = await this.program.draw({
      kind,
      periodStart: last
        ? addDays(last.periodEnd, 1)
        : todayInJordan(since ?? new Date()),
      periodEnd: today,
      from: await this.program.candidates(kind, last?.drawnAt ?? null),
      size: SAMPLE_SIZE,
    });
    if (drawn) {
      await this.audit.record({
        userId,
        action: 'CREATE',
        entityType: 'PrivacySample',
        entityId: drawn.id,
        afterValue: { kind, count: drawn.picked },
      });
    }
    return drawn;
  }
}

const aboutCustomer = (
  customer: SampledTransfer['customer'],
): SampledCustomer => ({
  number: customer.customerNumber,
  name:
    customer.blockedOn || customer.identityErasedAt ? null : customer.legalName,
});

function aboutForm(
  form: SampledForm,
  names: Map<string, string>,
): SampledThing {
  return {
    type: 'FORM',
    id: form.id,
    number: `${form.serialYear}/${form.serialNumber}`,
    name: form.form.name,
    applicationKind: form.applicationKind,
    line: form.officeInsuranceLine ?? form.insuranceLine,
    customer: form.customer && aboutCustomer(form.customer),
    by: names.get(form.createdByUserId) ?? null,
    day: isoDay(todayInJordan(form.createdAt)),
  };
}

function aboutShare(
  transfer: SampledTransfer | undefined,
  approval: SampledApproval | undefined,
  names: Map<string, string>,
): SampledThing | null {
  if (transfer) {
    const insurer = insurerNamePair(transfer.insurer);
    return {
      type: 'TRANSFER',
      kind: transfer.kind,
      channel: transfer.channel,
      insurerName: insurer.legalNameAr ?? insurer.legalName,
      customer: aboutCustomer(transfer.customer),
      by: names.get(transfer.sentByUserId) ?? null,
      day: isoDay(todayInJordan(transfer.sentAt)),
    };
  }
  if (approval) {
    return {
      type: 'APPROVAL',
      description: approval.description,
      classification: approval.classification,
      channel: approval.channel,
      vendorName: approval.vendor?.name ?? null,
      by: names.get(approval.requestedByUserId) ?? null,
      day: approval.decidedAt
        ? isoDay(todayInJordan(approval.decidedAt))
        : null,
    };
  }
  return null;
}

function alreadyDrawn(day: string): ConflictException {
  return new ConflictException(
    refusal(
      'PRIVACY_SAMPLE_ALREADY_DRAWN',
      `The sample of this period is drawn. The next one is on ${day}.`,
      { day },
    ),
  );
}
