import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { PerOrganizationRunner } from '../../common/org-context/per-organization.runner';
import { CustomerRepository } from '../../repositories/customer.repository';
import { AuditService } from '../audit/audit.service';
import { EncryptionService } from '../security/encryption.service';
import { IdentityDocumentKeyService } from '../security/identity-document-key.service';

const PAGE = 200;

/**
 * OWNER DECISION 234, question 1 — fills the national number's fingerprint for customers stored
 * before it existed. The database cannot do it: the key is the api's.
 *
 * It runs when the api starts, touches only rows that have none, and finds nothing to do the next
 * time. ⛔ It says how many, and never a number or a name. Two records that already share a number
 * are both LEFT; the second is marked so the unique index passes over it, and the count is written
 * to the log and to the office's audit trail.
 */
@Injectable()
export class NationalNumberBackfillService implements OnApplicationBootstrap {
  private readonly logger = new Logger(NationalNumberBackfillService.name);

  constructor(
    private readonly customers: CustomerRepository,
    private readonly encryption: EncryptionService,
    private readonly documentKeys: IdentityDocumentKeyService,
    private readonly audit: AuditService,
    private readonly perOrganization: PerOrganizationRunner,
  ) {}

  onApplicationBootstrap(): void {
    if (process.env.SCHEDULED_JOBS === 'disabled') return;
    // Not awaited: the api answers while an office's old rows are being read.
    void this.perOrganization.forEach(
      'National number fingerprint',
      this.logger,
      async (systemUserId, organizationId) => {
        await this.fillOffice(systemUserId, organizationId);
      },
    );
  }

  async fillOffice(
    systemUserId: string,
    organizationId: string,
  ): Promise<{ filled: number; sharedBefore: number; unreadable: number }> {
    let filled = 0;
    let sharedBefore = 0;
    let unreadable = 0;
    let after: string | undefined;
    for (;;) {
      const page = await this.customers.findWithoutNationalNumberKey(
        PAGE,
        after,
      );
      for (const row of page) {
        try {
          const number = await this.encryption.decrypt(
            'pii',
            row.nationalIdEnc!,
            {
              userId: systemUserId,
              entityType: 'Customer',
              entityId: row.id,
              field: 'nationalIdEnc',
            },
          );
          const holder = await this.customers.findByNationalNumber({
            nationalNumberKeys:
              this.documentKeys.nationalNumberForLookup(number),
            exceptCustomerId: row.id,
          });
          await this.customers.setNationalNumberKey(
            row.id,
            this.documentKeys.nationalNumberForStorage(number),
            holder !== null,
          );
          filled += 1;
          if (holder) sharedBefore += 1;
        } catch (error) {
          // ⛔ One row that cannot be read never leaves the rest of the office without a fingerprint.
          unreadable += 1;
          this.logger.error(
            `National number fingerprint: customer ${row.id} could not be read (${(error as Error).name})`,
          );
        }
      }
      if (page.length < PAGE) break;
      after = page[page.length - 1].id;
    }
    if (filled > 0) {
      this.logger.log(
        `National number fingerprint: ${filled} customer(s) filled, ${sharedBefore} already shared a number with another and were left as they are, ${unreadable} could not be read (organization ${organizationId})`,
      );
      await this.audit.record({
        userId: systemUserId,
        action: 'UPDATE',
        entityType: 'Organization',
        entityId: organizationId,
        afterValue: {
          nationalNumberFingerprint: { filled, sharedBefore, unreadable },
        },
      });
    }
    return { filled, sharedBefore, unreadable };
  }
}
