import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ReferenceRowRepository,
  type ReferenceListRow,
} from '../../repositories/reference-row.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  referenceListOf,
  theSystemRestsOn,
  type ReferenceList,
} from './reference-list.config';

/**
 * Ledger ط١٧٥ — the provider stops a row of a reference list and starts it again. A stopped row is
 * offered by no list; a record that already holds it keeps it (`refuseStopped`).
 */
@Injectable()
export class ReferenceRowService {
  constructor(
    private readonly rows: ReferenceRowRepository,
    private readonly prisma: PrismaService,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  async list(slug: string) {
    const list = this.listOf(slug);
    return (await this.rows.rows(list)).map((row) => this.view(list, row));
  }

  async use(slug: string, id: string) {
    const list = this.listOf(slug);
    await this.find(list, id);
    return { records: await this.rows.useOf(list, id) };
  }

  async setStopped(
    slug: string,
    id: string,
    stop: boolean,
    actor: AuthenticatedUser,
  ) {
    const list = this.listOf(slug);
    await this.assertProvider(actor);
    const before = await this.find(list, id);
    if (stop && theSystemRestsOn(list, before.code)) {
      throw new UnprocessableEntityException(
        refusal(
          'REFERENCE_ROW_THE_SYSTEM_RESTS_ON',
          `${before.code} is read by the system itself and is never stopped.`,
        ),
      );
    }
    const person = await this.users.findById(actor.id);
    const changed = await this.rows.setState(
      list,
      id,
      stop ? { id: actor.id, name: person?.fullName ?? actor.email } : null,
    );
    if (!changed) {
      throw new ConflictException(
        stop
          ? refusal('REFERENCE_ROW_ALREADY_STOPPED', 'It is stopped already.')
          : refusal('REFERENCE_ROW_ALREADY_IN_USE', 'It is in use already.'),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: list,
      entityId: id,
      beforeValue: { isActive: stop },
      afterValue: { isActive: !stop },
    });
    return this.view(list, await this.find(list, id));
  }

  private listOf(slug: string): ReferenceList {
    const list = referenceListOf(slug);
    if (list === null) throw new NotFoundException('No such list.');
    return list;
  }

  private async find(list: ReferenceList, id: string) {
    const [row] = await this.rows.rows(list, id);
    if (row === undefined) throw new NotFoundException('No such row.');
    return row;
  }

  private view(list: ReferenceList, row: ReferenceListRow) {
    return {
      id: row.id,
      nameAr: row.nameAr,
      nameEn: row.nameEn,
      under: row.under,
      stopped: !row.isActive,
      stoppedAt: row.stoppedAt?.toISOString() ?? null,
      stoppedByName: row.stoppedByNameShown,
      neverStopped: theSystemRestsOn(list, row.code),
    };
  }

  /** The code is the provider's alone; this holds even if a role of an office were ever given it. */
  private async assertProvider(actor: AuthenticatedUser): Promise<void> {
    const caller = await this.prisma.client.organization.findUnique({
      where: { id: actor.organizationId },
      select: { type: true },
    });
    if (caller?.type === 'PROVIDER') return;
    throw new ForbiddenException(
      refusal(
        'PROVIDER_ONLY_ACT',
        'Only the platform provider stops a row of a list every office reads.',
      ),
    );
  }
}
