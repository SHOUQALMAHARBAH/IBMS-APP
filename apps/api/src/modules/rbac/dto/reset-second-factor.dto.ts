import { IsString, Length } from 'class-validator';
import { Transform } from 'class-transformer';

/*
 * ⚠️ `trimIfString` RATHER THAN A LOCAL ARROW, AND `eslint` IS WHY. The first draft wrote
 * `({ value }) => (typeof value === 'string' ? value.trim() : value)`, and
 * `@typescript-eslint/no-unsafe-return` refused it: `TransformFnParams.value` is `any`, so the
 * narrowed branch is fine and the fall-through RETURNS an `any`. ⟶ This repository already has the
 * helper every other DTO uses for exactly this, and reusing it is also one less place for the rule
 * to be re-argued.
 */
import { trimIfString } from '../../../common/dto.util';

/**
 * 🔴 WHY A SECOND-FACTOR RESET CARRIES A WRITTEN REASON — WALK FINDING S7.
 *
 * The owner's instruction for this row is three words long and each is a requirement: *«reason
 * required, audited, sessions revoked»*. The reason is what makes the trail answerable later —
 * «why did this account's authenticator disappear on the fourteenth» has an answer in the audit row
 * rather than in somebody's memory of a phone call.
 *
 * ## ⚠️ THE FLOOR IS TEN CHARACTERS, AND IT IS THE FLOOR THIS REPOSITORY ALREADY DECIDED
 *
 * Owner decision 188 ruling 1 settled the same question for a customer-owner transfer: the
 * ten-character floor *«stays as the engineer built it»*. ⟶ Reused rather than re-argued, and ⛔ not
 * raised: a floor long enough to force prose is a floor people satisfy with prose that says
 * nothing, and the shortest honest reason here — «فقد هاتفه» — is nine characters of Arabic.
 *
 * ⚠️ TRIMMED BEFORE IT IS MEASURED. Ten spaces is not a reason, and a validator that counts them is
 * one a reader beats by accident rather than on purpose.
 *
 * ⛔ AND IT IS NOT AN ENUM. A lost phone, a replaced phone, a stolen phone and «the authenticator
 * app was uninstalled while the office migrated» are four causes with four different follow-ups,
 * and a four-item picker would collapse them into whichever is nearest.
 */
export class ResetSecondFactorDto {
  @Transform(trimIfString)
  @IsString()
  @Length(10, 500)
  reason!: string;
}
