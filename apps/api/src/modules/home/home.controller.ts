import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { HomeService } from './home.service';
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
}
