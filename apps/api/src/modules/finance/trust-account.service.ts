import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import {
  compareMoney,
  formatMoney,
  MONEY_CURRENCY,
  quantizeMoney,
  subtractMoney,
  sumMoney,
} from '../../common/money.util';
import { pageWindow, type Paginated } from '../../common/pagination';
import type { ServedPaper } from '../../common/record-paper.util';
import { uploadedName } from '../../common/content-disposition.util';
import { resolveInsurerNamePair } from '../../repositories/insurer-identity';
import { DocumentRepository } from '../../repositories/document.repository';
import { STORED_FILE_MAX_BYTES } from '../../repositories/document.repository';
import { voucherNumberText } from '../../repositories/money-paper';
import {
  TrustAccountRepository,
  type DifferenceRow,
  type NewStatementLine,
  type VoucherRow,
} from '../../repositories/trust-account.repository';
import { inDinars } from '../../repositories/other-currency';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { PaperService } from '../paper/paper.service';
import { EncryptionService } from '../security/encryption.service';
import { positive } from './money-amount';
import { otherCurrencyView } from './other-currency.service';
import {
  isOfAmount,
  signedAmount,
  matchStatement,
  nearest,
  type NumberedPaper,
} from './bank-matching';
import type {
  CloseDifferenceDto,
  CloseTrustAccountDto,
  DifferencesQueryDto,
  LedgerQueryDto,
  MatchLineDto,
  OpenTrustAccountDto,
  CurrencyExchangeDto,
  OtherMovementDto,
  PartyLedgerQueryDto,
  TypedStatementLine,
  UploadStatementDto,
  VouchersQueryDto,
} from './dto/trust-account.dto';
import { moneyMovementAuditSnapshot } from './finance.config';
import { MoneySettingsService } from './money-settings.service';
import { calendarDay, DAY, isoDay, moneyDay } from './money-day';
import {
  MAX_STATEMENT_LINES,
  readStatementFile,
  statementFileKind,
  StatementRefused,
  type ReadStatementLine,
} from './statement-reader';

/** An IBAN: the country, two check digits, then the account. Jordan's are thirty characters. */
const IBAN = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/;
const JORDAN_IBAN_LENGTH = 30;

const CONTENT_TYPE = {
  EXCEL: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  TEXT: 'text/csv; charset=utf-8',
} as const;

/**
 * MODULE 8 part 1 and items 13 and 14 — the office's account for brokerage work (art. 15/ي): the bank
 * account itself, an account inside the ledger for every customer and every insurer, the numbered
 * papers, the bank's statements and what does not match them.
 */
@Injectable()
export class TrustAccountService {
  constructor(
    private readonly repo: TrustAccountRepository,
    private readonly documents: DocumentRepository,
    private readonly papers: PaperService,
    private readonly encryption: EncryptionService,
    private readonly settings: MoneySettingsService,
    private readonly audit: AuditService,
  ) {}

  /** The first screen: the accounts, the balance, and whose money it is. */
  async overview() {
    const [accounts, totals, currencies] = await Promise.all([
      this.repo.accounts(),
      this.repo.totals(),
      this.repo.currencies(),
    ]);
    const of = (holder: string) =>
      totals.holders.find((h) => h.holder === holder);
    const inside = sumMoney(totals.holders.map((h) => h.balance));
    const inDinarsNow = subtractMoney(
      totals.trustBalance,
      sumMoney(currencies.map((c) => c.dinars)),
    );
    return {
      accounts: accounts.map((a) => ({
        id: a.id,
        bankName: a.bankName,
        ibanLast4: a.ibanLast4,
        serves: a.serves,
        openedOn: isoDay(a.openedOn),
        closedOn: a.closedOn ? isoDay(a.closedOn) : null,
        recordedByName: a.recordedBy.fullName,
        statementCount: a._count.statements,
      })),
      trustBalance: formatMoney(totals.trustBalance),
      /** Each currency apart, and the dinars it was received for. Empty while the account holds dinars alone. */
      currencies:
        currencies.length === 0
          ? []
          : [
              {
                currency: MONEY_CURRENCY,
                amount: formatMoney(inDinarsNow),
                dinars: formatMoney(inDinarsNow),
              },
              ...currencies.map((c) => ({
                currency: c.currency,
                amount: formatMoney(c.amount),
                dinars: formatMoney(c.dinars),
              })),
            ],
      holders: (['CUSTOMER', 'INSURER', 'OFFICE'] as const).map((holder) => ({
        holder,
        balance: formatMoney(of(holder)?.balance ?? '0'),
        parties: of(holder)?.parties ?? 0,
        below: of(holder)?.below ?? 0,
      })),
      /** The accounts inside come to the trust balance. Worked out both ways, never assumed. */
      agrees: compareMoney(inside, totals.trustBalance) === 0,
    };
  }

