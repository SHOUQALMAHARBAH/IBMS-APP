import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { StaffRepository } from '../../repositories/staff.repository';
import { AuditService } from '../audit/audit.service';
import type { JobTitleDto } from './dto/staff.dto';
import { safeAudit } from './staff-shared';

/**
 * MODULE 16 item 1 (decision 224/4) — «المسمّيات الوظيفية بكلمات المكتب». The office's own list;
 * the regulated capacity is another field and comes from the instrument.
 */
@Injectable()
export class JobTitleService {
  private readonly logger = new Logger(JobTitleService.name);

  constructor(
    private readonly repo: StaffRepository,
    private readonly audit: AuditService,
  ) {}

  async list() {
    const rows = await this.repo.jobTitles();
    return rows.map((row) => ({
      id: row.id,
      nameAr: row.nameAr,
      nameEn: row.nameEn,
      retired: row.retiredAt !== null,
      employees: row._count.employees,
    }));
  }

  private nameTaken(err: unknown): never {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      throw new ConflictException(
        refusal(
          'JOB_TITLE_ALREADY_EXISTS',
          'The office already has a job title with this name.',
        ),
      );
    }
    throw err;
  }

  async create(dto: JobTitleDto, actorUserId: string) {
    const row = await this.repo
      .createJobTitle({
        nameAr: dto.nameAr,
        nameEn: dto.nameEn ?? null,
        createdByUserId: actorUserId,
      })
      .catch((err: unknown) => this.nameTaken(err));
    await safeAudit(this.audit, this.logger, {
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'JobTitle',
      entityId: row.id,
      afterValue: { nameAr: row.nameAr, nameEn: row.nameEn },
    });
    return this.list();
  }

  async reword(id: string, dto: JobTitleDto, actorUserId: string) {
    const before = await this.repo.findJobTitle(id);
    if (before === null) throw new NotFoundException('Job title not found');
    await this.repo
      .rewordJobTitle(id, { nameAr: dto.nameAr, nameEn: dto.nameEn ?? null })
      .catch((err: unknown) => this.nameTaken(err));
    await safeAudit(this.audit, this.logger, {
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'JobTitle',
      entityId: id,
      beforeValue: { nameAr: before.nameAr, nameEn: before.nameEn },
      afterValue: { nameAr: dto.nameAr, nameEn: dto.nameEn ?? null },
    });
    return this.list();
  }

  async setRetired(id: string, retired: boolean, actorUserId: string) {
    if ((await this.repo.findJobTitle(id)) === null) {
      throw new NotFoundException('Job title not found');
    }
    const moved = await this.repo
      .setJobTitleRetired(id, retired)
      .catch((err: unknown) => this.nameTaken(err));
    if (moved) {
      await safeAudit(this.audit, this.logger, {
        userId: actorUserId,
        action: 'UPDATE',
        entityType: 'JobTitle',
        entityId: id,
        afterValue: { retired },
      });
    }
    return this.list();
  }
}
