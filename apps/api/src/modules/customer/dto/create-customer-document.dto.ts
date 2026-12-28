import { IsIn, IsUUID } from 'class-validator';
import { DataClassification } from '@ibms/db';

/**
 * Process 3-4 — one paper of a customer: an identity card, a passport, a commercial register.
 *
 * `paperId` is the answer of `POST /papers`, where the file itself was sent. The category is fixed
 * to APPLICATION_PROPOSAL by the service: every paper of the customer's file is that one kind.
 */
export class CreateCustomerDocumentDto {
  @IsIn(['CONFIDENTIAL', 'HIGHLY_CONFIDENTIAL'] as const)
  classification!: Extract<
    DataClassification,
    'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL'
  >;

  @IsUUID()
  paperId!: string;
}
