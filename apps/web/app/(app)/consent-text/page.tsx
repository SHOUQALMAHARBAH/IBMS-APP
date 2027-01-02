'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, ErrorState } from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { SettingsPage } from '../../../components/templates';
import { useLanguage } from '../../../lib/i18n/language-context';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { formatDate } from '../../../lib/i18n/format';
import {
  getConsentText,
  publishConsentText,
  type ConsentTextView,
} from '../../../lib/pdpl/consent-text-api';
import { MandateTextPane } from '../../../components/mandate/MandateTextPane';
import {
  consentBoxNoteStyle,
  consentEditorSectionStyle,
  consentEditorTextareaStyle,
  consentSectionBodyStyle,
  consentSectionHeadingStyle,
  consentTextPanelStyle,
} from '../../../components/compliance/consent.styles';
import { TypedDraft } from '../../../components/drafts/TypedDraft';

/**
 * 🔴 OWNER DECISION 189 — THE OFFICE WRITES ITS OWN CONSENT TEXT HERE.
 *
 * «لازم يكون يتعدل ما بدي اشي ستاتيك كل مكتب بيكتب الي بده اياه زي النموذج.»
 *
 * ## THE FORM IS PRE-FILLED FROM THE VERSION IN FORCE, AND THAT IS THE WHOLE DESIGN
 *
 * Her ruling 3 says «كل تعديل يصنع إصداراً جديداً», so there is no «edit» verb — but an
 * administrator fixing one sentence should not have to retype the other two sections. ⟶ The form
 * starts as a copy of the version in force, so EDITING is the ordinary act and the versioning is
 * the consequence, which is what her wording describes rather than a mechanism a reader has to
 * learn.
 *
 * ⛔ AND THE OLD VERSIONS ARE SHOWN BELOW, read-only, with who published each and when. They
 * cannot be edited or removed — two database triggers refuse both — and a reader asking «what did
 * this customer see» finds the version number on the consent record and the text here.
 *
 * ## TWO CODES, AND THE READ IS THE WIDER ONE
 *
 * MEASURED: the read is `consent.manage` (CLAIMS_OFFICER, DATA_PROTECTION_OFFICER,
 * PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER) and the publish is
 * `consent-text.publish`, which NO seeded role holds — her ruling 4 and decision 131.
 *
 * ⟶ So this screen is READABLE by the four capture roles and WRITABLE by nobody until an office
 *   grants the code. The directive's rule applies: a control a role cannot use does not exist on
 *   their screen, so the editor renders only for a holder. ⚠️ And the «no published text» state
 *   is the one every office is in on day one — her rows 28 and 29 exist to word it.
 */
