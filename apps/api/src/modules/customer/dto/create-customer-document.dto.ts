import { IsIn, IsOptional, IsString, IsUUID, Length } from 'class-validator';
import { Transform } from 'class-transformer';
import type { CustomerPaperKind, DataClassification } from '@ibms/db';
import { trimIfString } from '../../../common/dto.util';
import { CUSTOMER_PAPER_KINDS } from '../customer-paper-kind';
import {
  REVEAL_REASON_MAX_LENGTH,
  REVEAL_REASON_MIN_LENGTH,
} from '../../security/reveal-reason';

/**
 * Process 3-4 — one paper of a customer: an identity card, a passport, a commercial register.
 *
 * `paperId` is the answer of `POST /papers`, where the file itself was sent. The category is fixed
 * to CUSTOMER_PAPER by the service; `kind` says which paper of the file it is (decision 241/6).
 *
 * Every form asks for the kind. It is absent only from a row an onboarding draft kept before the kind
 * existed: that paper is filed with none, opens as an identity paper, and is named from its row.
 */
export class CreateCustomerDocumentDto {
  @IsIn(['CONFIDENTIAL', 'HIGHLY_CONFIDENTIAL'] as const)
  classification!: Extract<
    DataClassification,
    'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL'
  >;

  @IsUUID()
  paperId!: string;

  @IsOptional()
  @IsIn(CUSTOMER_PAPER_KINDS)
  kind?: CustomerPaperKind;
}

/** What a paper filed before the kind existed is, said once by whoever captures the file. */
export class SayCustomerPaperKindDto {
  @IsIn(CUSTOMER_PAPER_KINDS)
  kind!: CustomerPaperKind;
}

/**
 * Opening an identity card or a passport: the written reason, in the body. ⛔ Never in the address,
 * which the api's log keeps.
 */
export class OpenIdentityPaperDto {
  @Transform(trimIfString)
  @IsString()
  @Length(REVEAL_REASON_MIN_LENGTH, REVEAL_REASON_MAX_LENGTH)
  reason!: string;
}
