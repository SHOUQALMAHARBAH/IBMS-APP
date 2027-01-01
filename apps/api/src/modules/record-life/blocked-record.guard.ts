import {
  ConflictException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types';
import { refusal } from '../../common/domain-refusal-codes';
import { idsIn } from '../audit/audit-safe-value';
import { OrgContextService } from '../../common/org-context/org-context.service';
import { BlockedRecordRepository } from '../../repositories/blocked-record.repository';
import { REACHES_BLOCKED_RECORDS_KEY } from './reaches-blocked-records.decorator';
import { READS_A_RECORD_KEY } from './reads-a-record.decorator';

/**
 * MODULE 11 ITEM 4 — «المحجوب يُفتح فقط لمن يحمل الرمز، بسبب مكتوب».
 *
 * One guard for every route, by the ids it carries, and not a check in each service: a route written
 * next month is covered the day it is written. It asks one question of the database per request that
 * names a record, and nothing at all of a request that names none.
 *
 * A blocked file that somebody opened with a reason is READ by him, and by nobody else, until the day
 * ends. A list of daily work simply does not have him (`blocked-record-scope.ts`), unless its route
 * says why it must. It is not written on: whoever has new business with the customer records that he came back.
 */
@Injectable()
export class BlockedRecordGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly blocked: BlockedRecordRepository,
    private readonly org: OrgContextService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const allowed = this.reflector.getAllAndOverride<string | undefined>(
      REACHES_BLOCKED_RECORDS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    if (!request.user) return true;
    const reading =
      request.method === 'GET' ||
      request.method === 'HEAD' ||
      this.reflector.get<boolean | undefined>(
        READS_A_RECORD_KEY,
        context.getHandler(),
      ) === true;
    const listsHim = () => {
      if (reading && allowed === undefined) this.org.hideBlockedRecords();
      return true;
    };
    const ids = idsIn(request.params, request.query, topLevel(request.body));
    if (ids.length === 0) return listsHim();
    const files = await this.blocked.behind(ids);
    if (files.length === 0) return listsHim();

    const erased = files.find((f) => f.erased);
    if (erased && !reading) {
      throw new ConflictException(
        refusal(
          'CUSTOMER_IDENTITY_ERASED',
          `Customer number ${erased.customerNumber} had his identity erased. Nothing is written on that file again.`,
        ),
      );
    }
    if (allowed !== undefined) return true;
    if (!reading) {
      throw new ConflictException(
        refusal(
          'BLOCKED_RECORD_IS_NOT_CHANGED',
          `Customer number ${files[0].customerNumber} is blocked: his relationship ended. Record that he came back before writing on his file.`,
        ),
      );
    }
    for (const file of files) {
      if (await this.blocked.openedToday(file.customerId, request.user.id)) {
        continue;
      }
      throw new ConflictException(
        refusal(
          'RECORD_IS_BLOCKED',
          `Customer number ${file.customerNumber} is blocked: his relationship ended. The file is opened with a written reason, by whoever holds that permission.`,
        ),
      );
    }
    return true;
  }
}

/** A body's own ids. What is nested deeper is the service's to check: a list of a hundred rows is not. */
function topLevel(body: unknown): Record<string, unknown> {
  if (body === null || typeof body !== 'object' || Array.isArray(body))
    return {};
  return Object.fromEntries(
    Object.entries(body).filter(([, v]) => typeof v === 'string'),
  );
}
