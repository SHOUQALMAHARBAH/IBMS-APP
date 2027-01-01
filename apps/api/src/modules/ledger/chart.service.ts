import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import {
  buildPlainWorkbook,
  XLSX_CONTENT_TYPE,
} from '../../common/plain-workbook';
import {
  LedgerSetupRepository,
  type AccountRow,
} from '../../repositories/ledger-setup.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  ImportFileRefused,
  readPlainWorkbook,
} from '../customer/import/import-workbook.reader';
import {
  CHART_ROWS_MAX,
  chartProblems,
  chartRows,
  chartTemplate,
  parentsFirst,
} from './chart-import.config';
import type { SaveAccountDto } from './dto/ledger.dto';

/**
 * MODULE 14 item 1 — the office's own chart of accounts, typed or brought from Excel. ⛔ A new office has none:
 * nothing plants one, and nothing proposes one.
 */
@Injectable()
export class ChartService {
  constructor(
    private readonly repo: LedgerSetupRepository,
    private readonly audit: AuditService,
  ) {}

  async list() {
    const rows = await this.repo.accounts();
    return { items: treeOf(rows) };
  }

  async create(dto: SaveAccountDto, actor: AuthenticatedUser) {
    const rows = await this.repo.accounts();
    const parentId = dto.parentId ?? null;
    checkPlace(rows, { id: null, kind: dto.kind, parentId });
    const id = await this.unlessTaken(async () => {
      const row = await this.repo.createAccount(
        {
          code: dto.code,
          nameAr: dto.nameAr,
          nameEn: dto.nameEn ?? null,
          kind: dto.kind,
          parentId,
        },
        actor.id,
      );
      return row.id;
    });
    await this.record('CREATE', id, actor, { code: dto.code, kind: dto.kind });
    return this.one(id);
  }

  async update(id: string, dto: SaveAccountDto, actor: AuthenticatedUser) {
    const rows = await this.repo.accounts();
    const row = named(rows, id);
    const parentId = dto.parentId ?? null;
    const moves =
      dto.code !== row.code ||
      dto.kind !== row.kind ||
      parentId !== row.parentId;
    if (moves && row.inUse) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_ACCOUNT_IN_USE_KEEPS_ITS_PLACE',
          'This account has entries or a rule: only its names can change.',
        ),
      );
    }
    if (dto.kind !== row.kind && rows.some((r) => r.parentId === id)) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_ACCOUNT_HAS_ACCOUNTS_UNDER_IT',
          'There are accounts under this one.',
        ),
      );
    }
    if (moves) checkPlace(rows, { id, kind: dto.kind, parentId });
    await this.unlessTaken(() =>
      this.repo.updateAccount(id, {
        code: dto.code,
        nameAr: dto.nameAr,
        nameEn: dto.nameEn ?? null,
        kind: dto.kind,
        parentId,
      }),
    );
    await this.record('UPDATE', id, actor, { code: dto.code, kind: dto.kind });
    return this.one(id);
  }

  async retire(id: string, actor: AuthenticatedUser) {
    const rows = await this.repo.accounts();
    const row = named(rows, id);
    if (rows.some((r) => r.parentId === id && r.retiredAt === null)) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_ACCOUNT_HAS_ACCOUNTS_UNDER_IT',
          'There are accounts in force under this one. Retire them first.',
        ),
      );
    }
    if (row.namedByARule) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_ACCOUNT_A_RULE_NAMES_IT',
          'A posting rule still names this account. Point the rule to another account first.',
        ),
      );
    }
    await this.repo.updateAccount(id, { retiredAt: new Date() });
    await this.record('UPDATE', id, actor, { retired: true });
    return this.one(id);
  }

  async restore(id: string, actor: AuthenticatedUser) {
    const rows = await this.repo.accounts();
    const row = named(rows, id);
    if (rows.some((r) => r.id === row.parentId && r.retiredAt !== null)) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_ACCOUNT_PARENT_IS_RETIRED',
          'The account above this one is retired. Bring it back first.',
        ),
      );
    }
    await this.repo.updateAccount(id, { retiredAt: null });
    await this.record('UPDATE', id, actor, { retired: false });
    return this.one(id);
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const rows = await this.repo.accounts();
    const row = named(rows, id);
    if (rows.some((r) => r.parentId === id)) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_ACCOUNT_HAS_ACCOUNTS_UNDER_IT',
          'There are accounts under this one.',
        ),
      );
    }
    if (row.inUse) throw usedIsRetired();
    try {
      await this.repo.deleteAccount(id);
    } catch (err) {
      // Named by an entry between the two: the database keeps it.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2003'
      ) {
        throw usedIsRetired();
      }
      throw err;
    }
    await this.record('DELETE', id, actor, { code: row.code });
  }

  template() {
    return {
      bytes: buildPlainWorkbook([chartTemplate()], 'ACCOUNTS_TEMPLATE'),
      contentType: XLSX_CONTENT_TYPE,
      fileName: 'دليل-الحسابات.xlsx',
    };
  }

  /** All of the file or none of it: with one line refused nothing is added, and each says all that is wrong. */
  async import(
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
  ) {
    if (!file) {
      throw new UnprocessableEntityException(
        refusal('LEDGER_CHART_FILE_MISSING', 'Choose the Excel file.'),
      );
    }
    let rows: ReturnType<typeof chartRows>;
    try {
      rows = chartRows(readPlainWorkbook(file.buffer));
    } catch (err) {
      if (!(err instanceof ImportFileRefused)) throw err;
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_CHART_FILE_NOT_READABLE',
          `The file could not be read as an .xlsx workbook: ${err.code}.`,
        ),
      );
    }
    if (rows === null) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_CHART_HEADINGS_NOT_FOUND',
          'None of its sheets has the headings of the template.',
        ),
      );
    }
    if (rows.length === 0) {
      throw new UnprocessableEntityException(
        refusal('LEDGER_CHART_HAS_NO_ROWS', 'There are no accounts in it.'),
      );
    }
    if (rows.length > CHART_ROWS_MAX) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_CHART_HAS_TOO_MANY_ROWS',
          `One file holds ${CHART_ROWS_MAX} accounts at most.`,
          { الحد: CHART_ROWS_MAX },
        ),
      );
    }
    const known = (await this.repo.accounts()).map((a) => ({
      code: a.code,
      kind: a.kind,
      retired: a.retiredAt !== null,
      takesEntriesAlready: a.inUse,
    }));
    const problems = chartProblems(rows, known);
    if (problems.size > 0) {
      return {
        added: 0,
        read: rows.length,
        refused: rows
          .filter((r) => problems.has(r.line))
          .map((r) => ({
            line: r.line,
            code: r.code,
            name: r.nameAr,
            reasons: problems.get(r.line)!,
          })),
      };
    }
    const added = await this.unlessTaken(() =>
      this.repo.importAccounts(
        parentsFirst(rows).map((r) => ({
          code: r.code,
          nameAr: r.nameAr,
          nameEn: r.nameEn,
          kind: r.kind!,
          parentCode: r.parentCode,
        })),
        actor.id,
      ),
    );
    await this.record('CREATE', actor.organizationId, actor, {
      importedAccounts: added,
    });
    return { added, read: rows.length, refused: [] };
  }

  private async one(id: string) {
    return treeOf(await this.repo.accounts()).find((a) => a.id === id)!;
  }

  private async unlessTaken<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          refusal(
            'LEDGER_ACCOUNT_CODE_TAKEN',
            'Another account of the office has this number.',
          ),
        );
      }
      throw err;
    }
  }

  private record(
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    entityId: string,
    actor: AuthenticatedUser,
    afterValue: Prisma.InputJsonObject,
  ) {
    return this.audit.record({
      userId: actor.id,
      action,
      entityType: 'LedgerAccount',
      entityId,
      afterValue,
    });
  }
}

