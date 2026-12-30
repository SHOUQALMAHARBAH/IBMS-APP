'use client';

import { useLanguage } from '../../lib/i18n/language-context';
import { formatDate } from '../../lib/i18n/format';
import type { ConsentTextView } from '../../lib/pdpl/consent-text-api';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import { PaperUpload } from '../paper/PaperUpload';
import {
  consentBoxLabelStyle,
  consentBoxNoteStyle,
  consentChannelRowStyle,
  consentSectionBodyStyle,
  consentSectionHeadingStyle,
  consentTextPanelStyle,
} from './consent.styles';

/**
 * 🔴 OWNER DECISION 189 + 173 §و — THE THREE PIECES OF TAKING A CONSENT.
 *
 * All three live here rather than inside `/consent/page.tsx` for one reason: decision 154 puts the
 * same capture on MORE THAN ONE touchpoint (Part D §5.1 wired five of seven), so the shown text,
 * the two boxes and the channel are things several screens will need to render identically. Three
 * bespoke copies would be three places where «unticked» or «two separate rows» could be answered
 * differently — and the box that silently became required would be the one nobody tested.
 *
 * ⛔ AND NOT ONE ARABIC WORD IS WRITTEN HERE. Every string is a key: her rows 17, 24, 25, 26 and
 * 27 are the customer-facing text (24, 25 and 26 are her form `PRIV-FRM-04` verbatim), and the
 * section headings are her ruling 3's own words. This file decides layout and nothing else, which
 * is `Pipeline`'s rule one module over.
 */

/**
 * THE TEXT THE CUSTOMER IS SHOWN — her ruling 1's «النصّ يُعرَض للعميل».
 *
 * ⚠️ IT RENDERS THE VERSION IN FORCE AND SAYS WHICH IT IS. The version number is not decoration:
 * the consent about to be recorded will point at it, so a reader who later asks «what did this
 * customer see» is looking at the same number on both records.
 *
 * ⛔ AND WITH NO PUBLISHED TEXT IT RENDERS NOTHING AND THE CONTROL IS INERT — the capture refuses
 * on the wire too, with her row 28's sentence. Two layers, because a screen that merely hid the
 * button would leave the api accepting a consent from any other caller.
 */
export function ConsentTextShown({ text }: { text: ConsentTextView | null }) {
  const { t, language } = useLanguage();

  /*
   * ⚠️ NULLISH ON **BOTH** LEVELS, and the FOURTH instance of this defect in one batch was the
   * inner one — in this very function, under a comment warning about the outer one.
   *
   * `text == null` was right and `text.inForce === null` was not. `consent.spec.ts` registers
   * `http://localhost:4000/consent**` for a sub-test, which Playwright prefers over the earlier
   * exact handlers — so `/consent-text` was answered with an ARRAY, `inForce` was `undefined`,
   * `undefined === null` was false, and the next line read `.versionNumber` off nothing. A throw
   * in a render unmounts the whole tree, so the failure was «cell not found» in the consent RECORDS
   * table: an assertion about a page that no longer existed.
   *
   * ⟶ THE LESSON THIS BATCH KEEPS RE-LEARNING is that writing the rule down is not applying it. The
   *   check is `== null` at every level a wire-shaped value is walked, and the glob that caused it
   *   is fixed in the spec too — two independent reasons, because the next stale fixture will not
   *   announce itself either.
   */
  if (text == null || text.inForce == null) {
    return null;
  }
  const v = text.inForce;
  const ar = language === 'AR';

  return (
    <div style={consentTextPanelStyle} data-consent-text-shown="">
      <p style={consentSectionHeadingStyle} data-consent-text-version="">
        {t('consentTextInForce', {
          رقم: String(v.versionNumber),
          الاسم: v.publishedByNameShown,
          التاريخ: formatDate(v.publishedAt, language),
        })}
      </p>
      <Section
        heading={t('consentTextSectionPurpose')}
        body={ar ? v.purposeAr : v.purposeEn}
        fallbackAr={v.purposeAr}
      />
      <Section
        heading={t('consentTextSectionDataCategories')}
        body={ar ? v.dataCategoriesAr : v.dataCategoriesEn}
        fallbackAr={v.dataCategoriesAr}
      />
      <Section
        heading={t('consentTextSectionSharingParties')}
        body={ar ? v.sharingPartiesAr : v.sharingPartiesEn}
        fallbackAr={v.sharingPartiesAr}
      />
    </div>
  );
}

