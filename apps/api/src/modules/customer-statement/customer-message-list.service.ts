import { workScope } from '../../common/work-cover';
import { Injectable } from '@nestjs/common';
import { pageWindow } from '../../common/pagination';
import { canReadAllCustomerOwners } from '../../common/rbac-visibility.util';
import { CustomerMessageListRepository } from '../../repositories/customer-message-list.repository';
import { UserRepository } from '../../repositories/user.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { ListCustomerMessagesQuery } from './dto/customer-statement.dto';

/** MODULE 17 item 7 — the one list of what the customers were sent. ⛔ What a message said is not in it. */
@Injectable()
export class CustomerMessageListService {
  constructor(
    private readonly rows: CustomerMessageListRepository,
    private readonly users: UserRepository,
  ) {}

  async list(query: ListCustomerMessagesQuery, actor: AuthenticatedUser) {
    const window = pageWindow(query.page, query.pageSize);
    const stage = query.stage ?? 'ALL';
    const { rows, counts } = await this.rows.list({
      stage,
      customerId: query.customerId,
      search: query.q?.trim() || undefined,
      ownerUserId: canReadAllCustomerOwners(actor)
        ? null
        : workScope(actor, 'customers'),
      now: new Date(),
      skip: window.skip,
      take: window.take,
    });
    const names = await this.users.displayNamesForUserIds(
      rows.flatMap((r) => r.byUserId ?? []),
    );
    return {
      items: rows.map(({ byUserId, customer, at, dayOnly, ...row }) => ({
        ...row,
        at: dayOnly ? at.toISOString().slice(0, 10) : at.toISOString(),
        byName: row.byName ?? (byUserId ? (names.get(byUserId) ?? null) : null),
        customer: {
          id: customer.id,
          name: customer.legalName,
          number: customer.customerNumber,
        },
      })),
      counts,
      total: counts[stage],
      page: window.page,
      pageSize: window.pageSize,
    };
  }
}
