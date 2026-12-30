import { Injectable, Logger } from '@nestjs/common';
import { InsurerGateRepository } from '../../repositories/insurer-gate.repository';
import { GatePolicyRepository } from '../../repositories/gate-policy.repository';
import { GateDocumentService } from '../insurer-gate/gate-document.service';

/** Why a policy did not reach the office. Worded on the screen. */
export type DeliveryFailure =
  'FILE_MISSING' | 'FILE_UNREADABLE' | 'FILE_CHANGED';

/** A failed delivery is tried again on the next read, but not on every read of the same few minutes. */
const RETRY_AFTER_MS = 5 * 60_000;

/**
 * MODULE 19, PART 2, ITEM 6 — A POLICY HAS REACHED THE OFFICE WHEN THE OFFICE'S SIDE READ ITS FILE WHOLE.
 *
 * It runs in the office's own context. Issuing and arriving are two facts with two times: the file is
 * decrypted and compared with the fingerprint the company sent, and only then is the policy «sent to the
 * broker». Anything else is a failed attempt, kept with its cause, shown on both sides and tried again.
 */
@Injectable()
export class GateDeliveryService {
  private readonly logger = new Logger(GateDeliveryService.name);

  constructor(
    private readonly gate: InsurerGateRepository,
    private readonly policies: GatePolicyRepository,
    private readonly documents: GateDocumentService,
  ) {}

  async deliver(
    officeOrganizationId: string,
    now: Date = new Date(),
  ): Promise<void> {
    for (const row of await this.policies.undelivered(officeOrganizationId)) {
      const file = row.documents.at(0) ?? null;
      const last = row.deliveries.at(0);
      if (
        last !== undefined &&
        last.gateDocumentId === (file?.id ?? null) &&
        now.getTime() - last.attemptedAt.getTime() < RETRY_AFTER_MS
      ) {
        continue;
      }
      const parties = await this.gate.parties(row.gateRequestId);
      if (parties === null) continue;
      const failureKind = await this.failureOf(file, parties.sentByUserId);
      await this.gate.transaction(async (tx) => {
        if (failureKind === null) {
          const { count } = await this.policies.stampPolicy(
            tx,
            row.id,
            'deliveredAt',
            { deliveredAt: now },
          );
          // Another read delivered it a moment ago.
          if (count === 0) return;
          await this.gate.move(tx, parties, {
            from: ['POLICY_ISSUED'],
            to: 'SENT_TO_BROKER',
            side: 'SYSTEM',
            actorUserId: null,
            actorName: null,
            attention: true,
          });
        }
        await this.policies.recordDelivery(tx, parties, {
          gatePolicyId: row.id,
          gateDocumentId: file?.id ?? null,
          failureKind,
        });
      });
    }
  }

  private async failureOf(
    file: {
      id: string;
      bytes: Uint8Array;
      sha256: string;
      encryptionKeyId: string;
    } | null,
    officeUserId: string,
  ): Promise<DeliveryFailure | null> {
    if (file === null) return 'FILE_MISSING';
    try {
      return (await this.documents.readsWhole(file, officeUserId))
        ? null
        : 'FILE_CHANGED';
    } catch (err) {
      this.logger.warn(
        `The file ${file.id} of an issued policy could not be read: ${(err as Error).name}`,
      );
      return 'FILE_UNREADABLE';
    }
  }
}