export default function ConsentTextPage() {
  const { t, language } = useLanguage();
  const { user, isLoading } = useAuth();
  const router = useRouter();
  /*
   * 🔴 AN ANY-OF — OWNER DECISION 199 RULING 2, ITEM 9, and decision 170 ruling 1: the screen's
   * own permission opens the screen.
   *
   * This read `consent.manage` alone, on the stated grounds that `consent-text.publish` «reaches
   * NOBODY». Decision 196 then granted it to the office administrator in the two demo offices'
   * seed — a role that does NOT hold `consent.manage` — so the one reader who can publish the
   * office's consent text met «ليست لديك صلاحية…» on the screen that publishes it.
   *
   * ⛔ A PAGE AND ROUTE WIDENING, NEVER A GRANT: nobody gains a code, the four capture roles are
   * untouched, and the WRITE below is still `consent-text.publish` alone.
   */
  const canReadConsent =
    !!user &&
    (hasPermission(user, 'consent.manage') ||
      hasPermission(user, 'consent-text.publish'));
  // Module 4 item 2 — the mandate text is written beside the consent text, by whoever holds its code.
  const canPublishMandate =
    !!user && hasPermission(user, 'mandate-text.publish');
  const canRead = canReadConsent || canPublishMandate;
  /*
   * 🔴 HER RULING 4's CODE. ⚠️ The note that «no seeded role holds it» was true when written and
   * decision 196 ended it: the office administrator holds it in the two demo offices' seed. The
   * editor exists on THEIR screen and on nobody else's, which is the directive's rule working
   * rather than a gap.
   */
  const canPublish = !!user && hasPermission(user, 'consent-text.publish');

  const [view, setView] = useState<ConsentTextView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [chosenTab, setTab] = useState<string>('inForce');

  const [purposeAr, setPurposeAr] = useState('');
  const [purposeEn, setPurposeEn] = useState('');
  const [dataCategoriesAr, setDataCategoriesAr] = useState('');
  const [dataCategoriesEn, setDataCategoriesEn] = useState('');
  const [sharingPartiesAr, setSharingPartiesAr] = useState('');
  const [sharingPartiesEn, setSharingPartiesEn] = useState('');

  const load = useCallback(async () => {
    try {
      const next = await getConsentText();
      setView(next);
      setLoadError(null);
      /*
       * PRE-FILL FROM THE VERSION IN FORCE — see the header. ⚠️ `?? ''` on the English halves
       * because they are nullable on the wire and a `null` in a controlled textarea is React's
       * uncontrolled-input warning plus a field that cannot be typed into.
       */
      if (next.inForce !== null) {
        setPurposeAr(next.inForce.purposeAr);
        setPurposeEn(next.inForce.purposeEn ?? '');
        setDataCategoriesAr(next.inForce.dataCategoriesAr);
        setDataCategoriesEn(next.inForce.dataCategoriesEn ?? '');
        setSharingPartiesAr(next.inForce.sharingPartiesAr);
        setSharingPartiesEn(next.inForce.sharingPartiesEn ?? '');
      }
    } catch (err) {
      setView(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'consentTextRefusalAct', 'consent.manage')
          : actionErrorText(err, t, 'consentTextLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user || !canReadConsent) return;
    /*
     * ⚠️ THE ASYNC IIFE IS THE HOUSE FORM FOR AN EFFECT-BODY LOAD and the reason is
     * `react-hooks/set-state-in-effect`, which is an ERROR here: it refuses a direct call to an
     * async `useCallback` that sets state, without modelling the `await` that precedes every
     * setState in `load`. The 100 screens that load in an effect all wrap it this way —
     * ⛔ not an `eslint-disable`, and ⛔ not a rule config change.
     */
    void (async () => {
      await load();
    })();
  }, [user, canReadConsent, load]);

  async function publish(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setActionError(null);
    try {
      await publishConsentText({
        purposeAr,
        /*
         * ⚠️ OMITTED WHEN BLANK rather than sent as `''`. The DTO's English fields are
         * `@IsOptional() @MinLength(1)`, so an empty string is a VALIDATION FAILURE while an absent
         * field is «this office has not written an English section» — which is the state the
         * capture screen then reports to an English reader.
         */
        ...(purposeEn.trim() === '' ? {} : { purposeEn: purposeEn.trim() }),
        dataCategoriesAr,
        ...(dataCategoriesEn.trim() === ''
          ? {}
          : { dataCategoriesEn: dataCategoriesEn.trim() }),
        sharingPartiesAr,
        ...(sharingPartiesEn.trim() === ''
          ? {}
          : { sharingPartiesEn: sharingPartiesEn.trim() }),
      });
      await load();
    } catch (err) {
      setActionError(actionErrorText(err, t, 'consentTextLoadError'));
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !user) return null;
  if (!canRead) {
    return (
      <main style={pageStackStyle}>
        <h1>{t('consentTextHeading')}</h1>
        <ErrorState
          title={permissionRefusal(
            t,
            'consentTextRefusalAct',
            'consent.manage',
          )}
        />
      </main>
    );
  }

  const tabs = [
    ...(canPublish
      ? [{ key: 'inForce', label: t('consentTextPublish'), count: null }]
      : []),
    ...(canReadConsent
      ? [
          {
            key: 'series',
            label: t('consentTextSeriesHeading'),
            count: view === null ? null : Math.max(view.series.length - 1, 0),
          },
        ]
      : []),
    ...(canPublishMandate
      ? [
          { key: 'mandate', label: t('m4TextTab'), count: null },
          { key: 'collection', label: t('m4TextCollection'), count: null },
        ]
      : []),
  ];
  const tab = tabs.some((option) => option.key === chosenTab)
    ? chosenTab
    : tabs[0].key;
  // What stands above the consent tabs says nothing about a mandate, so it leaves with them.
  const onConsent = tab === 'inForce' || tab === 'series';

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        // A reader who writes only the mandate's text is not told about a text he cannot open.
        title={t(canReadConsent ? 'consentTextHeading' : 'm4TextTab')}
        description={onConsent ? t('consentTextIntro') : t('m4TextIntro')}
        /*
         * ⛔ NO CREATE CONTROL IN THE HEADER. Publishing a new version is the EDITOR's own
         * submit -- a form whose three bilingual sections must all be filled before it is legal
         * to press -- so a button at the top edge would either duplicate it or open a panel the
         * editor is already the panel for.
         */
        /*
         * ⚠️ THE PUBLISH TAB EXISTS ONLY FOR A READER WHO MAY PUBLISH, which is the frontend
         * directive's own rule — a strip offering «نشر إصدار جديد» to somebody who cannot is a
         * control that refuses, and this code reaches nobody until an office grants it (196).
         *
         * ⛔ AND THE IN-FORCE NOTICE IS NOT A PANE. It is the screen's current state and it is
         * true under either tab, so it renders above both rather than inside one.
         */
        tabs={tabs}
        activeTab={tab}
        onSelectTab={(key) => setTab(key)}
        tabStripLabel={t(canReadConsent ? 'consentTextHeading' : 'm4TextTab')}
      >

        {tab === 'mandate' || tab === 'collection' ? (
          <MandateTextPane
            key={tab}
            kind={tab === 'mandate' ? 'MANDATE' : 'CLAIMS_COLLECTION'}
            canPublish={canPublishMandate}
          />
        ) : null}

        {onConsent && loadError ? <ErrorState title={loadError} /> : null}

        {/*
          🔴 HER ROW 29's STATE, WORDED — and the sentence is the ENGINEER's, which is reported rather
          than hidden.

          Her row 29 reads «لا يوجد نصّ موافقة منشور لـ«{نقطة التماس}»…» and «{نقطة التماس}» is a
          TOUCHPOINT. Her decision 189 ruling 3, later the same day, makes the consent text the
          OFFICE's — one text per office, no per-touchpoint version — so there is no touchpoint to
          name. ⛔ Her sentence is not edited and half of it is not sliced; this is an engineer
          sentence about the object her later ruling created, registered in
          `docs/arabic-written-by-engineer.md`, and row 29 is reported as an empty cell.
        */}
        {onConsent && view !== null && view.inForce === null ? (
          <p role="status" data-consent-text-none="">
            {canPublish ? t('consentTextAdminNotice') : t('consentTextNoneYet')}
          </p>
        ) : null}

        {onConsent && view?.inForce != null ? (
          <div style={consentTextPanelStyle} data-consent-text-in-force="">
            <p style={consentSectionHeadingStyle}>
              {t('consentTextInForce', {
                رقم: String(view.inForce.versionNumber),
                الاسم: view.inForce.publishedByNameShown,
                التاريخ: formatDate(view.inForce.publishedAt, language),
              })}
            </p>
          </div>
        ) : null}

        {/*
          THE EDITOR — only for a holder of her ruling 4's code, which is nobody until an office
          grants it. `frontend-ux-directive.md`: a control a role cannot use does not exist on their
          screen.
        */}
        {tab === 'inForce' && canPublish ? (
          <form onSubmit={publish} data-consent-text-editor="">
            <TypedDraft />
            <Section
              heading={t('consentTextSectionPurpose')}
              ar={purposeAr}
              en={purposeEn}
              onAr={setPurposeAr}
              onEn={setPurposeEn}
              field="purpose"
            />
            <Section
              heading={t('consentTextSectionDataCategories')}
              ar={dataCategoriesAr}
              en={dataCategoriesEn}
              onAr={setDataCategoriesAr}
              onEn={setDataCategoriesEn}
              field="dataCategories"
            />
            <Section
              heading={t('consentTextSectionSharingParties')}
              ar={sharingPartiesAr}
              en={sharingPartiesEn}
              onAr={setSharingPartiesAr}
              onEn={setSharingPartiesEn}
              field="sharingParties"
            />
            {actionError ? <ErrorState title={actionError} /> : null}
            {/*
              ⚠️ THE `Button` PRIMITIVE, AND `check:raw-controls` ASKED FOR IT BY NAME — SCREEN 406 →
              407 on this one control. ⛔ The budget was not raised: that ratchet may only fall, and a
              new control on a new screen is exactly the case the primitive exists for.
            */}
            <Button
              type="submit"
              variant="primary"
              loading={busy}
              disabled={
                purposeAr.trim() === '' ||
                dataCategoriesAr.trim() === '' ||
                sharingPartiesAr.trim() === ''
              }
              /*
               * ⚠️ AND IT SAYS WHY IT IS INERT, which `aria-disabled` makes reachable — a reason on a
               * natively `disabled` element is a sentence nobody can read (message 65 §9). The
               * database CHECK refuses a blank section too, so a press that got through would
               * surface a constraint violation instead of this sentence.
               */
              disabledReason={t('consentTextAllSectionsRequired')}
            >
              {t('consentTextPublish')}
            </Button>
          </form>
        ) : null}

        {/*
          THE SERIES — her ruling 3's «الإصدار القديم لا يُعدَّل ولا يُحذَف», visible.

          ⛔ READ-ONLY WITH NO CONTROL OF ANY KIND, which is structural rather than styling: the
          client offers no update and no delete, and two database triggers refuse both. A reader
          asking whether an old version can be altered can answer from this screen's own absence of a
          button.
        */}
        {tab === 'series' &&
        view !== null &&
        view.series.length > 1 ? (
          <section data-consent-text-series="">
            {/*
              ⚠️ NO `<h2>` -- THE TAB CARRIES THE WORD (153/1). It was a heading over a block
              stacked below the editor, so «الإصدارات السابقة» and the screen's own name sat in
              one viewport with the live text between them.
            */}
            {view.series.slice(1).map((v) => (
              <div key={v.id} style={consentTextPanelStyle}>
                <p style={consentSectionHeadingStyle}>
                  {t('consentTextInForce', {
                    رقم: String(v.versionNumber),
                    الاسم: v.publishedByNameShown,
                    التاريخ: formatDate(v.publishedAt, language),
                  })}
                </p>
                <p style={consentSectionBodyStyle}>
                  {language === 'AR' ? v.purposeAr : (v.purposeEn ?? v.purposeAr)}
                </p>
              </div>
            ))}
          </section>
        ) : null}
      </SettingsPage>
    </main>
  );
}

/** One section's two editors — the Arabic required, the English optional. */
function Section({
  heading,
  ar,
  en,
  onAr,
  onEn,
  field,
}: {
  heading: string;
  ar: string;
  en: string;
  onAr: (next: string) => void;
  onEn: (next: string) => void;
  field: string;
}) {
  const { t } = useLanguage();
  return (
    <div style={consentEditorSectionStyle}>
      <h3 style={consentSectionHeadingStyle}>{heading}</h3>
      <label>
        {t('consentTextArabicLabel')}
        <textarea
          style={consentEditorTextareaStyle}
          dir="rtl"
          lang="ar"
          value={ar}
          onChange={(e) => onAr(e.target.value)}
          data-consent-text-field={`${field}Ar`}
          required
        />
      </label>
      <label>
        {t('consentTextEnglishLabel')}
        <textarea
          style={consentEditorTextareaStyle}
          dir="ltr"
          lang="en"
          value={en}
          onChange={(e) => onEn(e.target.value)}
          data-consent-text-field={`${field}En`}
        />
      </label>
    </div>
  );
}
