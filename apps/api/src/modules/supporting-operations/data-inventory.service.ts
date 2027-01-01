import { Injectable, NotFoundException } from '@nestjs/common';
import type { DataClassification } from '@ibms/db';
import { isDueForYearlyReview } from '../../common/yearly-review';
import {
  DataInventoryRepository,
  type DataSetRow,
} from '../../repositories/data-inventory.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import { isoDay } from '../finance/money-day';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import type {
  CreateDataSetDto,
  UpdateDataSetDto,
} from './dto/data-inventory.dto';

export interface DataSetView {
  id: string;
  /** Its place in the register. */
  serial: number;
  name: string;
  ownerDepartment: {
    id: string;
    name: string | null;
    nameAr: string | null;
  } | null;
  classification: DataClassification;
  storageLocation: string | null;
  approximateSize: string | null;
  lastReviewedOn: string | null;
  lastReviewedByName: string | null;
  reviewDue: boolean;
}

/** PRIV-SOP-02 step 9 and PRIV-STD-02, 6.6 — where each important set of data is kept, and whose it is. */
@Injectable()
export class DataInventoryService {
  constructor(
    private readonly sets: DataInventoryRepository,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<DataSetView[]> {
    const rows = await this.sets.list();
    const names = await this.users.displayNamesForUserIds(
      rows.map((r) => r.lastReviewedByUserId),
    );
    const today = todayInJordan();
    return rows.map((row, at) => ({
      id: row.id,
      serial: at + 1,
      name: row.name,
      ownerDepartment: row.ownerDepartment,
      classification: row.classification,
      storageLocation: row.storageLocation,
      approximateSize: row.approximateSize,
      lastReviewedOn: row.lastReviewedOn && isoDay(row.lastReviewedOn),
      lastReviewedByName: row.lastReviewedByUserId
        ? (names.get(row.lastReviewedByUserId) ?? null)
        : null,
      reviewDue: isDueForYearlyReview(row.lastReviewedOn, today),
    }));
  }

  async create(dto: CreateDataSetDto, userId: string): Promise<DataSetView> {
    await this.refuseUnknownDepartment(dto.ownerDepartmentId);
    const { id } = await this.sets.create({ ...dto, ownerUserId: userId });
    return this.written(id, 'CREATE', userId, Object.keys(dto));
  }

  async update(
    id: string,
    dto: UpdateDataSetDto,
    userId: string,
  ): Promise<DataSetView> {
    await this.load(id);
    await this.refuseUnknownDepartment(dto.ownerDepartmentId);
    await this.sets.update(id, { ...dto });
    return this.written(id, 'UPDATE', userId, Object.keys(dto));
  }

  /** Its owner says today that the line is right as it stands. */
  async review(id: string, userId: string): Promise<DataSetView> {
    await this.load(id);
    await this.sets.update(id, {
      lastReviewedOn: todayInJordan(),
      lastReviewedByUserId: userId,
    });
    return this.written(id, 'UPDATE', userId, ['lastReviewedOn']);
  }

  private async written(
    id: string,
    action: 'CREATE' | 'UPDATE',
    userId: string,
    changed: string[],
  ): Promise<DataSetView> {
    await this.audit.record({
      userId,
      action,
      entityType: 'InformationAsset',
      entityId: id,
      afterValue: { changed },
    });
    const view = (await this.list()).find((row) => row.id === id);
    if (!view) throw new NotFoundException('Data set not found');
    return view;
  }

  private async load(id: string): Promise<DataSetRow> {
    const row = await this.sets.find(id);
    if (!row) throw new NotFoundException('Data set not found');
    return row;
  }

  private async refuseUnknownDepartment(id?: string): Promise<void> {
    if (id && !(await this.sets.departmentExists(id)))
      throw new NotFoundException('Department not found');
  }
}
