-- ============================================================================
-- OWNER DECISION 189 — «نصّ الموافقة يكتبه كل مكتب ويعدّله بأقسامه (الغرض · فئات البيانات ·
-- الجهات التي تُشارَك معها) مثل النموذج، وكل تعديل إصدار جديد يُسجَّل مع كل موافقة.»
--
-- With decision 154 (what consent capture is) and decision 173 §و (the words on the screen).
--
-- ============================================================================
-- THE STANDING RULE OVER `ConsentRecord.consentTextVersion` IS LIFTED — FOR THIS BUILD ALONE
-- ============================================================================
-- «خانة إصدار نصّ الموافقة وبطاقتها لا تُمَسّ حتى مديول ١١» has held since decision 163 ruling 2
-- was amended to «تضل زي ما هي», and decisions 165 and 167 both CORRECTED a session that had
-- reported this field as an unapplied ruling. Decision 189 suspends it for closure A's consent
-- build and for nothing else: «الموافقة بفضل تنعمل في اقفال أ احسن ما تضل لمديول 11».
--
-- ⛔ SO THIS MIGRATION TOUCHES THE CONSENT COLUMNS AND NOTHING ELSE CLAIMS THE LIFT.
--
-- ============================================================================
-- MEASURED FIRST — AND THE MEASUREMENT IS WHAT RULING 1 IS ABOUT
-- ============================================================================
-- `ConsentRecord.consentTextVersion` is a bare `String`, NOT NULL, and the value a caller passes.
-- Its own spec fixtures type it by hand: `consentTextVersion: 'privacy-notice-v1.2'`.
--
-- ⟶ So the version a customer was shown has been whatever string the caller typed, which is
--   precisely «كتابة يدوية لرقم الإصدار» — the thing her ruling 1 forbids in as many words — and
--   it points at a PRIVACY NOTICE version rather than at any consent text, because no consent text
--   existed to point at.
--
-- MEASURED on dev, 3 December 2026: 82 `ConsentRecord` rows (81 MARKETING, 1 UNDERWRITING) and
-- 697 ACTIVE customers with no granted `KYC_AML` consent — which is decision 167/8's yellow
-- warning, and decision 189 ruling 5 says it STAYS on all 697 «حتى تُؤخَذ موافقتهم بهذا الطريق؛ لا
-- موافقة تُفترَض ولا تُزرَع لعميل حقيقي».
--
-- ⛔ SO NOTHING IS BACK-FILLED AND NO CONSENT IS SEEDED. The 82 existing rows keep their typed
--    string and get no version reference, which is the honest value: there is no published office
--    text for them to point at, and inventing one would be asserting that a customer was shown
--    something.
--
-- ============================================================================
-- THE SHAPE FOLLOWS `PrivacyNotice`, WHICH IS THIS PRODUCT'S OWN OFFICE-AUTHORED PUBLISHED TEXT
-- ============================================================================
-- MEASURED: `PrivacyNotice` is `touchpoint, versionNumber, textAr, textEn, legallyReviewedAt,
-- publishedAt, organizationId`. So the house answer to «an office writes a versioned text that a
-- customer reads» is already bilingual and already version-numbered per office.
--
-- ⟶ `ConsentTextVersion` is that shape with her THREE SECTIONS in place of one body, because her
--   ruling 3 names them: «الغرض · فئات البيانات المشمولة · الجهات التي قد تُشارَك معها البيانات».
--   The privacy standard's §6.3, which she read before ruling, requires exactly those three:
--   «نصّ الموافقة يوضح بلغة واضحة الغرض، وفئات البيانات، وأي طرف ثالث تُشارَك معه».
--
-- ⚠️ THREE COLUMNS AND NOT ONE BODY, deliberately. One text area would let an office publish a
--    paragraph missing a section and nothing could say which — and «أي طرف ثالث» is the section a
--    hurried author omits, because it is the one that names somebody else.
--
-- ⚠️ AND THE ENGLISH HALVES ARE NULLABLE WHILE THE ARABIC ARE NOT. An office writing only Arabic
--    has a complete consent text for Jordanian customers; an office writing only English does not,
--    and the standard's «بلغة واضحة» is about the reader. ⛔ This is NOT the branch-name fallback:
--    a name read in the wrong script is an inconvenience, and a CONSENT text read in a script the
--    customer does not have is not consent at all — so the screen shows the English only when it
--    exists, and says so when it does not.
--
-- ============================================================================
-- EVERY EDIT IS A NEW VERSION, AND THE OLD ONE IS IMMUTABLE
-- ============================================================================
-- «كل تعديل يصنع إصداراً جديداً؛ الإصدار القديم لا يُعدَّل ولا يُحذَف، وكل موافقة تشير إلى الإصدار
-- الذي عُرض فعلاً.»
--
-- Enforced by TWO triggers rather than by a service rule, for the reason the branch stamp is: a
-- service rule is refusable only on the paths that call it, and what must hold here is that a text
-- a customer was shown cannot be rewritten afterwards. A rewritten version turns every consent
-- pointing at it into a record of something that was never displayed — which is worse than having
-- no record, because the record still reads as evidence.
--
-- ⛔ AND `ON DELETE RESTRICT` ON THE REFERENCE, so a version a consent points at cannot be removed
--    even by a path that bypassed the delete trigger.
--
-- ADDITIVE ONLY: one new table, one new enum, three new nullable columns on `ConsentRecord`, two
-- triggers, one RLS policy. ⛔ No column is dropped, renamed or narrowed — `consentTextVersion`
-- keeps its type and its NOT NULL — and nothing is back-filled.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- HER ROW 27's THREE CHANNELS — «حضورياً» · «على الهاتف» · «بنموذج موقَّع»
--
-- Ratified by decision 154 and restated in 173 row 27 «للتذكير فقط». The privacy standard's §6.3
-- names the same three as the forms a positive act can take: «نموذج موقّع، أو مربّع غير محدَّد
-- مسبقاً، أو تأكيد شفهي مسجَّل في البيع الهاتفي».
--
-- ⛔ AND `PHONE` RECORDS A CHANNEL AND NOTHING ELSE — her ruling 2, in her own words: «ما النا دخل
--    تسجيل المكالمات عندهم هما ع اجهزتهم نظامنا ما اله دخل بالتسجيل». So there is no recording
--    column, no file reference and no attachment on this table. The office's own call recording is
--    the office's business on the office's equipment.
--
-- ⚠️ AN ENUM RATHER THAN A PROVIDER-MAINTAINED TABLE, by this repository's own test: code BRANCHES
--    on the value (the screen renders one button per channel and the capture path words each one),
--    which is the recorded criterion for an enum.
-- ---------------------------------------------------------------------------
CREATE TYPE "ConsentChannel" AS ENUM ('IN_PERSON', 'PHONE', 'SIGNED_FORM');

