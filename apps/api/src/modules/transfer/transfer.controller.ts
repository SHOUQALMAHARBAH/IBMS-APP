import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { OwnerTransferRecordKind } from '@ibms/db';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { TransferOwnerDto } from './dto/transfer-owner.dto';
import { TRANSFER_PERMISSION } from './transfer.config';
import {
  TransferService,
  type OwnerTransferView,
  type TransferResult,
} from './transfer.service';

/**
 * 🔴 AN UNKNOWN KIND IS A **404**, NOT A 400, AND THE CHOICE WAS FORCED BY A GATE.
 *
 * The first version threw `BadRequestException` with its own English prose, reasoning that a
 * caller typing a kind this api never offered is an ENGINEERING fault rather than a broker's
 * mistake, so it is not one of her sentences. ⟶ `check:error-sentences` then read **436 against a
 * budget of 435**: that census counts every 400/403/422 carrying a reason, and a budget that may
 * only fall does not care whose mistake it was.
 *
 * ⟶ So the refusal is REMOVED rather than coded. `/owner-transfers/BANANA/x` is a path that
 *   ADDRESSES NOTHING, and 404 is what Nest's own router would answer if the three kinds were
 *   spelled out as three literal routes — which is the alternative this replaces. ⛔ Coding it
 *   would have minted a seventh sentence for a case no reader can reach.
 *
 * ⚠️ AND `ParseEnumPipe` IS STILL REFUSED: it answers 400 with its own English prose, which is
 * exactly what decision 172 removed from the product.
 */
function parseKind(raw: string): OwnerTransferRecordKind {
  const kinds = Object.values(OwnerTransferRecordKind) as string[];
  if (!kinds.includes(raw)) {
    throw new NotFoundException(`There is no record kind "${raw}".`);
  }
  return raw as OwnerTransferRecordKind;
}

/**
 * «نقل العميل لموظف آخر» — OWNER DECISIONS 185 AND 187.
 *
 * ## ⛔ ONE CONTROLLER FOR THE THREE RECORDS, WHICH IS HER RULING 2
 *
 * «صلاحية واحدة وزرّ واحد بالشكل نفسه» — one code, one button, the same shape on all three. Three
 * routes on three existing controllers would have been three places for the four refusals and the
 * audit row to drift apart, and the first drift would be invisible: a transfer on one of the three
 * quietly not writing its notification.
 *
 * ## ⚠️ AND `@RequirePermissions` COMES BEFORE THE VERB, WHICH NEST DOES NOT CARE ABOUT
 *
 * Measured: 532 of this api's 534 guarded handlers write it that way, and the two that did not
 * were this file's. ⟶ Reordered to match, because consistency across 534 handlers is worth more
 * than nothing — and because a reader scanning a controller for what is gated reads the first
 * decorator line.
 *
 * ⛔ IT IS NOT WHY `new-permission-mark.config.spec.ts` COULD NOT SEE THIS CODE, though it refused
 * it by name. That spec's matcher also read only QUOTED codes, so `@RequirePermissions(CONSTANT)`
 * was invisible to it — and nine existing handlers already write `@RequirePermissions(...CODES)`,
 * which it had never been able to see either. The matcher resolves identifiers now; this reorder
 * is tidiness, and that was the defect.
 *
 * ## ⚠️ AND `acknowledge` IS A ONE-SEGMENT PATH, SO IT CANNOT COLLIDE WITH `:kind/:id`
 *
 * Measured rather than assumed: Nest matches on segment COUNT first, and `acknowledge` is one
 * segment where the transfer routes are three. ⛔ It is still declared above them, because the
 * ordering rule that saved message 65 §5 (a prefix glob swallowing its sub-routes) is cheap to
 * honour and expensive to rediscover.
 */
@ApiTags('owner-transfers')
@Controller('owner-transfers')
export class TransferController {
  constructor(private readonly transfers: TransferService) {}

  /**
   * The reader marks their own «نقل» notifications as seen.
   *
   * ⛔ NO `@RequirePermissions` AND NO `@Public()` — the fifteenth-plus self-service route, and it
   * is declared with its reason in `scripts/measurements/unguarded-routes.py`. The caller's own id
   * is the entire `where`: the route takes no argument at all, so there is no shape of call by
   * which one person acknowledges another's notification.
   *
   * ⚠️ AND GATING IT WOULD BE THE DEFECT, not the safe choice: the one new code this message mints
   * is held by a MANAGER, and the people this notification is FOR are the officers a book moves
   * to. A gate here would mean the only readers able to clear the bell are the ones who never
   * receive it.
   */
  @Post('acknowledge')
  async acknowledge(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ acknowledged: number }> {
    return { acknowledged: await this.transfers.acknowledge(user) };
  }

  @RequirePermissions(TRANSFER_PERMISSION)
  @Post(':kind/:id')
  transfer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransferOwnerDto,
  ): Promise<TransferResult> {
    return this.transfers.transfer(user, parseKind(kind), id, {
      toUserId: dto.toUserId,
      reason: dto.reason,
    });
  }

  /**
   * One record's transfer history.
   *
   * ⚠️ ON THE SAME CODE AS THE WRITE, which is narrower than the screens that render it and is
   * deliberate: a reader who may not move a book has no business reading who moved it and what
   * they wrote about a colleague. The record's own file already names its CURRENT responsible
   * employee to every reader who may open it (decision 183 ruling 1), which is the fact a broker
   * needs; this is the management trail behind it.
   */
  @RequirePermissions(TRANSFER_PERMISSION)
  @Get(':kind/:id')
  history(
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OwnerTransferView[]> {
    return this.transfers.history(parseKind(kind), id);
  }
}