export interface AccountView {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string | null;
  kind: AccountRow['kind'];
  parentId: string | null;
  depth: number;
  /** It gathers the accounts under it and takes no entries of its own. */
  gathers: boolean;
  inUse: boolean;
  namedByARule: boolean;
  retiredOn: string | null;
}

/** Every account under the one it stands under, by its number. */
export function treeOf(rows: readonly AccountRow[]): AccountView[] {
  const under = new Map<string | null, AccountRow[]>();
  for (const r of rows) {
    under.set(r.parentId, [...(under.get(r.parentId) ?? []), r]);
  }
  const out: AccountView[] = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const r of under.get(parentId) ?? []) {
      out.push({
        id: r.id,
        code: r.code,
        nameAr: r.nameAr,
        nameEn: r.nameEn,
        kind: r.kind,
        parentId: r.parentId,
        depth,
        gathers: under.has(r.id),
        inUse: r.inUse,
        namedByARule: r.namedByARule,
        retiredOn: r.retiredAt?.toISOString() ?? null,
      });
      walk(r.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

const usedIsRetired = () =>
  new UnprocessableEntityException(
    refusal(
      'LEDGER_ACCOUNT_IN_USE_IS_RETIRED',
      'This account was used. It is retired and never deleted.',
    ),
  );

function named(rows: readonly AccountRow[], id: string): AccountRow {
  const row = rows.find((r) => r.id === id);
  if (!row) throw new NotFoundException('Account not found.');
  return row;
}

function checkPlace(
  rows: readonly AccountRow[],
  at: { id: string | null; kind: AccountRow['kind']; parentId: string | null },
): void {
  if (at.parentId === null) return;
  const parent = named(rows, at.parentId);
  if (parent.kind !== at.kind) {
    throw new UnprocessableEntityException(
      refusal(
        'LEDGER_ACCOUNT_PARENT_OF_ANOTHER_KIND',
        'An account is of the same kind as the one above it.',
      ),
    );
  }
  if (parent.retiredAt !== null) {
    throw new UnprocessableEntityException(
      refusal(
        'LEDGER_ACCOUNT_PARENT_IS_RETIRED',
        'The account above it is retired.',
      ),
    );
  }
  if (parent.inUse) {
    throw new UnprocessableEntityException(
      refusal(
        'LEDGER_ACCOUNT_PARENT_TAKES_ENTRIES',
        'The account above it has entries or a rule of its own, so nothing stands under it.',
      ),
    );
  }
  for (
    let up: AccountRow | undefined = parent;
    up;
    up = rows.find((r) => r.id === up.parentId)
  ) {
    if (up.id === at.id) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_ACCOUNT_UNDER_ITSELF',
          'An account does not stand under itself.',
        ),
      );
    }
  }
}