/**
 * One section of the text.
 *
 * ⛔ AN ENGLISH READER WITH NO ENGLISH SECTION IS TOLD SO, and is NOT shown the Arabic silently.
 * The migration's header records why this is not the branch-name fallback: a name read in the wrong
 * script is an inconvenience, and a consent text read in a script the customer does not have is not
 * consent at all. ⚠️ The Arabic is still rendered BELOW the notice, because an officer sitting with
 * an English-speaking customer needs to be able to read it out — hiding it would make the office
 * unable to take the consent at all, which helps nobody.
 */
function Section({
  heading,
  body,
  fallbackAr,
}: {
  heading: string;
  body: string | null;
  fallbackAr: string;
}) {
  const { t } = useLanguage();
  return (
    <div data-consent-text-section="">
      <h4 style={consentSectionHeadingStyle}>{heading}</h4>
      {body === null ? (
        <>
          <p style={consentBoxNoteStyle} data-consent-text-english-missing="">
            {t('consentTextEnglishMissing')}
          </p>
          <p style={consentSectionBodyStyle} dir="rtl" lang="ar">
            {fallbackAr}
          </p>
        </>
      ) : (
        <p style={consentSectionBodyStyle}>{body}</p>
      )}
    </div>
  );
}

/**
 * HER ROWS 17, 24, 25 AND 26 — TWO SEPARATE, UNTICKED BOXES AND THE WITHDRAWAL LINE.
 *
 * ⛔ NEITHER BOX IS `required` AND NEITHER IS `defaultChecked`. The privacy standard's §6.3:
 * consent is «بإجراء إيجابي واضح … مربّع غير محدَّد مسبقاً», and «لا تجميع: موافقة العقد لا تُدمَج
 * مع موافقة التسويق في مربّع واحد». A required marketing box IS the bundling.
 *
 * ⚠️ AND ROW 24 SITS UNDER BOX 1, WHERE SHE PUT IT — «تحت المربّع الأول». It is the rule said to
 * the customer rather than only enforced in code, which is the half an auditor reads.
 */
export function ConsentBoxes({
  officeName,
  processing,
  marketing,
  onProcessing,
  onMarketing,
}: {
  /** The office's own name — her row 17's slot, and she chose «ب»: the office's own name. */
  officeName: string;
  processing: boolean;
  marketing: boolean;
  onProcessing: (next: boolean) => void;
  onMarketing: (next: boolean) => void;
}) {
  const { t } = useLanguage();

  /*
   * 🔴 NO OFFICE NAME, NO BOXES — and `consent.spec.ts` found this by rendering the first version's
   * accessible name as «I consent to processing my…», with her row 17's slot EMPTY.
   *
   * MEASURED: `/auth/me`'s `organizationName` is declared `nullable: true`, so this is a real
   * production state rather than a fixture artefact. ⟶ A consent statement that names nobody is not
   * consent, so the boxes do not render and the reader is told why.
   *
   * ⛔ AND HER OPTION «أ» IS NOT USED AS A FALLBACK. Her own question offered «قيام المكتب» — the
   * generic word — and she chose «ب», the office's own name, because «العميل ما يفكّر إنه بيوافق
   * لشركة التأمين». Substituting the option she rejected would be overruling her by default.
   */
  if (officeName.trim() === '') {
    return (
      <p role="status" data-consent-office-name-missing="">
        {t('consentOfficeNameMissing')}
      </p>
    );
  }

  return (
    <div data-consent-boxes="">
      <label style={consentBoxLabelStyle}>
        <input
          type="checkbox"
          checked={processing}
          onChange={(e) => onProcessing(e.target.checked)}
          data-consent-box="processing"
        />
        <span>{t('consentBoxProcessing', { 'اسم المكتب': officeName })}</span>
      </label>
      <p style={consentBoxNoteStyle} data-consent-box-note="">
        {t('consentBoxProcessingNote')}
      </p>

      <label style={consentBoxLabelStyle}>
        <input
          type="checkbox"
          checked={marketing}
          onChange={(e) => onMarketing(e.target.checked)}
          data-consent-box="marketing"
        />
        <span>{t('consentBoxMarketing')}</span>
      </label>

      {/* HER ROW 26 — under BOTH boxes, as she places it. Her form `PRIV-FRM-04` verbatim. */}
      <p style={consentBoxNoteStyle} data-consent-withdrawal-note="">
        {t('consentWithdrawalNote')}
      </p>
    </div>
  );
}

