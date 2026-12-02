import { IsIn } from 'class-validator';
import { LeadDisqualificationReason } from '@ibms/db';

/**
 * «سبب الاستبعاد» — owner decision 166, from a CLOSED list.
 *
 * ⛔ REQUIRED, with no `@IsOptional()`. The whole point of her ruling is that a lead cannot leave
 * the pipeline without saying why, and an optional field with a server-side check would put the
 * requirement in two places. Here it is decision 172's `VALIDATION_FAILED` with the field and the
 * rule, which is the mechanism that already exists and which the screen already renders as one of
 * her sentences.
 *
 * ⛔ AND NO FREE-TEXT «OTHER» NOTE. The mockup offers «أخرى» as one of the five and asks for
 * nothing more; adding a note box would be a new free-text capture point on a record that leaves
 * the pipeline, which is a decision rather than a convenience — and decision 166's own standing
 * principle is that names, addresses, notes and the article 15/d declaration stay free text and
 * everything else becomes a picklist.
 */
export class DisqualifyLeadDto {
  @IsIn(Object.values(LeadDisqualificationReason))
  reason!: LeadDisqualificationReason;
}
