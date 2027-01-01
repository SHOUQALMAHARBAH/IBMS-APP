import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import {
  RopaEntryRepository,
  type RopaEntryWithOwner,
} from '../../repositories/ropa-entry.repository';
import { UserRepository } from '../../repositories/user.repository';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import {
  deriveRopaEntryView,
  ropaEntryAuditSnapshot,
  type RopaEntryView,
} from './ropa-entry.config';
import type { CreateRopaEntryDto } from './dto/create-ropa-entry.dto';
import type { UpdateRopaEntryDto } from './dto/update-ropa-entry.dto';

const DEFAULT_LIST_TAKE = 1000;

/** Records of Processing Activities (Part 9.3). `ropa.manage` (DPO-only)
 * gates the whole surface. */
@Injectable()
export class RopaEntryService {
  private readonly logger = new Logger(RopaEntryService.name);

  constructor(
    private readonly repo: RopaEntryRepository,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  async create(
    dto: CreateRopaEntryDto,
    actorUserId: string,
  ): Promise<RopaEntryView> {
    await this.refuseUnknownDepartment(dto.ownerDepartmentId);
    return this.written(
      await this.repo.create({ ...dto }),
      'CREATE',
      actorUserId,
    );
  }

  async get(id: string): Promise<RopaEntryView> {
    return this.view(await this.load(id));
  }

  async list(): Promise<RopaEntryView[]> {
    const rows = await this.repo.findMany(DEFAULT_LIST_TAKE);
    const names = await this.users.displayNamesForUserIds(
      rows.map((r) => r.lastReviewedByUserId),
    );
    const today = todayInJordan();
    return rows.map((row, at) =>
      deriveRopaEntryView(row, {
        serial: at + 1,
        reviewedByName: nameIn(names, row.lastReviewedByUserId),
        today,
      }),
    );
  }

  async update(
    id: string,
    dto: UpdateRopaEntryDto,
    actorUserId: string,
  ): Promise<RopaEntryView> {
    await this.load(id);
    await this.refuseUnknownDepartment(dto.ownerDepartmentId);
    return this.written(
      await this.repo.update(id, { ...dto }),
      'UPDATE',
      actorUserId,
    );
  }

  async review(id: string, actorUserId: string): Promise<RopaEntryView> {
    await this.load(id);
    return this.written(
      await this.repo.update(id, {
        lastReviewedOn: todayInJordan(),
        lastReviewedByUserId: actorUserId,
      }),
      'UPDATE',
      actorUserId,
    );
  }

  private async written(
    row: RopaEntryWithOwner,
    action: 'CREATE' | 'UPDATE',
    actorUserId: string,
  ): Promise<RopaEntryView> {
    await this.safeAudit({
      userId: actorUserId,
      action,
      entityType: 'RopaEntry',
      entityId: row.id,
      afterValue: ropaEntryAuditSnapshot(row),
    });
    return this.view(row);
  }

  private async view(row: RopaEntryWithOwner): Promise<RopaEntryView> {
    const names = await this.users.displayNamesForUserIds([
      row.lastReviewedByUserId,
    ]);
    return deriveRopaEntryView(row, {
      serial: await this.repo.placeOf(row),
      reviewedByName: nameIn(names, row.lastReviewedByUserId),
      today: todayInJordan(),
    });
  }

  private async load(id: string) {
    const row = await this.repo.findById(id);
    if (!row) {
      throw new NotFoundException(`RoPA entry ${id} not found.`);
    }
    return row;
  }

  private async refuseUnknownDepartment(id?: string): Promise<void> {
    if (id && !(await this.repo.departmentExists(id)))
      throw new NotFoundException('Department not found');
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `RopaEntry audit (${input.action} ${input.entityId}) failed after the write committed: ${(err as Error).message}`,
      );
    }
  }
}

const nameIn = (names: Map<string, string>, id: string | null) =>
  id ? (names.get(id) ?? null) : null;
