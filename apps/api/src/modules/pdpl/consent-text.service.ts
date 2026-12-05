import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import type { ConsentTextVersion } from '@prisma/client';
import { ConsentTextRepository } from '../../repositories/consent-text.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import { refusal } from '../../common/domain-refusal-codes';
import type { AuthenticatedUser } from '../auth/auth.types';

/** One version as a screen reads it. ⛔ No ids beyond its own — see the view's own comment. */
export interface ConsentTextVersionView {
  id: string;
  versionNumber: number;
  purposeAr: string;
  purposeEn: string | null;
  dataCategoriesAr: string;
  dataCategoriesEn: string | null;
  sharingPartiesAr: string;
  sharingPartiesEn: string | null;
  publishedAt: string;
  /** The author's name AS IT STOOD. ⛔ Never the user id — decision 182's content rule. */
  publishedByNameShown: string;
}

export interface ConsentTextView {
  /** The office's own version in force, or null if it has published none. */
  inForce: ConsentTextVersionView | null;
  /** Every version, newest first — the series her ruling 3 creates. */
  series: ConsentTextVersionView[];
}

export interface PublishConsentTextDtoShape {
  purposeAr: string;
  purposeEn?: string;
  dataCategoriesAr: string;
  dataCategoriesEn?: string;
  sharingPartiesAr: string;
  sharingPartiesEn?: string;
}

/**
 * 🔴 OWNER DECISION 189 — WRITING AND EDITING THE OFFICE'S OWN CONSENT TEXT.
 *
 * «لازم يكون يتعدل ما بدي اشي ستاتيك كل مكتب بيكتب الي بده اياه زي النموذج.»
 *
 * ## THERE IS NO «EDIT» HERE, AND THAT IS HER RULING RATHER THAN AN OMISSION
 *
 * `publish` is the only write. Her ruling 3: «كل تعديل يصنع إصداراً جديداً؛ الإصدار القديم لا
 * يُعدَّل ولا يُحذَف». So what a reader thinks of as editing the text IS publishing the next
 * version, and the screen says so — the form is pre-filled from the version in force precisely so
 * that «editing» is the ordinary act and the versioning is the consequence.
 *
 * ⛔ The repository offers no `update` or `delete` either, and two database triggers refuse both.
 * Three layers, because each answers a different question: this class says what the application
 * can ask for, the repository says what the data layer can express, and the trigger says what is
 * true of the data whatever path reached it.
 */
@Injectable()
export class ConsentTextService {
  constructor(
    private readonly repo: ConsentTextRepository,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  /** The version in force plus the whole series — one read for the office's own screen. */
  async read(): Promise<ConsentTextView> {
    const series = await this.repo.findSeries();
    return {
      /*
       * ⚠️ TAKEN FROM THE SERIES RATHER THAN READ AGAIN. `findInForce()` exists and is what the
       * CAPTURE path uses, where the series is not wanted; calling both here would read the table
       * at two instants, and a version published between them would make the screen show a series
       * whose newest row is not the one it calls in force.
       */
      inForce: series[0] === undefined ? null : toView(series[0]),
      series: series.map(toView),
    };
  }

  /**
   * Publish the next version.
   *
   * ⚠️ THE THREE ARABIC SECTIONS ARE REQUIRED AND THE ENGLISH ARE NOT — see the migration's header
   * for why a consent text is not the branch-name fallback.
   *
   * ⛔ AND A PUBLISH THAT CHANGES NOTHING IS REFUSED. Her ruling 3 makes every edit a new immutable
   * version, so re-submitting an identical text would mint a version nobody can tell from the last
   * one — and from then on two version numbers would name the same words, which makes «the version
   * shown» ambiguous in exactly the conversation it exists for.
   */
  async publish(
    dto: PublishConsentTextDtoShape,
    actor: AuthenticatedUser,
  ): Promise<ConsentTextVersionView> {
    const next = {
      purposeAr: dto.purposeAr.trim(),
      purposeEn: emptyToNull(dto.purposeEn),
      dataCategoriesAr: dto.dataCategoriesAr.trim(),
      dataCategoriesEn: emptyToNull(dto.dataCategoriesEn),
      sharingPartiesAr: dto.sharingPartiesAr.trim(),
      sharingPartiesEn: emptyToNull(dto.sharingPartiesEn),
    };

    const current = await this.repo.findInForce();
    if (current !== null && isSameText(current, next)) {
      throw new UnprocessableEntityException(
        refusal(
          'CONSENT_TEXT_PUBLISH_CHANGES_NOTHING',
          'This is word for word the version already in force, so publishing it would create a ' +
            'second version naming the same text. Change something, or leave the version in ' +
            'force as it is.',
        ),
      );
    }

    /*
     * The author's name AS IT STANDS TODAY, stored on the row. A renamed account or a person who
     * has left must not change who published a text customers were shown — the same reasoning
     * `DeclaredAct.actorNameShown` and `OwnerTransfer`'s history both carry.
     */
    const names = await this.users.displayNamesForUserIds([actor.id]);
    const row = await this.repo.publish({
      ...next,
      publishedByUserId: actor.id,
      publishedByNameShown: names.get(actor.id) ?? actor.email,
    });

    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'ConsentTextVersion',
      entityId: row.id,
      /*
       * ⛔ THE VERSION NUMBER AND NOT THE TEXT. The text is on the row, immutably, and copying it
       * here would duplicate a long document into the append-only trail on every edit — while
       * adding nothing: the row it names cannot be changed, so the trail does not need its own copy
       * to be trustworthy. The same argument `provider-office-state.service.ts` makes about counts.
       */
      afterValue: { versionNumber: row.versionNumber },
    });

    return toView(row);
  }
}

function emptyToNull(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

/** Word for word the same in all six fields. */
function isSameText(
  a: ConsentTextVersion,
  b: Omit<
    ConsentTextVersion,
    | 'id'
    | 'organizationId'
    | 'versionNumber'
    | 'publishedAt'
    | 'publishedByUserId'
    | 'publishedByNameShown'
  >,
): boolean {
  return (
    a.purposeAr === b.purposeAr &&
    a.purposeEn === b.purposeEn &&
    a.dataCategoriesAr === b.dataCategoriesAr &&
    a.dataCategoriesEn === b.dataCategoriesEn &&
    a.sharingPartiesAr === b.sharingPartiesAr &&
    a.sharingPartiesEn === b.sharingPartiesEn
  );
}

function toView(row: ConsentTextVersion): ConsentTextVersionView {
  return {
    id: row.id,
    versionNumber: row.versionNumber,
    purposeAr: row.purposeAr,
    purposeEn: row.purposeEn,
    dataCategoriesAr: row.dataCategoriesAr,
    dataCategoriesEn: row.dataCategoriesEn,
    sharingPartiesAr: row.sharingPartiesAr,
    sharingPartiesEn: row.sharingPartiesEn,
    publishedAt: row.publishedAt.toISOString(),
    publishedByNameShown: row.publishedByNameShown,
  };
}
