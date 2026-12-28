import {
  ForbiddenException,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { CentralBankComplaintsContact } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { parseCalendarDate } from '../../common/calendar-date.util';
import { PrismaService } from '../../prisma/prisma.service';
import { CentralBankComplaintsContactRepository } from '../../repositories/central-bank-complaints-contact.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { registerDay } from './complaint-register.config';
import type { RecordCentralBankContactDto } from './dto/central-bank-complaints-contact.dto';

function toView(row: CentralBankComplaintsContact) {
  return {
    id: row.id,
    text: row.text,
    source: row.source,
    sourceDate: row.sourceDate.toISOString().slice(0, 10),
    recordedByNameShown: row.recordedByNameShown,
    recordedAt: row.recordedAt.toISOString(),
  };
}

/**
 * OWNER DECISION 236 (M12/4) — «خانة واحدة عند المزوّد لجهة شكاوى البنك المركزي، مع مصدرها
 * وتاريخها. وما دامت فارغة لا يُطبَع شيء».
 *
 * ⛔ Nothing in this repository writes a value: no seed and no default.
 */
@Injectable()
export class CentralBankComplaintsContactService {
  private readonly logger = new Logger(
    CentralBankComplaintsContactService.name,
  );

  constructor(
    private readonly rows: CentralBankComplaintsContactRepository,
    private readonly prisma: PrismaService,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  /** The one in force first, then what stood before it. */
  async view() {
    const rows = (await this.rows.history()).map(toView);
    return { current: rows[0] ?? null, history: rows };
  }

  async record(dto: RecordCentralBankContactDto, actor: AuthenticatedUser) {
    const caller = await this.prisma.client.organization.findUnique({
      where: { id: actor.organizationId },
      select: { type: true },
    });
    if (caller?.type !== 'PROVIDER') {
      throw new ForbiddenException(
        refusal(
          'PROVIDER_ONLY_ACT',
          'Only the platform provider may write the Central Bank’s complaints contact: it is printed for every office at once.',
        ),
      );
    }
    const sourceDate = parseCalendarDate(dto.sourceDate, 'sourceDate');
    if (sourceDate.getTime() > registerDay(new Date()).getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'REGULATORY_DATE_IN_FUTURE',
          'The source cannot have been read on a day that has not come yet.',
        ),
      );
    }
    const before = (await this.rows.history())[0] ?? null;
    const recorder = await this.users.findById(actor.id);
    const row = await this.rows.add({
      text: dto.text ? dto.text : null,
      source: dto.source,
      sourceDate,
      recordedByUserId: actor.id,
      recordedByNameShown: recorder?.fullName ?? actor.email,
    });
    try {
      await this.audit.record({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'CentralBankComplaintsContact',
        entityId: row.id,
        beforeValue: before ? toView(before) : undefined,
        afterValue: toView(row),
      });
    } catch (err) {
      this.logger.error(
        `Central Bank complaints contact: audit row failed after the write committed: ${(err as Error).message}`,
      );
    }
    return this.view();
  }
}
