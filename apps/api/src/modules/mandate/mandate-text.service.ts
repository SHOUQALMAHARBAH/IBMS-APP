import {
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { MandateTextKind, MandateTextVersion } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { isUniqueViolation } from '../../common/unique-violation.util';
import { MandateRepository } from '../../repositories/mandate.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { DEFAULT_MANDATE_TEXT } from './mandate.config';

export interface MandateTextVersionView {
  id: string;
  versionNumber: number;
  bodyAr: string;
  publishedAt: string;
  /** `null` on the text this system ships: nobody in the office wrote it. */
  publishedByNameShown: string | null;
}

const KINDS: readonly MandateTextKind[] = ['MANDATE', 'CLAIMS_COLLECTION'];

/**
 * ITEM 2 — the text, in versions, by the consent text's own mechanism (decision 189): every edit is a
 * new version, no version is ever changed, and each mandate points at the version that was shown.
 */
@Injectable()
export class MandateTextService {
  constructor(
    private readonly rows: MandateRepository,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  /** The version in force. Version 1 is the shipped text, written the first time it is needed. */
  async inForce(kind: MandateTextKind): Promise<MandateTextVersion> {
    const current = await this.rows.findTextInForce(kind);
    if (current !== null) return current;
    try {
      return await this.rows.createText({
        kind,
        versionNumber: 1,
        bodyAr: DEFAULT_MANDATE_TEXT[kind],
        publishedByUserId: null,
        publishedByNameShown: null,
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const written = await this.rows.findTextInForce(kind);
      if (written === null) throw error;
      return written;
    }
  }

  async read() {
    const texts: {
      kind: MandateTextKind;
      series: MandateTextVersionView[];
    }[] = [];
    for (const kind of KINDS) {
      await this.inForce(kind);
      const series = await this.rows.findTextSeries(kind);
      texts.push({ kind, series: series.map(toView) });
    }
    return { texts };
  }

  async publish(
    kind: MandateTextKind,
    body: string,
    actor: AuthenticatedUser,
  ): Promise<MandateTextVersionView> {
    const bodyAr = body.replace(/\r\n/g, '\n').trim();
    const current = await this.inForce(kind);
    if (current.bodyAr === bodyAr) {
      throw new UnprocessableEntityException(
        refusal(
          'MANDATE_TEXT_PUBLISH_CHANGES_NOTHING',
          'This is word for word the version in force. Change something, or leave it as it is.',
        ),
      );
    }
    const names = await this.users.displayNamesForUserIds([actor.id]);
    let row: MandateTextVersion;
    try {
      row = await this.rows.createText({
        kind,
        versionNumber: current.versionNumber + 1,
        bodyAr,
        publishedByUserId: actor.id,
        publishedByNameShown: names.get(actor.id) ?? actor.email,
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      throw new ConflictException(
        refusal(
          'MANDATE_TEXT_CHANGED_MEANWHILE',
          'A colleague published another version while this one was being written. Read it, then publish.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'MandateTextVersion',
      entityId: row.id,
      afterValue: { kind, versionNumber: row.versionNumber },
    });
    return toView(row);
  }
}

function toView(row: MandateTextVersion): MandateTextVersionView {
  return {
    id: row.id,
    versionNumber: row.versionNumber,
    bodyAr: row.bodyAr,
    publishedAt: row.publishedAt.toISOString(),
    publishedByNameShown: row.publishedByNameShown,
  };
}