-- ---------------------------------------------------------------------------
-- THE OFFICE'S OWN CONSENT TEXT, ONE ROW PER PUBLISHED VERSION
-- ---------------------------------------------------------------------------
CREATE TABLE "ConsentTextVersion" (
  "id"                   TEXT NOT NULL,
  /*
   * `dbgenerated()` on the tenant column, like every other tenant-scoped table here: the value
   * comes from `app.current_org_id`, so a caller cannot write another office's consent text even
   * by naming its id.
   */
  "organizationId"       TEXT NOT NULL DEFAULT current_setting('app.current_org_id', true),
  /*
   * PER OFFICE, starting at 1 — and assigned by the SERVER, never by a caller. Her ruling 1: «لا
   * كتابة يدوية لرقم الإصدار».
   */
  "versionNumber"        INTEGER NOT NULL,
  /* Her ruling 3's three sections. Arabic required, English optional — see the header. */
  "purposeAr"            TEXT NOT NULL,
  "purposeEn"            TEXT,
  "dataCategoriesAr"     TEXT NOT NULL,
  "dataCategoriesEn"     TEXT,
  "sharingPartiesAr"     TEXT NOT NULL,
  "sharingPartiesEn"     TEXT,
  "publishedAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "publishedByUserId"    TEXT NOT NULL,
  /*
   * The author's name AS IT STOOD on the day, like `DeclaredAct.actorNameShown`. A renamed account
   * or a person who has left must not change who published a text a customer was shown.
   */
  "publishedByNameShown" TEXT NOT NULL,

  CONSTRAINT "ConsentTextVersion_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "ConsentTextVersion"
  ADD CONSTRAINT "ConsentTextVersion_organizationId_fkey" FOREIGN KEY ("organizationId")
  REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ConsentTextVersion"
  ADD CONSTRAINT "ConsentTextVersion_publishedByUserId_fkey" FOREIGN KEY ("publishedByUserId")
  REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- One version number per office, which is what makes «الإصدار» a usable reference in a
-- conversation with a regulator.
CREATE UNIQUE INDEX "ConsentTextVersion_organizationId_versionNumber_key"
  ON "ConsentTextVersion"("organizationId", "versionNumber");

-- «the version in force» is read on every capture, and a reader of the office's own screen reads
-- the series newest first.
CREATE INDEX "ConsentTextVersion_organizationId_versionNumber_idx"
  ON "ConsentTextVersion"("organizationId", "versionNumber" DESC);

-- ---------------------------------------------------------------------------
-- A BLANK SECTION IS NOT A PUBLISHED TEXT
--
-- Her ruling 3 names three sections and the standard requires all three. A row with an empty
-- section would satisfy NOT NULL and publish a consent text that explains nothing — and the
-- capture screen would then show a customer a heading with nothing under it.
--
-- ⚠️ `btrim`, so whitespace is not a section. ⛔ And no minimum LENGTH beyond one character: what
-- counts as enough explanation is a judgement about the office's own business, and a floor the
-- engineer invented would refuse a short true sentence while admitting a long meaningless one.
-- ---------------------------------------------------------------------------
ALTER TABLE "ConsentTextVersion"
  ADD CONSTRAINT "ConsentTextVersion_every_section_says_something" CHECK (
    length(btrim("purposeAr")) > 0
    AND length(btrim("dataCategoriesAr")) > 0
    AND length(btrim("sharingPartiesAr")) > 0
    /*
     * And an English half, where present, is not whitespace either — a blank-but-present English
     * section is worse than an absent one, because the screen would offer an English reader a
     * heading with nothing under it rather than telling them the office has not written one.
     */
    AND ("purposeEn" IS NULL OR length(btrim("purposeEn")) > 0)
    AND ("dataCategoriesEn" IS NULL OR length(btrim("dataCategoriesEn")) > 0)
    AND ("sharingPartiesEn" IS NULL OR length(btrim("sharingPartiesEn")) > 0)
  );

-- ---------------------------------------------------------------------------
-- RLS — the same policy shape every tenant-scoped table here carries.
-- ---------------------------------------------------------------------------
ALTER TABLE "ConsentTextVersion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ConsentTextVersion" FORCE ROW LEVEL SECURITY;

CREATE POLICY "ConsentTextVersion_tenant_isolation" ON "ConsentTextVersion"
  USING ("organizationId" = current_setting('app.current_org_id', true))
  WITH CHECK ("organizationId" = current_setting('app.current_org_id', true));

GRANT SELECT, INSERT, UPDATE, DELETE ON "ConsentTextVersion" TO "ibms_app";

-- ---------------------------------------------------------------------------
-- «الإصدار القديم لا يُعدَّل ولا يُحذَف» — BY TRIGGER, BOTH VERBS
--
-- ⛔ TWO triggers and not one, because the two verbs are refused for the same reason and would be
-- two different holes: an UPDATE rewrites what a customer was shown, and a DELETE removes it while
-- every consent pointing at it keeps claiming it was displayed.
--
-- ⚠️ THE UPDATE TRIGGER IS UNCONDITIONAL — not «only these columns». A version has no field that
-- may change: the sections are what was shown, the number identifies it, and the author and date
-- are the record of who published it. There is nothing here to correct later, which is the point of
-- «كل تعديل يصنع إصداراً جديداً»: the correction IS a new version.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "consent_text_version_is_immutable"()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION
    'Owner decision 189: a published consent text version is never changed or removed — «الإصدار '
    'القديم لا يُعدَّل ولا يُحذَف». Every edit publishes a NEW version, and each consent points at '
    'the version that was actually shown. Rewriting version % of this office would turn every '
    'consent referring to it into a record of something the customer never saw.',
    COALESCE(OLD."versionNumber", NEW."versionNumber");
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "ConsentTextVersion_is_not_editable"
  BEFORE UPDATE ON "ConsentTextVersion"
  FOR EACH ROW EXECUTE FUNCTION "consent_text_version_is_immutable"();

CREATE TRIGGER "ConsentTextVersion_is_not_deletable"
  BEFORE DELETE ON "ConsentTextVersion"
  FOR EACH ROW EXECUTE FUNCTION "consent_text_version_is_immutable"();

-- ---------------------------------------------------------------------------
-- WHAT EVERY CONSENT NOW RECORDS — her ruling 1's five facts
--
-- «النظام يسجّل الإصدار والتاريخ والقناة والغرض والموظف.»
--
--   الإصدار  — `consentTextVersionId`, a REFERENCE (new)
--   التاريخ  — `grantedAt` / `createdAt` (already there)
--   القناة   — `channel` (new)
--   الغرض    — `purpose` (already there)
--   الموظف   — `capturedByUserId` (new)
--
-- ⚠️ ALL THREE ARE NULLABLE, and that is not laxity. 82 consent rows already exist and none of them
-- has a version to point at, a channel that was recorded, or an actor that was stored — and
-- back-filling any of the three would be inventing a fact about a real customer's consent. ⛔ So
-- absent means «this consent predates the build», which the screen can say, and the SERVICE
-- requires all three on every new capture.
--
-- ⛔ AND `consentTextVersion` (the typed string) IS LEFT EXACTLY AS IT IS — same type, same NOT
--    NULL. Narrowing or dropping it would break the 82 rows and every existing caller; what changes
--    is that new captures fill it from the version they reference instead of from a caller's
--    keyboard, which is her ruling 1 without a destructive migration.
-- ---------------------------------------------------------------------------
ALTER TABLE "ConsentRecord" ADD COLUMN "consentTextVersionId" TEXT;
ALTER TABLE "ConsentRecord" ADD COLUMN "channel" "ConsentChannel";
ALTER TABLE "ConsentRecord" ADD COLUMN "capturedByUserId" TEXT;

ALTER TABLE "ConsentRecord"
  ADD CONSTRAINT "ConsentRecord_consentTextVersionId_fkey" FOREIGN KEY ("consentTextVersionId")
  REFERENCES "ConsentTextVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ConsentRecord"
  ADD CONSTRAINT "ConsentRecord_capturedByUserId_fkey" FOREIGN KEY ("capturedByUserId")
  REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "ConsentRecord_consentTextVersionId_idx"
  ON "ConsentRecord"("consentTextVersionId");

-- ============================================================================
-- AND IT IS PROVEN HERE, ON REAL ROWS, NOT ASSERTED IN A COMMENT
--
-- SIX properties, each a way this could be wrong in a direction no application test would notice:
--
--   1. a version publishes;
--   2. a SECOND version publishes beside it — «كل تعديل إصدار جديد», so the table holds a series
--      rather than one mutable row;
--   3. an UPDATE on a published version is REFUSED;
--   4. a DELETE of a published version is REFUSED;
--   5. a blank section is REFUSED by the CHECK — including a whitespace-only one;
--   6. two versions in one office cannot share a number.
-- ============================================================================
DO $$
DECLARE
  org_id text;
  author text;
  v1     text := 'consent-text-probe-v1';
  v2     text := 'consent-text-probe-v2';
  ok     boolean;
BEGIN
  SELECT "id" INTO org_id FROM "Organization" WHERE "type" = 'BROKERAGE_OFFICE' LIMIT 1;
  SELECT "id" INTO author FROM "User" WHERE "organizationId" = org_id LIMIT 1;
  IF org_id IS NULL OR author IS NULL THEN
    RAISE NOTICE
      'No brokerage office with a user on this database, so the triggers cannot be probed on real '
      'rows here. They are created; `consent-text.e2e-spec.ts` asserts them where rows exist.';
    RETURN;
  END IF;

  -- 1 — a version publishes.
  INSERT INTO "ConsentTextVersion" (
    "id", "organizationId", "versionNumber", "purposeAr", "dataCategoriesAr", "sharingPartiesAr",
    "publishedByUserId", "publishedByNameShown"
  ) VALUES (v1, org_id, 9001, 'الغرض', 'فئات البيانات', 'الجهات', author, 'Probe author');

  -- 2 — and a SECOND one beside it, which is what «كل تعديل إصدار جديد» means.
  INSERT INTO "ConsentTextVersion" (
    "id", "organizationId", "versionNumber", "purposeAr", "dataCategoriesAr", "sharingPartiesAr",
    "publishedByUserId", "publishedByNameShown"
  ) VALUES (v2, org_id, 9002, 'غرض معدَّل', 'فئات البيانات', 'الجهات', author, 'Probe author');

  -- 3 — an UPDATE is refused.
  ok := false;
  BEGIN
    UPDATE "ConsentTextVersion" SET "purposeAr" = 'rewritten' WHERE "id" = v1;
  EXCEPTION WHEN raise_exception THEN
    ok := true;
  END;
  IF NOT ok THEN
    RAISE EXCEPTION
      'A published consent text version was REWRITTEN. Every consent pointing at it would then be '
      'a record of something the customer never saw, which is worse than no record because it '
      'still reads as evidence.';
  END IF;

  -- 4 — a DELETE is refused.
  ok := false;
  BEGIN
    DELETE FROM "ConsentTextVersion" WHERE "id" = v1;
  EXCEPTION WHEN raise_exception THEN
    ok := true;
  END;
  IF NOT ok THEN
    RAISE EXCEPTION
      'A published consent text version was DELETED. «لا يُعدَّل ولا يُحذَف» is one rule with two '
      'verbs, and a guard against only the first has a hole the size of the second.';
  END IF;

  -- 5 — a whitespace-only section is refused. ⚠️ WHITESPACE rather than empty string: NOT NULL
  --     already refuses a null and `length(...) > 0` alone would admit three spaces.
  ok := false;
  BEGIN
    INSERT INTO "ConsentTextVersion" (
      "id", "organizationId", "versionNumber", "purposeAr", "dataCategoriesAr", "sharingPartiesAr",
      "publishedByUserId", "publishedByNameShown"
    ) VALUES ('consent-text-probe-blank', org_id, 9003, '   ', 'فئات', 'الجهات', author, 'Probe');
  EXCEPTION WHEN check_violation THEN
    ok := true;
  END;
  IF NOT ok THEN
    RAISE EXCEPTION
      'A consent text with a blank purpose section was published. Her ruling 3 names three '
      'sections, and a heading with nothing under it is what a customer would be shown.';
  END IF;

  -- 6 — and two versions in one office cannot share a number.
  ok := false;
  BEGIN
    INSERT INTO "ConsentTextVersion" (
      "id", "organizationId", "versionNumber", "purposeAr", "dataCategoriesAr", "sharingPartiesAr",
      "publishedByUserId", "publishedByNameShown"
    ) VALUES ('consent-text-probe-dup', org_id, 9001, 'غرض', 'فئات', 'الجهات', author, 'Probe');
  EXCEPTION WHEN unique_violation THEN
    ok := true;
  END;
  IF NOT ok THEN
    RAISE EXCEPTION
      'Two consent text versions in one office share version number 9001. «الإصدار» would then '
      'identify two different texts, and a consent naming it would be ambiguous.';
  END IF;

  /*
   * Leave the office as it was found. ⚠️ AND THE DELETE TRIGGER REFUSES THIS, exactly as it should
   * — so it is DISABLED around the one statement that needs it, the pattern this batch's branch
   * stamp and message 66 §76's append-only trigger both record. ⛔ The trigger is NOT weakened to
   * let a probe tidy up after itself.
   */
  ALTER TABLE "ConsentTextVersion" DISABLE TRIGGER "ConsentTextVersion_is_not_deletable";
  DELETE FROM "ConsentTextVersion" WHERE "id" IN (v1, v2);
  ALTER TABLE "ConsentTextVersion" ENABLE TRIGGER "ConsentTextVersion_is_not_deletable";

  RAISE NOTICE
    'ConsentTextVersion: two versions published, an UPDATE REFUSED, a DELETE REFUSED, a blank '
    'section REFUSED, a duplicate number REFUSED. Owner decision 189 ruling 3 is enforced by the '
    'database.';
END $$;
