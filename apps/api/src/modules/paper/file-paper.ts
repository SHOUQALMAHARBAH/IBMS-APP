import { UnprocessableEntityException } from '@nestjs/common';
import type {
  CustomerPaperKind,
  DataClassification,
  Document,
  DocumentCategory,
} from '@ibms/db';
import type { TenantTransactionClient } from '../../prisma/tenant-scope.extension';
import { refusal } from '../../common/domain-refusal-codes';
import { releaseUnsavedPaper } from '../../repositories/unsaved-paper.repository';

export function paperNotUsable(paperId: string): UnprocessableEntityException {
  return new UnprocessableEntityException(
    refusal(
      'PAPER_NOT_UPLOADED_OR_ALREADY_FILED',
      `Paper ${paperId} is not an uploaded paper of yours that is still waiting to be filed.`,
    ),
  );
}

/**
 * Gives an uploaded paper its place: the category, and the customer or policy it belongs to.
 *
 * One conditional write, so of two acts naming one paper only the first files it. Another
 * person's paper, another office's and one already filed all get the same answer.
 */
export async function filePaper(
  tx: TenantTransactionClient,
  input: {
    paperId: string;
    uploadedByUserId: string;
    category: DocumentCategory;
    classification: DataClassification;
    customerId?: string | null;
    policyId?: string | null;
    /** Only with the category CUSTOMER_PAPER. */
    customerPaperKind?: CustomerPaperKind;
    versionNumber?: number;
    previousVersionId?: string;
  },
): Promise<Document> {
  const { paperId, uploadedByUserId, ...place } = input;
  // Filed is saved (owner decision 241/5): the paper is no longer waiting, and no reminder follows it.
  if (
    (await releaseUnsavedPaper(tx, paperId, uploadedByUserId)) ===
    'deleted-by-the-rule'
  ) {
    throw paperNotUsable(paperId);
  }
  const { count } = await tx.document.updateMany({
    where: { id: paperId, uploadedByUserId, category: 'UNFILED_PAPER' },
    data: place,
  });
  if (count === 0) throw paperNotUsable(paperId);
  return tx.document.findUniqueOrThrow({ where: { id: paperId } });
}
