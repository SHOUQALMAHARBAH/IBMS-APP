import {
  HttpException,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { InsuranceLineCategory } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { recordPaperFrom } from '../../common/record-paper.util';
import type {
  LineRow,
  StaffPaperCategory,
  StaffRepository,
} from '../../repositories/staff.repository';
import type { AuditService } from '../audit/audit.service';
import type { LegalValueRepository } from '../../repositories/legal-value.repository';
import {
  legalFigure,
  type LegalFigure,
} from '../regulatory-returns/regulatory-shared';
import { dayFromIso } from '../regulatory-returns/regulatory-returns.config';
import type { SlaTimerService } from '../sla/sla-timer.service';
import { lineKey, STAFF_EXPIRY_ALERT_WORKFLOW } from './staff.config';

export const dayOrNull = (iso: string | undefined): Date | null =>
  iso === undefined ? null : dayFromIso(iso);

export const isoOrNull = (value: Date | null): string | null =>
  value === null ? null : value.toISOString().slice(0, 10);

/** A line as the staff screens show it. */
export interface LineView {
  key: string;
  nameAr: string;
  nameEn: string;
  category: InsuranceLineCategory;
}

export function lineView(row: LineRow): LineView {
  const line = row.insuranceLine ?? row.officeInsuranceLine;
  if (line === null) {
    throw new Error('A line row names neither catalogue.');
  }
  return {
    key: lineKey(row),
    nameAr: line.nameAr,
    nameEn: line.nameEn,
    category: line.category,
  };
}

export function lineIds(key: string): {
  insuranceLineId: string | null;
  officeInsuranceLineId: string | null;
} {
  const id = key.slice(4);
  return key.startsWith('std:')
    ? { insuranceLineId: id, officeInsuranceLineId: null }
    : { insuranceLineId: null, officeInsuranceLineId: id };
}

/** The legal figures a screen reads, each as the register holds it today. */
export async function figuresInForce(
  legalValues: LegalValueRepository,
  codes: readonly string[],
  at: Date,
): Promise<Map<string, LegalFigure>> {
  const rows = await Promise.all(
    codes.map((code) => legalValues.findInForce(code, at)),
  );
  const figures = new Map<string, LegalFigure>();
  rows.forEach((row, i) => {
    const figure = legalFigure(row);
    if (figure !== null) figures.set(codes[i], figure);
  });
  return figures;
}

const DAY_MS = 86_400_000;

/**
 * How many days before an end date this office is told (owner decision 239).
 *
 * An office that switched the row off is told on the last day and after it, and no earlier: the
 * employee's file must still open, and a figure of our own would be a number nobody chose.
 */
export async function staffAlertDays(
  durations: SlaTimerService,
  now: Date,
): Promise<number> {
  try {
    const until = await durations.computeDueAt(
      STAFF_EXPIRY_ALERT_WORKFLOW,
      now,
    );
    return Math.round((until.getTime() - now.getTime()) / DAY_MS);
  } catch (err) {
    const answer = err instanceof HttpException ? err.getResponse() : null;
    if (
      typeof answer === 'object' &&
      answer !== null &&
      (answer as { code?: string }).code === 'SLA_POLICY_NOT_IN_FORCE'
    ) {
      return 0;
    }
    throw err;
  }
}

/** One paper, stored on its own; the record that follows names it by the id answered here. */
export async function storeStaffPaper(
  repo: StaffRepository,
  category: StaffPaperCategory,
  file: Express.Multer.File | undefined,
  actorUserId: string,
): Promise<{ documentId: string; fileName: string }> {
  const paper = recordPaperFrom(file, 'paper');
  if (paper === null) {
    throw new UnprocessableEntityException(
      refusal('STAFF_PAPER_FILE_REQUIRED', 'Choose the file of the paper.'),
    );
  }
  const stored = await repo.storePaper(category, paper, actorUserId);
  return { documentId: stored.id, fileName: stored.fileName };
}

/** Each id named was uploaded here by this person and is on no record yet. */
export async function claimPapers(
  repo: StaffRepository,
  category: StaffPaperCategory,
  ids: (string | undefined)[],
  actorUserId: string,
): Promise<void> {
  const named = ids.filter((id): id is string => id !== undefined);
  if (named.length === 0) return;
  const free = await repo.freePapers(category, named, actorUserId);
  if (
    new Set(named).size !== named.length ||
    named.some((id) => !free.has(id))
  ) {
    throw new UnprocessableEntityException(
      refusal(
        'STAFF_PAPER_NOT_YOURS_TO_ATTACH',
        'A paper named here was not uploaded for this record, or is already on another one.',
      ),
    );
  }
}

export function inOrder(from: Date | null, to: Date | null): void {
  if (from !== null && to !== null && to.getTime() < from.getTime()) {
    throw new UnprocessableEntityException(
      refusal(
        'STAFF_DATES_OUT_OF_ORDER',
        'The later date cannot come before the earlier one.',
      ),
    );
  }
}

export async function safeAudit(
  audit: AuditService,
  logger: Logger,
  input: Parameters<AuditService['record']>[0],
): Promise<void> {
  try {
    await audit.record(input);
  } catch (err) {
    logger.error(
      `Audit row for ${input.entityType} ${input.entityId} failed: ${(err as Error).message}`,
    );
  }
}
