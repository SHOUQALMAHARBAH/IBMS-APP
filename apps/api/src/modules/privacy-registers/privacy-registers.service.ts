import { Injectable } from '@nestjs/common';
import {
  buildPlainWorkbook,
  XLSX_CONTENT_TYPE,
} from '../../common/plain-workbook';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { PrivacyRegisterRepository } from '../../repositories/privacy-register.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { isoDay } from '../finance/money-day';
import { RopaEntryService } from '../pdpl/ropa-entry.service';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { DataInventoryService } from '../supporting-operations/data-inventory.service';
import {
  breachSheet,
  consentSheet,
  dataInventorySheet,
  processingSheet,
  requestSheet,
  retentionSheet,
  vendorSheet,
  type RegisterName,
  type RegisterSheet,
} from './privacy-register-sheets';

/** What each register is made of, as the trail of the office names it. */
const ENTITY: Record<RegisterName, string> = {
  processing: 'RopaEntry',
  'data-inventory': 'InformationAsset',
  consents: 'ConsentRecord',
  requests: 'DataSubjectRequest',
  breaches: 'IncidentReport',
  vendors: 'Vendor',
  retention: 'DisposalBatch',
};
const NARROW = 14;
const WIDE = 28;

/** One register of the office's workbook as an Excel file, read the moment it is asked for. */
@Injectable()
export class PrivacyRegistersService {
  constructor(
    private readonly rows: PrivacyRegisterRepository,
    private readonly processing: RopaEntryService,
    private readonly inventory: DataInventoryService,
    private readonly offices: OrganizationRepository,
    private readonly audit: AuditService,
  ) {}

  async file(name: RegisterName, actor: AuthenticatedUser) {
    const today = todayInJordan();
    const [sheet, office] = await Promise.all([
      this.sheet(name, today, actor.organizationId),
      this.offices.findById(actor.organizationId),
    ]);
    await this.audit.record({
      userId: actor.id,
      action: 'EXPORT',
      entityType: ENTITY[name],
      entityId: `${name}-register`,
      afterValue: { entryCount: sheet.rows.length },
    });
    return {
      bytes: buildPlainWorkbook(
        [
          {
            name: sheet.title,
            notes: [
              sheet.title,
              `${office?.legalNameAr ?? office?.legalName ?? ''} — ${isoDay(today)}`,
              ...(sheet.note ? [sheet.note] : []),
            ],
            header: sheet.header,
            rows: sheet.rows,
            widths: sheet.header.map((column) =>
              /الرقم|تاريخ|؟/.test(column) ? NARROW : WIDE,
            ),
          },
        ],
        'PRIVACY_REGISTER',
      ),
      contentType: XLSX_CONTENT_TYPE,
      fileName: `${sheet.title.replace(/[()\s]+/g, '-').replace(/-$/, '')}-${isoDay(today)}.xlsx`,
    };
  }

  private async sheet(
    name: RegisterName,
    today: Date,
    organizationId: string,
  ): Promise<RegisterSheet> {
    switch (name) {
      case 'processing':
        return processingSheet(await this.processing.list());
      case 'data-inventory':
        return dataInventorySheet(await this.inventory.list());
      case 'consents':
        return consentSheet(await this.rows.consents(), today);
      case 'requests':
        return requestSheet(await this.rows.requests());
      case 'breaches':
        return breachSheet(await this.rows.breaches());
      case 'vendors':
        return vendorSheet(await this.rows.vendors(), today);
      case 'retention':
        return retentionSheet(
          ...(await Promise.all([
            this.rows.disposals(),
            this.rows.batchesUnderHold(organizationId),
          ])),
        );
    }
  }
}