  /**
   * Owner decision 252/3 — the bank turned some of a currency the trust account held into dinars. What it gave above or
   * below the dinars that currency was received for is a difference of exchange, on a movement of its own.
   */
  async exchange(dto: CurrencyExchangeDto, actor: AuthenticatedUser) {
    const written = await this.repo.exchange({
      series: dto.series,
      currency: dto.currency,
      currencyAmount: positive(dto.currencyAmount),
      dinars: positive(dto.dinars),
      occurredOn: moneyDay(dto.occurredOn),
      reference: dto.reference,
      recordedByUserId: actor.id,
    });
    if (written.outcome === 'no_account') {
      throw new UnprocessableEntityException(
        refusal(
          'TRUST_ACCOUNT_NOT_RECORDED',
          'No open trust account serves this type of insurance. Record it first.',
        ),
      );
    }
    if (written.outcome === 'more_than_held') {
      throw new UnprocessableEntityException(
        refusal(
          'CURRENCY_HELD_IS_LESS',
          `The trust account holds ${formatMoney(written.held)} ${dto.currency}.`,
          { الموجود: formatMoney(written.held) },
        ),
      );
    }
    if (written.outcome === 'looks_repeated') {
      throw new ConflictException(
        refusal(
          'CURRENCY_EXCHANGE_RECORDED',
          'An exchange with this reference is recorded already.',
        ),
      );
    }
    const { voucher, difference } = written;
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Voucher',
      entityId: voucher.id,
      afterValue: {
        purpose: voucher.purpose,
        currency: voucher.currency,
        currencyAmount: formatMoney(voucher.currencyAmount!),
        totalAmount: formatMoney(voucher.totalAmount),
        exchangeDifference: difference && formatMoney(difference),
      },
    });
    return {
      voucherId: voucher.id,
      voucherNumber: voucherNumberText(voucher),
      /** Above zero, gained; below it, lost; null where the bank gave exactly what it was received for. */
      exchangeDifference: difference && formatMoney(difference),
    };
  }

  async openAccount(dto: OpenTrustAccountDto, actor: AuthenticatedUser) {
    if (
      !IBAN.test(dto.iban) ||
      (dto.iban.startsWith('JO') && dto.iban.length !== JORDAN_IBAN_LENGTH)
    ) {
      throw new UnprocessableEntityException(
        refusal('IBAN_NOT_VALID', 'This is not an IBAN.'),
      );
    }
    const openedOn = moneyDay(dto.openedOn);
    const ibanEnc = await this.encryption.encrypt('pii', dto.iban, {
      userId: actor.id,
      entityType: 'TrustAccount',
      entityId: actor.id,
      field: 'iban',
    });
    let account: Awaited<ReturnType<TrustAccountRepository['createAccount']>>;
    try {
      account = await this.repo.createAccount({
        bankName: dto.bankName,
        ibanEnc,
        ibanLast4: dto.iban.slice(-4),
        openedOn,
        serves: dto.serves,
        recordedByUserId: actor.id,
      });
    } catch (err) {
      // One open account for each type of insurance: the database's own index says so.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          refusal(
            'TRUST_ACCOUNT_ALREADY_OPEN',
            'An open account already serves this type of insurance. Close it first.',
          ),
        );
      }
      throw err;
    }
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'TrustAccount',
      entityId: account.id,
      afterValue: { serves: account.serves, openedOn: dto.openedOn },
      isSensitiveDataAccess: true,
    });
    return this.overview();
  }

  async closeAccount(
    id: string,
    dto: CloseTrustAccountDto,
    actor: AuthenticatedUser,
  ) {
    const account = await this.repo.findAccount(id);
    if (!account) throw new NotFoundException('Trust account not found.');
    const closedOn = moneyDay(dto.closedOn);
    if (closedOn.getTime() < account.openedOn.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'TRUST_ACCOUNT_CLOSED_BEFORE_IT_OPENED',
          'An account is not closed before the day it was opened.',
        ),
      );
    }
    if (!(await this.repo.closeAccount(id, closedOn))) {
      throw new ConflictException(
        refusal(
          'TRUST_ACCOUNT_ALREADY_CLOSED',
          'This account is closed already.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'TrustAccount',
      entityId: id,
      beforeValue: { closedOn: null },
      afterValue: { closedOn: dto.closedOn },
    });
    return this.overview();
  }

  // --- the ledger -----------------------------------------------------------

  async ledger(query: LedgerQueryDto): Promise<Paginated<unknown>> {
    const window = pageWindow(query.page, query.pageSize);
    const { rows, total } = await this.repo.ledger({
      holder: query.holder,
      search: query.search,
      skip: window.skip,
      take: window.take,
    });
    return {
      items: rows.map((r) => ({
        partyId: r.partyId,
        name: r.name,
        nameAr: r.nameAr,
        balance: formatMoney(r.balance),
        below: r.balance.lessThan(0),
        movements: r.movements,
      })),
      total,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  /** One party's account inside the ledger: every movement, and what stood after it. */
  async party(query: PartyLedgerQueryDto) {
    if ((query.holder === 'OFFICE') !== (query.partyId === undefined)) {
      throw new NotFoundException('Name the party this account belongs to.');
    }
    const named =
      query.holder === 'OFFICE' || !query.partyId
        ? null
        : await this.repo.partyName(query.holder, query.partyId);
    if (query.holder !== 'OFFICE' && named === null) {
      throw new NotFoundException('There is no such account in the ledger.');
    }
    const rows = await this.repo.movementsOf(
      query.holder,
      query.partyId ?? null,
    );
    let balance = quantizeMoney('0');
    const movements = rows.map((m) => {
      const amount = m.amountInJod ?? m.amount;
      const into = m.toSide === 'TRUST_ACCOUNT';
      balance = into
        ? sumMoney([balance, amount])
        : subtractMoney(balance, amount);
      return {
        id: m.id,
        kind: m.kind,
        into,
        amount: formatMoney(amount),
        balanceAfter: formatMoney(balance),
        occurredOn: isoDay(m.voucher?.occurredOn ?? m.occurredAt),
        book: m.voucher?.book ?? null,
        series: m.voucher?.series ?? null,
        voucherNumber: m.voucher ? voucherNumberText(m.voucher) : null,
        reference: m.voucher?.reference ?? null,
        means: m.voucher?.means ?? null,
        policyNumber: m.policy?.policyNumber ?? null,
        instalmentSequence: m.instalment?.sequence ?? null,
        claimNumber: m.claim?.claimNumber ?? null,
        recordedByName: m.recordedBy?.fullName ?? null,
      };
    });
    const pair =
      named === null
        ? null
        : 'insurerMaster' in named
          ? resolveInsurerNamePair(named)
          : { name: named.legalName, nameAr: null };
    return {
      holder: query.holder,
      partyId: query.partyId ?? null,
      name: pair?.name ?? null,
      nameAr: pair?.nameAr ?? null,
      balance: formatMoney(balance),
      // The newest first, as every list; each row carries the balance after it.
      movements: movements.reverse(),
    };
  }

  /** Money of another purpose (art. 15/ك), or an insurer's own money coming and going back. */
  async recordOther(dto: OtherMovementDto, actor: AuthenticatedUser) {
    const amount = quantizeMoney(dto.amount);
    if (compareMoney(amount, '0') <= 0) {
      throw new UnprocessableEntityException(
        refusal(
          'COLLECTION_AMOUNT_NOT_POSITIVE',
          'amount must be greater than zero.',
        ),
      );
    }
    const occurredOn = moneyDay(dto.occurredOn);
    if (dto.insurerId && !(await this.repo.findInsurer(dto.insurerId))) {
      throw new NotFoundException('Insurer not found.');
    }
    const means = await this.settings.assertMeansUsable({
      means: dto.means,
      reference: dto.reference,
      meansParty: dto.meansParty,
      outgoing: !dto.into,
      fromInsurer: dto.into,
    });
    const written = await this.repo.recordOther({
      into: dto.into,
      insurerId: dto.insurerId ?? null,
      series: dto.series,
      amount,
      occurredOn,
      means,
      reference: dto.reference ?? null,
      meansParty: dto.meansParty ?? null,
      reason: dto.reason,
      anotherPayment: dto.anotherPayment ?? false,
      recordedByUserId: actor.id,
    });
    if (written.outcome === 'looks_repeated') {
      throw new ConflictException(
        refusal(
          'MONEY_LOOKS_REPEATED',
          'The same amount was recorded on the same day. Say it is another payment, or leave it.',
        ),
      );
    }
    if (written.outcome === 'no_account') {
      throw new UnprocessableEntityException(
        refusal(
          'TRUST_ACCOUNT_NOT_RECORDED',
          'No open trust account serves this type of insurance. Record it first.',
        ),
      );
    }
    if (written.outcome === 'more_than_held') {
      throw new UnprocessableEntityException(
        refusal(
          'TRUST_ACCOUNT_HOLDS_LESS',
          `The trust account holds ${formatMoney(written.held)} of it; the rest is other people's money.`,
          { الموجود: formatMoney(written.held) },
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'MoneyMovement',
      entityId: written.movement.id,
      afterValue: {
        ...moneyMovementAuditSnapshot(written.movement),
        reason: dto.reason,
      },
    });
    return {
      voucherId: written.voucher.id,
      voucherNumber: voucherNumberText(written.voucher),
    };
  }

  // --- the numbered papers --------------------------------------------------

  async vouchers(query: VouchersQueryDto) {
    const window = pageWindow(query.page, query.pageSize);
    const [{ rows, total }, books] = await Promise.all([
      this.repo.vouchers({
        book: query.book,
        series: query.series,
        year: query.year,
        skip: window.skip,
        take: window.take,
      }),
      this.repo.voucherBooks(),
    ]);
    return {
      items: rows.map((v) => voucherView(v)),
      total,
      page: window.page,
      pageSize: window.pageSize,
      books: books.map((b) => ({
        book: b.book,
        series: b.series,
        year: b.year,
        first: b.first,
        last: b.last,
        papers: b.papers,
        /** They keep their numbers, and their money is in no total. */
        cancelled: b.cancelled,
        total: formatMoney(b.total),
        /** Art. 17/أ/٧ — every number from one to the last has its paper. */
        whole: b.first === 1 && b.last === b.papers,
      })),
    };
  }

  // --- the bank's statements -------------------------------------------------

  /** What the file holds, before anything is kept: the screen shows it and the person confirms. */
  readStatement(file: Express.Multer.File | undefined) {
    const { lines } = this.linesIn(file);
    return {
      readable: lines !== null,
      lines: (lines ?? []).map((line) => ({
        lineNumber: line.lineNumber,
        bookedOn: line.bookedOn,
        amount: formatMoney(line.amount),
        reference: line.reference,
        description: line.description,
      })),
      total: formatMoney(sumMoney((lines ?? []).map((l) => l.amount))),
      from: lines?.map((l) => l.bookedOn).sort()[0] ?? null,
      to:
        lines
          ?.map((l) => l.bookedOn)
          .sort()
          .at(-1) ?? null,
    };
  }

  async uploadStatement(
    accountId: string,
    file: Express.Multer.File | undefined,
    dto: UploadStatementDto,
    actor: AuthenticatedUser,
  ) {
    const account = await this.repo.findAccount(accountId);
    if (!account) throw new NotFoundException('Trust account not found.');
    const from = calendarDay(dto.periodFrom);
    const to = moneyDay(dto.periodTo);
    if (to.getTime() < from.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'STATEMENT_PERIOD_OUT_OF_ORDER',
          'The last day of the statement comes after its first.',
        ),
      );
    }
    const {
      kind,
      lines: read,
      contentType,
      bytes,
      fileName,
    } = this.linesIn(file);
    const lines: NewStatementLine[] = (
      read ?? this.typedLines(dto.typedLines)
    ).map((line) => ({ ...line, bookedOn: calendarDay(line.bookedOn) }));
    if (lines.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'STATEMENT_LINES_NEEDED',
          'The lines of a PDF or a picture are not read: type them.',
        ),
      );
    }
    const outside = lines.find((l) => l.bookedOn < from || l.bookedOn > to);
    if (outside) {
      throw new UnprocessableEntityException(
        refusal(
          'STATEMENT_LINE_OUTSIDE_ITS_PERIOD',
          `Line ${outside.lineNumber} is dated outside the statement's days.`,
          { السطر: outside.lineNumber },
        ),
      );
    }
    const opening = quantizeMoney(dto.openingBalance);
    const closing = quantizeMoney(dto.closingBalance);
    const reached = sumMoney([opening, ...lines.map((l) => l.amount)]);
    if (compareMoney(reached, closing) !== 0) {
      throw new UnprocessableEntityException(
        refusal(
          'STATEMENT_DOES_NOT_ADD_UP',
          `The lines come from ${formatMoney(opening)} to ${formatMoney(reached)}, and the closing balance is ${formatMoney(closing)}.`,
          { المحسوب: formatMoney(reached), المكتوب: formatMoney(closing) },
        ),
      );
    }
    const crossing = await this.repo.statementCrossing({
      trustAccountId: accountId,
      from,
      to,
    });
    if (crossing) throw this.daysAlreadyKept(crossing);
    const sealed = await this.encryption.encryptBytes('pii', bytes, {
      userId: actor.id,
      entityType: 'Document',
      entityId: actor.id,
      field: 'trustAccountStatement',
    });
    const statement = await this.repo.createStatement({
      trustAccountId: accountId,
      periodFrom: from,
      periodTo: to,
      openingBalance: opening,
      closingBalance: closing,
      file: {
        fileName,
        contentType,
        bytes: sealed.bytes,
        encryptionKeyId: sealed.keyId,
      },
      lines,
      uploadedByUserId: actor.id,
    });
    if (statement === 'days_already_kept') {
      throw this.daysAlreadyKept({ periodFrom: from, periodTo: to });
    }
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'TrustAccountStatement',
      entityId: statement.id,
      afterValue: {
        trustAccountId: accountId,
        periodFrom: dto.periodFrom,
        periodTo: dto.periodTo,
        openingBalance: formatMoney(opening),
        closingBalance: formatMoney(closing),
        lineCount: lines.length,
        readFromFile: kind !== 'PAPER',
      },
    });
    // Matched at once: what does not match is on the screen the person lands on.
    await this.match(statement.id, actor);
    return this.statement(statement.id);
  }

  private daysAlreadyKept(kept: { periodFrom: Date; periodTo: Date }) {
    return new ConflictException(
      refusal(
        'STATEMENT_DAYS_ALREADY_KEPT',
        'A statement of this account already covers some of these days.',
        { من: isoDay(kept.periodFrom), إلى: isoDay(kept.periodTo) },
      ),
    );
  }

  async statements() {
    const rows = await this.repo.statements();
    return rows.map((s) => ({
      id: s.id,
      bankName: s.trustAccount.bankName,
      ibanLast4: s.trustAccount.ibanLast4,
      serves: s.trustAccount.serves,
      periodFrom: isoDay(s.periodFrom),
      periodTo: isoDay(s.periodTo),
      openingBalance: formatMoney(s.openingBalance),
      closingBalance: formatMoney(s.closingBalance),
      fileName: s.document.fileName,
      uploadedByName: s.uploadedBy.fullName,
      uploadedAt: s.createdAt.toISOString(),
      lineCount: s.lines.length,
      matchedCount: s.lines.filter((l) => l._count.matches > 0).length,
      openDifferences: s.lines.reduce((n, l) => n + l.differences.length, 0),
    }));
  }

  /** One statement, line by line, with the papers of its days the bank has not shown. */
  async statement(id: string) {
    const s = await this.repo.findStatement(id);
    if (!s) throw new NotFoundException('Statement not found.');
    const waiting = await this.repo.papersToMatch(
      s.trustAccount.id,
      s.periodTo,
    );
    const candidates = waiting.flatMap(bankPapers(s.periodTo));
    return {
      id: s.id,
      trustAccountId: s.trustAccount.id,
      bankName: s.trustAccount.bankName,
      ibanLast4: s.trustAccount.ibanLast4,
      serves: s.trustAccount.serves,
      periodFrom: isoDay(s.periodFrom),
      periodTo: isoDay(s.periodTo),
      openingBalance: formatMoney(s.openingBalance),
      closingBalance: formatMoney(s.closingBalance),
      fileName: s.document.fileName,
      uploadedByName: s.uploadedBy.fullName,
      uploadedAt: s.createdAt.toISOString(),
      lines: s.lines.map((line) => ({
        id: line.id,
        lineNumber: line.lineNumber,
        bookedOn: isoDay(line.bookedOn),
        amount: formatMoney(line.amount),
        reference: line.reference,
        description: line.description,
        papers: line.matches.map((m) => voucherView(m.voucher, m.isReturn)),
        difference:
          line.differences[0] === undefined
            ? null
            : differenceView(line.differences[0]),
        /** For a line nobody has matched: the papers it may be, the likeliest first. */
        candidates:
          line.matches.length > 0
            ? []
            : nearest(line, candidates)
                .slice(0, 20)
                .map((p) => voucherView(p.voucher, p.isReturn)),
      })),
      /** Written by the office, dated up to the statement's last day, and on no line of any statement. */
      notSeenByTheBank: candidates
        // A cheque that went and came back before the bank showed either takes nothing off the balance.
        .filter(
          (p) =>
            candidates.filter((q) => q.voucher.id === p.voucher.id).length ===
            1,
        )
        .map((p) => voucherView(p.voucher, p.isReturn)),
    };
  }

  async statementFile(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<ServedPaper> {
    const s = await this.repo.findStatement(id);
    return this.papers.openNamed(s?.document.id, actor.id);
  }

  /** Reads the unmatched lines again: a paper recorded since may explain one. */
  async match(statementId: string, actor: AuthenticatedUser) {
    const s = await this.repo.findStatement(statementId);
    if (!s) throw new NotFoundException('Statement not found.');
    const [lines, papers] = await Promise.all([
      this.repo.linesToMatch(statementId),
      this.repo.papersToMatch(s.trustAccount.id, s.periodTo),
    ]);
    const found = matchStatement(
      // ⛔ A line with an open difference is a person's to settle: nothing matches it in silence.
      lines.filter((l) => l.differences.length === 0),
      papers.flatMap(bankPapers(s.periodTo)),
    );
    const { matched, raised } = await this.repo.recordMatching({
      matches: found.matches.map((m) => ({
        lineId: m.lineId,
        papers: m.papers.map(bankSide),
      })),
      differences: found.differences,
      raisedByUserId: actor.id,
    });
    if (matched > 0 || raised > 0) {
      await this.audit.record({
        userId: actor.id,
        action: 'UPDATE',
        entityType: 'TrustAccountStatement',
        entityId: statementId,
        afterValue: { matchedLines: matched, differencesRaised: raised },
      });
    }
    return this.statement(statementId);
  }

  async matchLine(lineId: string, dto: MatchLineDto, actor: AuthenticatedUser) {
    const line = await this.repo.findLine(lineId);
    if (!line) throw new NotFoundException('Statement line not found.');
    const wanted = [...new Set(dto.voucherIds)];
    const papers = (
      await this.repo.papersToMatch(
        line.statement.trustAccountId,
        line.statement.periodTo,
      )
    )
      .flatMap(bankPapers(line.statement.periodTo))
      .filter(
        (p) =>
          wanted.includes(p.voucher.id) &&
          (p.book === 'RECEIPT') === line.amount.greaterThan(0),
      );
    if (line.matches.length > 0 || papers.length !== wanted.length) {
      throw new ConflictException(
        refusal(
          'STATEMENT_LINE_OR_PAPER_TAKEN',
          'This line, or a paper named for it, is matched already.',
        ),
      );
    }
    const ours =
      papers.length === 1 && isOfAmount(papers[0], line.amount)
        ? line.amount
        : sumMoney(papers.map(signedAmount));
    // Gross to gross, to the fils. Another amount is a difference and stays one.
    if (compareMoney(ours, line.amount) !== 0) {
      throw new UnprocessableEntityException(
        refusal(
          'STATEMENT_MATCH_AMOUNTS_DIFFER',
          `The papers named come to ${formatMoney(ours)} and the line is ${formatMoney(line.amount)}.`,
          { السندات: formatMoney(ours), السطر: formatMoney(line.amount) },
        ),
      );
    }
    if (line.differences.length > 0 && !dto.reason) {
      throw new UnprocessableEntityException(
        refusal(
          'DIFFERENCE_NEEDS_A_REASON',
          'A difference is open about this line: say why these papers are it.',
        ),
      );
    }
    const done = await this.repo.matchByHand({
      lineId,
      papers: papers.map(bankSide),
      closeReason: line.differences.length > 0 ? (dto.reason ?? null) : null,
      actorUserId: actor.id,
    });
    if (done === 'taken') {
      throw new ConflictException(
        refusal(
          'STATEMENT_LINE_OR_PAPER_TAKEN',
          'This line, or a paper named for it, is matched already.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'TrustStatementLine',
      entityId: lineId,
      afterValue: {
        statementId: line.statementId,
        voucherIds: wanted,
        ...(line.differences.length > 0
          ? { differenceId: line.differences[0].id, reason: dto.reason }
          : {}),
      },
    });
    return this.statement(line.statementId);
  }

  // --- differences -----------------------------------------------------------

  async differences(query: DifferencesQueryDto) {
    const window = pageWindow(query.page, query.pageSize);
    const { rows, total, open } = await this.repo.differences({
      open: query.state === undefined ? null : query.state === 'open',
      skip: window.skip,
      take: window.take,
    });
    const confirmed = await this.repo.confirmedAfterwards(
      rows.flatMap((d) => d.gateTransferAnswerId ?? []),
    );
    return {
      items: rows.map((d) => ({
        ...differenceView(d),
        insurerConfirmedLater:
          d.gateTransferAnswerId !== null &&
          confirmed.has(d.gateTransferAnswerId),
      })),
      total,
      openTotal: open,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  /** ⛔ The only way a difference ends without its papers: a person, and his written reason. */
  async closeDifference(
    id: string,
    dto: CloseDifferenceDto,
    actor: AuthenticatedUser,
  ) {
    const row = await this.repo.findDifference(id);
    if (!row) throw new NotFoundException('Difference not found.');
    if (!(await this.repo.closeDifference(id, actor.id, dto.reason))) {
      throw new ConflictException(
        refusal(
          'DIFFERENCE_ALREADY_CLOSED',
          'This difference is closed already.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'MoneyDifference',
      entityId: id,
      beforeValue: { closedAt: null },
      afterValue: {
        kind: row.kind,
        difference: formatMoney(row.difference),
        insurerId: row.insurerId,
        reason: dto.reason,
      },
    });
    const now = await this.repo.findDifference(id);
    return differenceView(now ?? row);
  }

  // --- helpers --------------------------------------------------------------

  private linesIn(file: Express.Multer.File | undefined): {
    kind: 'EXCEL' | 'PAPER' | 'TEXT';
    lines: ReadStatementLine[] | null;
    contentType: string;
    bytes: Buffer;
    fileName: string;
  } {
    if (!file || file.buffer.byteLength === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'UPLOAD_FILE_NOT_ATTACHED',
          'Attach the bank\'s file as a multipart field named "file".',
        ),
      );
    }
    if (file.buffer.byteLength > STORED_FILE_MAX_BYTES) {
      throw new UnprocessableEntityException(
        refusal(
          'RECORD_PAPER_TOO_LARGE',
          'The file is larger than 2 MB, which is the most a stored paper may be.',
        ),
      );
    }
    try {
      const kind = statementFileKind(file.buffer);
      return {
        kind,
        lines: readStatementFile(file.buffer),
        contentType:
          kind === 'PAPER' ? paperType(file.buffer) : CONTENT_TYPE[kind],
        bytes: file.buffer,
        fileName: uploadedName(file.originalname) || 'statement',
      };
    } catch (err) {
      if (err instanceof StatementRefused) {
        throw statementNotRead(err);
      }
      throw err;
    }
  }

  private typedLines(text: string | undefined): ReadStatementLine[] {
    if (text === undefined) return [];
    let given: unknown;
    try {
      given = JSON.parse(text);
    } catch {
      given = null;
    }
    if (!Array.isArray(given) || given.length > MAX_STATEMENT_LINES) {
      throw new UnprocessableEntityException(
        refusal(
          'STATEMENT_FILE_NOT_READABLE',
          'The typed lines are not a list.',
        ),
      );
    }
    return given.map((raw: unknown, i) => {
      const line = (raw ?? {}) as Partial<TypedStatementLine>;
      if (
        typeof line.bookedOn !== 'string' ||
        !DAY.test(line.bookedOn) ||
        typeof line.amount !== 'string' ||
        !/^-?\d{1,15}(\.\d{1,3})?$/.test(line.amount) ||
        quantizeMoney(line.amount).isZero()
      ) {
        throw new UnprocessableEntityException(
          refusal(
            'STATEMENT_LINE_NOT_READABLE',
            `Typed line ${i + 1} has no day or no amount.`,
            { السطر: i + 1 },
          ),
        );
      }
      const text = (value: unknown, max: number) =>
        typeof value === 'string' && value.trim() !== ''
          ? value.trim().slice(0, max)
          : null;
      return {
        lineNumber: i + 1,
        bookedOn: line.bookedOn,
        amount: quantizeMoney(line.amount),
        reference: text(line.reference, 120),
        description: text(line.description, 500),
      };
    });
  }
}

function paperType(file: Buffer): string {
  if (file[0] === 0x25) return 'application/pdf';
  return file[0] === 0x89 ? 'image/png' : 'image/jpeg';
}

/** A paper as a line of the bank may show it. */
type BankPaper = NumberedPaper & { voucher: VoucherRow; isReturn: boolean };
const bankSide = (p: BankPaper) => ({
  voucherId: p.voucher.id,
  isReturn: p.isReturn,
});

/** What the bank may still show of a paper up to a day: the movement itself, and the money back where its
 * cheque was returned. */
function bankPapers(until: Date) {
  return (voucher: VoucherRow): BankPaper[] => {
    const seen = (isReturn: boolean) =>
      voucher.statementMatches.some((m) => m.isReturn === isReturn);
    const { id, book, reference, insurerId, currencyAmount, exchangeRate } =
      voucher;
    // The bank shows what moved: its worth in dinars that day, or the amount itself in an account of that currency.
    const totalAmount =
      currencyAmount && exchangeRate && voucher.purpose !== 'CURRENCY_EXCHANGE'
        ? inDinars({ currencyAmount, exchangeRate })
        : voucher.totalAmount;
    const itself = {
      voucher,
      id,
      voucherId: id,
      book,
      totalAmount,
      currencyAmount,
      reference,
      insurerId,
    };
    const back = voucher.movements.at(0)?.occurredAt;
    return [
      ...(seen(false)
        ? []
        : [{ ...itself, occurredOn: voucher.occurredOn, isReturn: false }]),
      ...(back === undefined || back > until || seen(true)
        ? []
        : [
            {
              ...itself,
              id: `${id}:returned`,
              book: 'RECEIPT' as const,
              occurredOn: back,
              isReturn: true,
            },
          ]),
    ];
  };
}

export function voucherView(v: VoucherRow, isReturn = false) {
  const seen = v.statementMatches.find((m) => m.isReturn === isReturn);
  const insurer = v.insurer ? resolveInsurerNamePair(v.insurer) : null;
  return {
    id: v.id,
    book: v.book,
    series: v.series,
    number: voucherNumberText(v),
    purpose: v.purpose,
    occurredOn: isoDay(v.occurredOn),
    /** What it settled, in dinars; and what really moved, where that was another currency. */
    totalAmount: formatMoney(v.totalAmount),
    otherCurrency: otherCurrencyView(v),
    means: v.means,
    reference: v.reference,
    meansParty: v.meansParty,
    customerId: v.customer?.id ?? null,
    customerName: v.customer?.legalName ?? null,
    insurerName: insurer?.name ?? null,
    insurerNameAr: insurer?.nameAr ?? null,
    partnerName: v.partner?.name ?? null,
    otherPurposeReason: v.otherPurposeReason,
    recordedByName: v.recordedBy?.fullName ?? null,
    writtenForOldMovement: v.writtenForOldMovement,
    /** The day the bank's own statement shows it, where one was matched. */
    seenByTheBankOn: seen ? isoDay(seen.line.bookedOn) : null,
    /** The day the bank gave its money back, because the cheque it went by was returned. */
    returnedOn:
      v.movements[0] && !v.cancelledOn
        ? isoDay(v.movements[0].occurredAt)
        : null,
    /** Two people cancelled it: its number stays, and an opposite movement took its money back. */
    cancelledOn: v.cancelledOn && isoDay(v.cancelledOn),
    cancelReason:
      v.cancellations.find((c) => c.decision === 'APPROVED')?.reason ?? null,
    cancellationWaits: v.cancellations.some((c) => c.decision === null),
    /** This is the line of the money coming back, not the payment itself. */
    isReturn,
  };
}

export function differenceView(d: DifferenceRow) {
  const insurer = d.insurer ? resolveInsurerNamePair(d.insurer) : null;
  return {
    id: d.id,
    kind: d.kind,
    theirAmount: formatMoney(d.theirAmount),
    ourAmount: formatMoney(d.ourAmount),
    difference: formatMoney(d.difference),
    insurerName: insurer?.name ?? null,
    insurerNameAr: insurer?.nameAr ?? null,
    customerName: d.voucher?.customer?.legalName ?? null,
    voucherBook: d.voucher?.book ?? null,
    voucherSeries: d.voucher?.series ?? null,
    voucherNumber: d.voucher ? voucherNumberText(d.voucher) : null,
    statementId: d.statementLine?.statementId ?? null,
    statementLineNumber: d.statementLine?.lineNumber ?? null,
    bookedOn: d.statementLine ? isoDay(d.statementLine.bookedOn) : null,
    bankReference: d.statementLine?.reference ?? null,
    bankDescription: d.statementLine?.description ?? null,
    theirWords: d.theirWords,
    raisedAt: d.raisedAt.toISOString(),
    closedAt: d.closedAt?.toISOString() ?? null,
    closedByName: d.closedBy?.fullName ?? null,
    closeReason: d.closeReason,
  };
}

/** Why the bank's file was not read, with the line where the reader stopped. */
function statementNotRead(err: StatementRefused): UnprocessableEntityException {
  switch (err.code) {
    case 'STATEMENT_HEADINGS_NOT_FOUND':
      return new UnprocessableEntityException(
        refusal(
          'STATEMENT_HEADINGS_NOT_FOUND',
          'The file has no row of headings that names a day and an amount.',
        ),
      );
    case 'STATEMENT_LINE_NOT_READABLE':
      return new UnprocessableEntityException(
        refusal(
          'STATEMENT_LINE_NOT_READABLE',
          'A line of the file has a day or an amount that cannot be read.',
          { السطر: err.line ?? 0 },
        ),
      );
    case 'STATEMENT_HAS_NO_LINES':
      return new UnprocessableEntityException(
        refusal(
          'STATEMENT_HAS_NO_LINES',
          'The file has headings and no lines under them.',
        ),
      );
    default:
      return new UnprocessableEntityException(
        refusal(
          'STATEMENT_FILE_NOT_READABLE',
          "The bank's file could not be opened.",
        ),
      );
  }
}