/** Her row 27's three channels, ratified by decision 154. */
const CHANNELS = [
  { value: 'IN_PERSON', key: 'consentChannelInPerson' },
  { value: 'PHONE', key: 'consentChannelPhone' },
  { value: 'SIGNED_FORM', key: 'consentChannelSignedForm' },
] as const;

/**
 * HER ROW 27 — THE CHANNEL, BY ONE PRESS («القناة بكبسة»).
 *
 * ⛔ RADIO INPUTS AND NOT A `<select>`, and the difference is not cosmetic: a select arrives with a
 * value already showing, which for «how was this consent obtained» is a statement nobody made. A
 * radio group starts with NOTHING chosen, so the record button stays inert until somebody chooses —
 * which is the same positive-act requirement the two boxes above carry.
 *
 * ⛔ AND THERE IS NO FOURTH OPTION AND NO «OTHER». Decision 154 ratified three; an «other» would be
 * a channel nobody can audit, and inventing a fourth word is what decision 125 forbids.
 */
export function ConsentChannelChoice({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (next: string) => void;
}) {
  const { t } = useLanguage();
  return (
    <fieldset style={consentChannelRowStyle} data-consent-channel="">
      <legend style={consentSectionHeadingStyle}>
        {t('consentChannelLabel')}
      </legend>
      {CHANNELS.map((c) => (
        <label key={c.value} style={consentBoxLabelStyle}>
          <input
            type="radio"
            name="consent-channel"
            value={c.value}
            checked={value === c.value}
            onChange={() => onChange(c.value)}
            data-consent-channel-option={c.value}
          />
          <span>{t(c.key)}</span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * OWNER DECISION 242/4 — THE PAPER HE SIGNED, WHERE THE OFFICE HAS ONE.
 *
 * Optional, on every screen that takes a consent, so it lives beside the other three pieces. The
 * paper is uploaded the moment it is chosen and named by its id when the consent is recorded.
 *
 * ⛔ It is the signed consent PAPER and never a call recording: decision 189 ruling 2 stands, and a
 * consent taken by telephone still records a channel and nothing else.
 */
export function ConsentSignedPaper({
  value,
  onChange,
  onBusyChange,
  formAddress,
  name = 'signedPaper',
  testId = 'consent-signed-paper',
}: {
  value: UploadedPaper | null;
  onChange: (paper: UploadedPaper | null) => void;
  /** While the file is on its way the consent is not recorded: the caller keeps its buttons inert. */
  onBusyChange: (busy: boolean) => void;
  /** Where this box stands inside the app: the bell opens it again for a paper left behind. */
  formAddress: string;
  /** Its own name where several consents are taken on one screen. */
  name?: string;
  testId?: string;
}) {
  const { t } = useLanguage();
  return (
    <PaperUpload
      label={t('m18bConsentSignedPaper')}
      name={name}
      value={value}
      onChange={onChange}
      onBusyChange={onBusyChange}
      formAddress={formAddress}
      testId={testId}
    />
  );
}
