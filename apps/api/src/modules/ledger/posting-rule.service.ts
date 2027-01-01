import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { LedgerAccount } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { pageWindow } from '../../common/pagination';
import { formatMoney } from '../../common/money.util';
import {
  LedgerPostingRepository,
  type WaitingMovement,
} from '../../repositories/ledger-posting.repository';
import {
  LedgerSetupRepository,
  type RuleRow,
} from '../../repositories/ledger-setup.repository';
import { StaffRepository } from '../../repositories/staff.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { SaveRuleDto, WaitingQueryDto } from './dto/ledger.dto';
import { isoDay } from '../finance/money-day';
import { LedgerPartiesService } from './ledger-parties.service';
import {
  isRuleKind,
  partsOf,
  RULE_KINDS,
  type LedgerPart,
  type WaitReason,
} from './posting.config';

export const accountRef = (
  a: Pick<LedgerAccount, 'id' | 'code' | 'nameAr' | 'nameEn'>,
) => ({ id: a.id, code: a.code, nameAr: a.nameAr, nameEn: a.nameEn });

/** MODULE 14 item 2 — each kind of movement mapped to its accounts once, and what waits because it is not. */
@Injectable()
export class PostingRuleService {
  constructor(
    private readonly setup: LedgerSetupRepository,
    private readonly posting: LedgerPostingRepository,
    private readonly parties: LedgerPartiesService,
    private readonly staff: StaffRepository,
    private readonly audit: AuditService,
  ) {}

  async list() {
    await this.posting.catchUp();
    const [rules, { waiting, noEntry }, posted] = await Promise.all([
      this.setup.rules(),
      this.posting.waiting(),
      this.setup.postedByKind(),
    ]);
    const names = await this.staff.userNames(rules.map((r) => r.setByUserId));
    const byPart = new Map(rules.map((r) => [`${r.eventKind}.${r.part}`, r]));
    const waitingFor = new Map<string, number>();
    for (const w of waiting) {
      for (const part of new Set(w.missing)) {
        waitingFor.set(part, (waitingFor.get(part) ?? 0) + 1);
      }
    }
    return {
      items: RULE_KINDS.map((eventKind) => ({
        eventKind,
        posted: posted.get(eventKind) ?? 0,
        parts: partsOf(eventKind).map((part) => {
          const rule = byPart.get(`${eventKind}.${part}`);
          return {
            part,
            waiting: waitingFor.get(`${eventKind}.${part}`) ?? 0,
            rule: rule
              ? ruleView(rule, names.get(rule.setByUserId) ?? null)
              : null,
          };
        }),
      })),
      waiting: waiting.length,
      noEntry,
    };
  }

  async save(
    eventKind: string,
    part: string,
    dto: SaveRuleDto,
    actor: AuthenticatedUser,
  ) {
    if (!isRuleKind(eventKind) || !partsOf(eventKind).includes(part)) {
      throw new NotFoundException('No movement of this kind has such a part.');
    }
    const posts = dto.noEntryReason === undefined;
    if (posts) {
      if (!dto.debitAccountId || !dto.creditAccountId) {
        throw new UnprocessableEntityException(
          refusal(
            'LEDGER_RULE_NEEDS_TWO_ACCOUNTS',
            'Choose both accounts, or say why nothing is posted for it.',
          ),
        );
      }
      if (dto.debitAccountId === dto.creditAccountId) {
        throw new UnprocessableEntityException(
          refusal(
            'LEDGER_RULE_NEEDS_TWO_DIFFERENT_ACCOUNTS',
            'An entry moves an amount from one account to another.',
          ),
        );
      }
      const accounts = await this.setup.accounts();
      for (const id of [dto.debitAccountId, dto.creditAccountId]) {
        const account = accounts.find((a) => a.id === id);
        if (!account) throw new NotFoundException('Account not found.');
        if (account.retiredAt || accounts.some((a) => a.parentId === id)) {
          throw new UnprocessableEntityException(
            refusal(
              'LEDGER_ACCOUNT_TAKES_NO_ENTRIES',
              'This account is retired, or it only gathers the accounts under it.',
              { الحساب: `${account.code} ${account.nameAr}` },
            ),
          );
        }
      }
    }
    const what = {
      debitAccountId: posts ? dto.debitAccountId! : null,
      creditAccountId: posts ? dto.creditAccountId! : null,
      noEntryReason: posts ? null : dto.noEntryReason!,
    };
    const { before, after } = await this.setup.saveRule({
      eventKind,
      part,
      ...what,
      setByUserId: actor.id,
    });
    await this.audit.record({
      userId: actor.id,
      action: before ? 'UPDATE' : 'CREATE',
      entityType: 'PostingRule',
      entityId: after.id,
      beforeValue: before
        ? {
            debitAccountId: before.debitAccountId,
            creditAccountId: before.creditAccountId,
          }
        : undefined,
      afterValue: { eventKind, part, ...what },
    });
    // What waited for this rule is posted now, not in the night.
    const posted = await this.posting.catchUp();
    return { posted };
  }

  /** «بلا حساب», the oldest first. */
  async waiting(query: WaitingQueryDto) {
    await this.posting.catchUp();
    const { waiting, noEntry } = await this.posting.waiting();
    const counts: Record<WaitReason, number> = {
      NO_RULE: 0,
      NO_RATE: 0,
      NO_YEAR: 0,
      ORIGINAL_WAITS: 0,
    };
    for (const w of waiting) counts[w.reason] += 1;
    const chosen = waiting.filter(
      (w) =>
        (!query.reason || w.reason === query.reason) &&
        (!query.missing || w.missing.includes(query.missing)),
    );
    const window = pageWindow(query.page, query.pageSize);
    const shown = chosen.slice(window.skip, window.skip + window.take);
    const parties = await this.parties.of(shown.map((w) => w.parts[0]));
    return {
      items: shown.map((w) => ({
        ...waitingView(w),
        ...parties(w.parts[0]),
      })),
      total: chosen.length,
      page: window.page,
      pageSize: window.pageSize,
      counts,
      noEntry,
    };
  }
}

/** The premium, its tax and its fees, as the invoice writes them; the database answers them by their names. */
function inPostingOrder(parts: readonly LedgerPart[]): LedgerPart[] {
  const at = (p: LedgerPart) =>
    isRuleKind(p.kind) ? partsOf(p.kind).indexOf(p.part) : 0;
  return [...parts].sort((a, b) => at(a) - at(b));
}

function waitingView(w: WaitingMovement) {
  const [first] = w.parts;
  return {
    id: `${first.kind}:${first.sourceId}`,
    eventKind: first.kind,
    series: first.series,
    occurredOn: isoDay(first.occurredOn),
    reason: w.reason,
    missing: w.missing,
    parts: inPostingOrder(w.parts).map((p) => ({
      part: p.part,
      amount: p.amount === null ? null : formatMoney(p.amount.abs()),
      currency: p.currency,
      foreignAmount:
        p.foreignAmount === null ? null : formatMoney(p.foreignAmount.abs()),
    })),
  };
}

function ruleView(r: RuleRow, setByName: string | null) {
  return {
    debit: r.debitAccount && accountRef(r.debitAccount),
    credit: r.creditAccount && accountRef(r.creditAccount),
    noEntryReason: r.noEntryReason,
    setAt: r.setAt.toISOString(),
    setByName,
  };
}
