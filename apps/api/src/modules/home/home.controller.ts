import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { HomeService } from './home.service';
import type { HomeWorkKind } from './home.config';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * `GET /home` — what is waiting on this reader, what they may count, and what they may start.
 *
 * Owner decision 182 ruling 1. ⛔ DELIBERATELY NOT PERMISSION-GATED AT THE ROUTE, which is
 * `NotificationController`'s own rule and reason one surface over: a home screen that 403s for
 * most roles is not a home screen. The CONTENT is gated instead, source by source, on the
 * permission that guards each source's own screen — see `home.config.ts`.
 *
 * ⛔ AND NO NEW PERMISSION CODE EXISTS FOR IT. Owner message 65's standing rule for §4-§5: every
 * new read is guarded by the permission the record's own screen already needs. Every code named
 * in that config gates a shipped screen today.
 *
 * ⚠️ AND THE ANSWER CAN BE EMPTY ON EVERY LAYER. A reader whose office has granted their role
 * nothing (which decision 131 makes the ordinary starting state) gets `{ work: [], figures: [],
 * create: [], bookWide: [] }` — and the screen's own empty state is what speaks then, rather
 * than a page of controls that would all refuse.
 */
@ApiTags('home')
@Controller('home')
export class HomeController {
  constructor(private readonly home: HomeService) {}

  @Get()
  forUser(@CurrentUser() user: AuthenticatedUser) {
    return this.home.forUser(user);
  }

  /**
   * 🔴 THE RECORDS ONE WORK ROW COUNTED — WALK 2 ROWS 25 AND 35.
   *
   * ⛔ UNGATED AT THE ROUTE, for the same reason `GET /home` is and stated in this file's own
   * header: the CONTENT is gated source by source. `workRecords` re-resolves the row's own
   * permission, its act code and its ownership scope, and answers `[]` for a reader who has no
   * such row — which is what «you have no such row» means, and is not a refusal.
   *
   * ⚠️ `kind` IS VALIDATED BY LOOKUP, not by a pipe: `HOME_WORK_SOURCES.find` answers `undefined`
   * for anything that is not one of the sixteen, and the method returns `[]`. ⛔ A 400 would tell
   * an unauthenticated prober which kinds exist.
   */
  @Get('work/:kind/records')
  workRecords(
    @Param('kind') kind: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.home.workRecords(user, kind as HomeWorkKind);
  }
}
