import { ConflictException } from '@nestjs/common';
import type { DataClassification, OfficeFormItem } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { needsReasonToOpen } from './field-grade.config';

/**
 * Whether the signed copy of this form may say something of the top grade. Its boxes count and not only
 * the answers kept here, because the print is filled by hand too; and a form kept as a paper names no
 * boxes, so it is taken at the strictest. A paper asked for beside the form is not written on it.
 */
export function mayHoldTopGrade(
  version: {
    paperOnly: boolean;
    items: readonly Pick<OfficeFormItem, 'kind' | 'hidden' | 'grade'>[];
  },
  answers: readonly { grade: DataClassification }[] = [],
): boolean {
  return (
    version.paperOnly ||
    answers.some((a) => needsReasonToOpen(a.grade)) ||
    version.items.some(
      (i) =>
        !i.hidden &&
        i.kind !== 'ATTACHMENT' &&
        i.grade !== null &&
        needsReasonToOpen(i.grade),
    )
  );
}

/** What is stored of a paper is protected at the highest level it may hold. */
export const gradeOfSignedCopy = (
  ...of: Parameters<typeof mayHoldTopGrade>
): DataClassification =>
  mayHoldTopGrade(...of) ? 'HIGHLY_CONFIDENTIAL' : 'CONFIDENTIAL';

/** The one copy of a form kept as a paper that says anything: the blank is never handed over in its place. */
export function signedCopyToSend(form: {
  signedDocumentId: string | null;
}): string {
  if (form.signedDocumentId !== null) return form.signedDocumentId;
  throw new ConflictException(
    refusal(
      'APPLICATION_HAS_NO_SIGNED_COPY',
      'This form is a paper filled by hand: its signed copy is filed first, and then handed over.',
    ),
  );
}
