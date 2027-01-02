import type { Prisma } from '@ibms/db';
import { isDueForYearlyReview } from '../../common/yearly-review';
import { isoDay } from '../finance/money-day';

/**
 * Part 9.3 — Records of Processing Activities (backlog Part D §5.1,
 * Process #52). "An exportable register documenting every processing
 * activity, its data categories, purposes, recipients, and retention
 * period." `ropa.manage` (DPO-only) gates the whole surface — plain,
 * fully-mutable CRUD (unlike `PrivacyNotice`'s append-only versioning):
 * a RoPA register entry is a living description of an ongoing activity,
 * corrected/updated in place as the activity's own data categories or
 * recipients change, the `KnowledgeBaseArticle` mutability shape rather
 * than `PrivacyNotice`'s immutable-history one.
 *
 * `RopaEntry` carries no actor column (`createdByUserId`/`updatedByUserId`)
 * — the `AuditLogEntry` trail already records who wrote each row; adding a
 * redundant column the model doesn't have would be schema change beyond
 * what the checklist actually asks for.
 *
 * **"Exportable"** is the Excel file of `privacy-registers`, with the register's own columns.
 */
/** PRIV-STD-01, 6.1 — its three bases, and the two together as its own example names them. */
export const LEGAL_BASES = [
  'CONTRACT',
  'CONSENT',
  'LEGAL_OBLIGATION',
  'CONTRACT_AND_LEGAL_OBLIGATION',
] as const;
export type LegalBasis = (typeof LEGAL_BASES)[number];

export interface RopaEntryRow {
  ownerDepartment: {
    id: string;
    name: string | null;
    nameAr: string | null;
  } | null;
  subjectCategories: string[];
  legalBasis: string | null;
  crossBorderTransfer: boolean | null;
  securityControls: string | null;
  lastReviewedOn: Date | null;
  lastReviewedByUserId: string | null;
  id: string;
  processingActivity: string;
  categoriesOfData: string[];
  purpose: string;
  recipients: string[];
  retentionPeriodMonths: number | null;
  updatedAt: Date;
  createdAt: Date;
}

/** What a line is read with and does not hold itself. */
export interface RopaEntryNaming {
  serial: number;
  reviewedByName: string | null;
  today: Date;
}

export interface RopaEntryView {
  /** Its place in the register, by the day it was written. */
  serial: number;
  ownerDepartment: RopaEntryRow['ownerDepartment'];
  subjectCategories: string[];
  /** Null on a line written before the register asked for it. */
  legalBasis: LegalBasis | null;
  crossBorderTransfer: boolean | null;
  securityControls: string | null;
  lastReviewedOn: string | null;
  lastReviewedByName: string | null;
  reviewDue: boolean;
  id: string;
  processingActivity: string;
  categoriesOfData: string[];
  purpose: string;
  recipients: string[];
  retentionPeriodMonths: number | null;
  updatedAt: string;
  createdAt: string;
}

export function deriveRopaEntryView(
  row: RopaEntryRow,
  naming: RopaEntryNaming,
): RopaEntryView {
  return {
    serial: naming.serial,
    ownerDepartment: row.ownerDepartment,
    subjectCategories: row.subjectCategories,
    legalBasis: LEGAL_BASES.find((b) => b === row.legalBasis) ?? null,
    crossBorderTransfer: row.crossBorderTransfer,
    securityControls: row.securityControls,
    lastReviewedOn: row.lastReviewedOn && isoDay(row.lastReviewedOn),
    lastReviewedByName: naming.reviewedByName,
    reviewDue: isDueForYearlyReview(row.lastReviewedOn, naming.today),
    id: row.id,
    processingActivity: row.processingActivity,
    categoriesOfData: row.categoriesOfData,
    purpose: row.purpose,
    recipients: row.recipients,
    retentionPeriodMonths: row.retentionPeriodMonths,
    updatedAt: row.updatedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

export function ropaEntryAuditSnapshot(
  row: RopaEntryRow,
): Prisma.InputJsonObject {
  return {
    ropaEntryId: row.id,
    processingActivity: row.processingActivity,
    categoriesOfData: row.categoriesOfData,
    purpose: row.purpose,
    recipients: row.recipients,
    retentionPeriodMonths: row.retentionPeriodMonths,
    ownerDepartmentId: row.ownerDepartment?.id ?? null,
    legalBasis: row.legalBasis,
    crossBorderTransfer: row.crossBorderTransfer,
  };
}
