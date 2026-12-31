import {
  NotFoundException,
  StreamableFile,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Response } from 'express';
import type { LegalValue } from '@ibms/db';
import { attachmentDisposition } from '../../common/content-disposition.util';
import type { ServedPaper } from '../../common/record-paper.util';
import { refusal } from '../../common/domain-refusal-codes';
import type { DocumentRepository } from '../../repositories/document.repository';
import { legalValueNameAr } from '../compliance-risk/legal-value-names.config';
import { REGISTER_TIME_ZONE } from '../customer-service/complaint-register.config';
import { dayFromIso } from './regulatory-returns.config';

/** Today's calendar day in Jordan, as midnight UTC of that day. */
export function todayInJordan(now: Date = new Date()): Date {
  const text = new Intl.DateTimeFormat('en-CA', {
    timeZone: REGISTER_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return dayFromIso(text);
}

/**
 * The two instants one Jordanian calendar day lies between. Found by asking the calendar, not
 * by adding a fixed offset: the day is whatever instants `todayInJordan` calls that day.
 */
export function jordanDayBounds(dayAtUtcMidnight: Date): {
  from: Date;
  to: Date;
} {
  const startOf = (target: Date): Date => {
    // Jordan is ahead of UTC, so its midnight falls on the previous UTC day: walk back from
    // UTC midnight in quarter hours until the calendar says the day before.
    let at = target.getTime();
    for (let step = 0; step < 24 * 4 + 1; step += 1) {
      const before = at - 15 * 60_000;
      if (todayInJordan(new Date(before)).getTime() < target.getTime()) break;
      at = before;
    }
    return new Date(at);
  };
  return {
    from: startOf(dayAtUtcMidnight),
    to: startOf(new Date(dayAtUtcMidnight.getTime() + 86_400_000)),
  };
}

export function streamed(
  stored: ServedPaper,
  response: Response,
): StreamableFile {
  response.set({
    'Content-Type': stored.contentType,
    'Content-Length': String(stored.byteSize),
    'Content-Disposition': attachmentDisposition(stored.fileName),
    'X-Content-Sha256': stored.sha256,
    'X-Content-Type-Options': 'nosniff',
  });
  return new StreamableFile(stored.bytes);
}

export function generated(
  file: { bytes: Buffer; contentType: string; fileName: string },
  response: Response,
): StreamableFile {
  response.set({
    'Content-Type': file.contentType,
    'Content-Length': String(file.bytes.byteLength),
    'Content-Disposition': attachmentDisposition(file.fileName),
    'X-Content-Type-Options': 'nosniff',
  });
  return new StreamableFile(file.bytes);
}

export async function servedPaper(
  documents: DocumentRepository,
  documentId: string | null,
): Promise<ServedPaper> {
  if (documentId === null) {
    throw new NotFoundException('No paper is stored on this record.');
  }
  const [document, stored] = await Promise.all([
    documents.findById(documentId),
    documents.findStoredContent(documentId),
  ]);
  if (document === null || stored === null) {
    throw new NotFoundException('No paper is stored on this record.');
  }
  return {
    contentType: stored.contentType,
    byteSize: stored.byteSize,
    sha256: stored.sha256,
    fileName: document.fileName,
    bytes: stored.bytes,
  };
}

/** A legal figure as a screen shows it: the number, its article, its Arabic name. */
export interface LegalFigure {
  code: string;
  nameAr: string;
  /** What it is counted in: a percentage is not read as a plain number. */
  kind: LegalValue['kind'];
  value: number;
  article: string | null;
  instrument: string | null;
}

export function legalFigure(row: LegalValue | null): LegalFigure | null {
  if (row === null || row.numericValue === null) return null;
  return {
    code: row.code,
    nameAr: legalValueNameAr(row.code, row.sourceArticle),
    kind: row.kind,
    value: row.numericValue.toNumber(),
    article: row.sourceArticle,
    instrument: row.sourceInstrument,
  };
}

/** A recorded date is a day that has come: nothing here records the future. */
export function notAfterToday(value: Date, today: Date): void {
  if (value.getTime() > today.getTime()) {
    throw new UnprocessableEntityException(
      refusal(
        'REGULATORY_DATE_IN_FUTURE',
        'This date has not come yet. Record what has already happened.',
      ),
    );
  }
}

export function yearInRange(year: number, today: Date): void {
  if (year < 2000 || year > today.getUTCFullYear() + 1) {
    throw new UnprocessableEntityException(
      refusal(
        'REGULATORY_YEAR_OUT_OF_RANGE',
        'Choose a year between 2000 and next year.',
      ),
    );
  }
}
