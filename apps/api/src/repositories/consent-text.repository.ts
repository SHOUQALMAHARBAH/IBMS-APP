import { Injectable } from '@nestjs/common';
import type { ConsentTextVersion } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** The three sections her ruling 3 names, in both scripts. */
export interface PublishConsentTextInput {
  purposeAr: string;
  purposeEn: string | null;
  dataCategoriesAr: string;
  dataCategoriesEn: string | null;
  sharingPartiesAr: string;
  sharingPartiesEn: string | null;
  publishedByUserId: string;
  /** The author's name AS IT STANDS today — stored, never resolved later. */
  publishedByNameShown: string;
}

/**
 * 🔴 OWNER DECISION 189 — THE OFFICE'S OWN CONSENT TEXT.
 *
 * «نصّ الموافقة يكتبه كل مكتب ويعدّله بأقسامه … لا نصّ ثابت في النظام. كل تعديل يصنع إصداراً
 * جديداً؛ الإصدار القديم لا يُعدَّل ولا يُحذَف.»
 *
 * ## THERE IS NO `update` AND NO `delete` ON THIS REPOSITORY, AND THAT IS STRUCTURAL
 *
 * Her ruling 3 says a published version is never edited or removed. So this class offers no method
 * that could — a reader asking whether a consent text can be rewritten can answer from the method
 * list, without reading a service.
 *
 * ⛔ AND THE DATABASE REFUSES IT TOO, by two triggers proven in migration `20270103110000`'s own DO
 * block. Both layers, because the absence of a method is a fact about THIS file and a trigger is a
 * fact about the data — and a correction script is not going through this file.
 */
@Injectable()
export class ConsentTextRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The version in force — the office's own latest, or null if it has published none.
   *
   * ⚠️ «IN FORCE» IS SIMPLY THE HIGHEST NUMBER, and there is deliberately no `effectiveFrom` here.
   * A consent text is not a legal value with a dated history (decision 123's table is); it is what
   * the office is showing customers NOW, and every consent already records which version it was
   * shown. Adding a date range would create a second answer to «what is being displayed».
   */
  findInForce(): Promise<ConsentTextVersion | null> {
    return this.prisma.client.consentTextVersion.findFirst({
      orderBy: { versionNumber: 'desc' },
    });
  }

  /** The whole series, newest first — what the office's own screen shows. */
  findSeries(): Promise<ConsentTextVersion[]> {
    return this.prisma.client.consentTextVersion.findMany({
      orderBy: { versionNumber: 'desc' },
    });
  }

  /** One version by id, for a consent record that points at it. */
  findById(id: string): Promise<ConsentTextVersion | null> {
    return this.prisma.client.consentTextVersion.findUnique({ where: { id } });
  }

  /**
   * Publish a NEW version. Always an INSERT — there is no other verb.
   *
   * ## THE NUMBER IS ASSIGNED HERE, INSIDE A TRANSACTION, AND NEVER BY A CALLER
   *
   * Her ruling 1: «لا كتابة يدوية لرقم الإصدار». So the caller supplies the three sections and
   * nothing else, and the number is `max + 1` read in the SAME transaction as the insert.
   *
   * ⚠️ AND THE UNIQUE IS WHAT MAKES IT CORRECT, not the transaction. Two administrators publishing
   * at the same instant can both read `max = 3` — `SELECT max()` takes no lock on a row that does
   * not exist yet — so the second INSERT is refused by
   * `ConsentTextVersion_organizationId_versionNumber_key` and the service retries. ⛔ That is the
   * house rule `meta/lex/race-safe-invariants.md` states: a «one of these» invariant is a database
   * constraint, never a `findMany().find()` check-then-act. Reading the max is an optimisation; the
   * constraint is the guarantee.
   */
  publish(input: PublishConsentTextInput): Promise<ConsentTextVersion> {
    return this.prisma.client.$transaction(async (tx) => {
      const highest = await tx.consentTextVersion.findFirst({
        orderBy: { versionNumber: 'desc' },
        select: { versionNumber: true },
      });
      return tx.consentTextVersion.create({
        data: {
          ...input,
          versionNumber: (highest?.versionNumber ?? 0) + 1,
        },
      });
    });
  }
}
