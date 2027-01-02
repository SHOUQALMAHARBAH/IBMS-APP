import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { emptyStringToUndefined } from '../../../common/dto.util';

/**
 * `GET /opportunities` answers two questions, and which one depends on the scope given:
 *
 *   - `customerId` — every opportunity on that customer (unchanged; existing links keep working).
 *   - neither      — the book-wide list, filtered to what the caller may see
 *                    (`OpportunityService.list`).
 *
 * 🔴 OWNER DECISION 150 RULING 1 added the second. Before it, `customerId` was REQUIRED, so the
 * sidebar entry led to a screen with one sentence and nothing on it.
 *
 * `search`/`page`/`pageSize` are shaped exactly like `ListPoliciesQueryDto`'s — same
 * `emptyStringToUndefined` transform, same `Length(1, 200)` — so a reader who has learned one
 * list screen here has learned this one.
 */
export class ListOpportunitiesQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  customerId?: string;

  /** `emptyStringToUndefined` matters here: an empty search box must mean "no filter", not
   *  "search for an empty string". */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @Length(1, 200)
  search?: string;

  /** The responsible employee (decision 183). Read only for a caller who sees other people's customers. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  ownerUserId?: string;

  /** The book-wide list only. The customer-scoped branch is bounded by construction and returns
   *  everything it has. 0-based; out-of-range values are clamped — see `common/pagination.ts`. */
  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  page?: number;

  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  pageSize?: number;

  /**
   * 🔴 ONLY THE OPPORTUNITIES AN RFQ CAN BE RAISED FROM — walk finding P2.
   *
   * `/rfqs/new` with no `opportunityId` answered «لم تُحدَّد فرصة — افتح فرصة وأنشئ من هناك»,
   * so the placement officer's one home shortcut was a door that told him to use another one.
   * The screen offers the ready opportunities instead, and this is how it asks for them.
   *
   * ⚠️ A BOOLEAN RATHER THAN A STATUS LIST THE CALLER SUPPLIES. «Which statuses an RFQ can be
   * raised from» is the server's rule (`OPPORTUNITY_STATUSES_READY_FOR_RFQ`, read by
   * `rfq.service.ts` when it refuses one) — a caller-supplied list would be a second answer to
   * a question only one layer may answer.
   *
   * ⛔ `'false'` IS FALSE. `@IsBoolean()` on a query string would refuse `?readyForRfq=true`
   * outright (every query value is a string), and the obvious `Boolean(value)` makes the STRING
   * `'false'` true — which is how a filter ends up permanently on.
   */
  @IsOptional()
  @Transform(({ value }) =>
    value === undefined ? undefined : value === 'true',
  )
  @IsBoolean()
  readyForRfq?: boolean;
}
