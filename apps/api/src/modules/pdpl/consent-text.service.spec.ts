import { describe, expect, it, vi } from 'vitest';
import { UnprocessableEntityException } from '@nestjs/common';
import { ConsentTextService } from './consent-text.service';
import type { ConsentTextRepository } from '../../repositories/consent-text.repository';
import type { UserRepository } from '../../repositories/user.repository';
import type { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * 🔴 OWNER DECISION 189 — PUBLISHING THE OFFICE'S OWN CONSENT TEXT.
 *
 * «نصّ الموافقة يكتبه كل مكتب ويعدّله بأقسامه … كل تعديل يصنع إصداراً جديداً؛ الإصدار القديم لا
 * يُعدَّل ولا يُحذَف.»
 *
 * ## WHAT THIS FILE COVERS AND WHAT IT CANNOT
 *
 * The IMMUTABILITY is a database property — two triggers, proven in migration `20270103110000`'s
 * own DO block and again on real rows by `consent-text.e2e-spec.ts`. ⛔ Not asserted here, because
 * a mocked repository returns whatever it is told and a unit test asserting a trigger would assert
 * the mock.
 *
 * What IS here is the application's half: that there is no verb but `publish`, that a version
 * number is never a caller's, that the author's name is frozen at publication, and that
 * re-publishing the same words is refused.
 */

const ACTOR = {
  id: 'u-dpo',
  email: 'dpo@office.test',
} as unknown as AuthenticatedUser;

const SECTIONS = {
  purposeAr: 'لتقديم خدمات الوساطة التأمينية',
  dataCategoriesAr: 'الاسم · الرقم الوطني · بيانات المركبة',
  sharingPartiesAr: 'شركات التأمين المرشَّحة',
};

function makeService(over: { inForce?: unknown } = {}) {
  const published: Record<string, unknown>[] = [];
  const repo = {
    findInForce: vi.fn().mockResolvedValue(over.inForce ?? null),
    findSeries: vi.fn().mockResolvedValue([]),
    publish: vi.fn((input: Record<string, unknown>) => {
      published.push(input);
      return Promise.resolve({
        id: 'ctv-new',
        organizationId: 'org-1',
        versionNumber: 4,
        purposeEn: null,
        dataCategoriesEn: null,
        sharingPartiesEn: null,
        publishedAt: new Date('2026-12-03T00:00:00.000Z'),
        ...input,
      });
    }),
  };
  const users = {
    displayNamesForUserIds: vi
      .fn()
      .mockResolvedValue(new Map([['u-dpo', 'سارة الحمود']])),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new ConsentTextService(
    repo as unknown as ConsentTextRepository,
    users as unknown as UserRepository,
    audit as unknown as AuditService,
  );
  return { service, repo, users, audit, published };
}

describe('ConsentTextService — owner decision 189', () => {
  it('publishes the three sections, and the caller supplies no version number', async () => {
    /*
     * Her ruling 1: «لا كتابة يدوية لرقم الإصدار». ⟶ ASSERTED ON WHAT THE REPOSITORY WAS GIVEN:
     * the publish input must carry no `versionNumber` at all, because the number is assigned inside
     * the publishing transaction where the unique index can guarantee it.
     */
    const { service, published } = makeService();
    const view = await service.publish({ ...SECTIONS }, ACTOR);

    expect(view.versionNumber).toBe(4);
    expect(Object.keys(published[0] ?? {})).not.toContain('versionNumber');
    expect(published[0]?.purposeAr).toBe(SECTIONS.purposeAr);
  });

  it("freezes the author's name at publication, rather than resolving it later", async () => {
    /*
     * The same reasoning `DeclaredAct.actorNameShown` and `OwnerTransfer`'s history both carry: a
     * renamed account or a person who has left must not change who published a text customers were
     * shown.
     */
    const { service, published } = makeService();
    await service.publish({ ...SECTIONS }, ACTOR);
    expect(published[0]?.publishedByNameShown).toBe('سارة الحمود');
    expect(published[0]?.publishedByUserId).toBe('u-dpo');
  });

  it('⛔ falls back to the email when the name cannot be resolved, rather than publishing blank', async () => {
    /*
     * A poor answer beats an empty one in a column whose job is to say who published this —
     * `permissionNameAr`'s last-resort fallback makes the same call for the same reason. ⛔ And it
     * is NOT left empty: the CHECK would admit it, and «published by nobody» is worse than
     * «published by an address».
     */
    const { service, users, published } = makeService();
    users.displayNamesForUserIds.mockResolvedValue(new Map());
    await service.publish({ ...SECTIONS }, ACTOR);
    expect(published[0]?.publishedByNameShown).toBe('dpo@office.test');
  });

  it('🔴 REFUSES a publish that is word for word the version in force', async () => {
    /*
     * Her ruling 3 makes every edit a new immutable version — so re-submitting an identical text
     * would mint a version nobody can tell from the last one, and from then on TWO version numbers
     * would name the same words. «الإصدار الذي عُرض» then stops identifying anything, in exactly
     * the conversation it exists for.
     */
    const { service, repo } = makeService({
      inForce: {
        ...SECTIONS,
        purposeEn: null,
        dataCategoriesEn: null,
        sharingPartiesEn: null,
        versionNumber: 3,
      },
    });
    await expect(
      service.publish({ ...SECTIONS }, ACTOR),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(repo.publish).not.toHaveBeenCalled();
  });

  it('⛔ and a ONE-WORD change in any section publishes', async () => {
    /*
     * The half that makes the refusal above a statement about SAMENESS rather than about there
     * being a version in force at all. ⚠️ And the change is in `sharingPartiesAr` — the third
     * section, which a comparison written over the first two would miss, and which the migration's
     * header names as the one a hurried author omits.
     */
    const { service, repo } = makeService({
      inForce: {
        ...SECTIONS,
        purposeEn: null,
        dataCategoriesEn: null,
        sharingPartiesEn: null,
        versionNumber: 3,
      },
    });
    await service.publish(
      {
        ...SECTIONS,
        sharingPartiesAr: 'شركات التأمين المرشَّحة ومعيد التأمين',
      },
      ACTOR,
    );
    expect(repo.publish).toHaveBeenCalledTimes(1);
  });

  it('⛔ and adding an English half alone publishes — it is not «the same text»', async () => {
    /*
     * An office that writes its English sections for the first time has changed what an English
     * reader is shown, which is a new version by her ruling 3. A comparison over the Arabic alone
     * would refuse it and leave English readers on the old text for ever.
     */
    const { service, repo } = makeService({
      inForce: {
        ...SECTIONS,
        purposeEn: null,
        dataCategoriesEn: null,
        sharingPartiesEn: null,
        versionNumber: 3,
      },
    });
    await service.publish(
      { ...SECTIONS, purposeEn: 'To provide insurance brokerage services' },
      ACTOR,
    );
    expect(repo.publish).toHaveBeenCalledTimes(1);
  });

  it('⛔ treats a blank English section as absent rather than as an empty string', async () => {
    /*
     * A form submits `''` for a field the author left alone, and `''` is not the same value as
     * `null` in a comparison — so without this normalisation, saving the form unchanged would
     * publish a "new" version differing only in six empty strings, every time.
     *
     * ⚠️ AND IT IS WHY THE REFUSAL ABOVE WORKS AT ALL: the screen round-trips an untouched English
     * section as `''`, so the sameness test is comparing `null` to `''` unless this holds.
     */
    const { service, repo } = makeService({
      inForce: {
        ...SECTIONS,
        purposeEn: null,
        dataCategoriesEn: null,
        sharingPartiesEn: null,
        versionNumber: 3,
      },
    });
    await expect(
      service.publish(
        { ...SECTIONS, purposeEn: '   ', dataCategoriesEn: '' },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(repo.publish).not.toHaveBeenCalled();
  });

  it('⛔ the audit row names the VERSION and never the text', async () => {
    /*
     * The text is on the row, immutably, so copying it into the append-only trail on every edit
     * would duplicate a long document and add nothing: the row it names cannot be changed, so the
     * trail does not need its own copy to be trustworthy. The same argument
     * `provider-office-state.service.ts` makes about counts.
     */
    const { service, audit } = makeService();
    await service.publish({ ...SECTIONS }, ACTOR);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: 'ConsentTextVersion',
        afterValue: { versionNumber: 4 },
      }),
    );
  });

  // ⚠️ NOT `async`: this test reads the METHOD LIST and awaits nothing, and
  // `require-await` is an error here. An absence-of-mechanism assertion has no call to make.
  it('⛔ and the service offers no way to edit or remove a version', () => {
    /*
     * ASSERTED AS THE ABSENCE OF A MECHANISM, which is her ruling 3's own shape: «الإصدار القديم لا
     * يُعدَّل ولا يُحذَف». A reader asking whether a published consent text can be rewritten should
     * be able to answer from the method list.
     *
     * ⚠️ AND THE DATABASE REFUSES IT TOO — this is the application half of a three-layer guarantee,
     * not the whole of it.
     */
    const methods = Object.getOwnPropertyNames(
      ConsentTextService.prototype,
    ).filter((m) => m !== 'constructor');
    expect(methods.sort()).toEqual(['publish', 'read']);
  });
});
