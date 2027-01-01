'use client';

/**
 * MESSAGE 74 ROW 5 — THE DIRECTORY CARD OPENS A DETAIL PANEL.
 *
 * Message 70, verbatim: *«company (directory card opens a detail panel: e-mails and website as
 * links, every value labelled)»*, and her walk in full:
 *
 *   *«دليل الشركات بدي اياه كل كارت لشركة صح بس لما اضغط ع وحدة منهم تظهرلي شاشة أكبر فيها كل
 *   المعلومات بخط أوضح و فيو كل المعلومات بشكل مرتب و هاي القيمة لشو يعني يكون محطوط عناوين بريد
 *   الكتروني موقع الشركة الالكتروني و يكون رابط اضغط عليه يفتحلي الموقع»*
 *
 * ## 🔴 «هاي القيمة لشو» IS THE WHOLE REQUIREMENT, AND IT WAS LITERALLY TRUE
 *
 * The card drew the three contact values as a BARE BULLET LIST — a phone number, an address and a
 * URL under one another with nothing saying which was which. «What is this value for» is the
 * question an unlabelled list produces, and «every value labelled» is her answer to it.
 *
 * ## ⛔ AND THE LINKS ARE REAL LINKS, WITH THE SCHEME CHOSEN PER FIELD
 *
 * `mailto:` for an address, `tel:` for a number, and the website opened in a new tab with
 * `rel="noreferrer"` — ⚠️ a cross-office directory entry is a URL *another office typed*, so it is
 * untrusted input: `noreferrer` keeps this product's URL out of the referrer and `noopener` denies
 * the opened page a handle on this window.
 *
 * ⛔ AND A WEBSITE WITHOUT A SCHEME IS NOT LINKED. «jicjo.test» as an `href` is a RELATIVE path —
 * the browser would resolve it against this app and navigate to `/insurer-directory/jicjo.test`.
 * A link that silently goes somewhere else in the product is worse than text, so the value is
 * shown plainly when it is not an absolute `http(s)` URL.
 *
 * ## ⛔ NOT ONE WORD OF NEW ARABIC
 *
 * Every label is an `insDetail*Label` key `/insurers/[id]` already ships for the same field. ⚠️ A
 * directory using different words for a company's phone than the record screen does would be two
 * vocabularies for one company.
 */

import { Ltr } from '../ui/Ltr';
import { useLanguage } from '../../lib/i18n/language-context';
import type { DirectoryEntry } from '../../lib/insurer/insurer-directory-api';
import { Button } from '../ui/Button';
import { SidePanel } from '../ui/SidePanel';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  directoryPanelGridStyle,
  directoryPanelLabelStyle,
  directoryPanelValueStyle,
} from './insurer.styles';

/** An absolute `http(s)` URL, which is the only thing safe to put in an `href`. See the header. */
function absoluteUrl(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <dt style={directoryPanelLabelStyle}>{label}</dt>
      <dd style={directoryPanelValueStyle}>{children}</dd>
    </>
  );
}

export function InsurerDirectoryPanel({
  entry,
  structureLabelKey,
  onClose,
  onAdd,
  error = null,
}: {
  /** `null` closes the panel. The caller holds which card is open. */
  entry: DirectoryEntry | null;
  structureLabelKey: (entry: DirectoryEntry) => TranslationKey | null;
  onClose: () => void;
  /**
   * `null` for a reader without `insurer.create`.
   *
   * ⛔ A PROP RATHER THAN A PERMISSION READ: the screen already decides whether its own top-edge
   * «+ إضافة شركة تأمين» exists, and two reads of one code are two places for them to disagree.
   */
  onAdd: ((entry: DirectoryEntry) => void) | null;
  /**
   * 🔴 WHY ADDING THIS COMPANY DID NOT WORK — WALK 2 ROW 19's RULE ON THIS PANEL.
   *
   * The «أضف» button at the foot posts, and a refusal rendered by the screen behind this panel is
   * behind `panelScrim`. ⟶ The caller hands the refusal here, where the button is.
   */
  error?: string | null;
}) {
  const { t, language } = useLanguage();
  const name = entry
    ? ((language === 'AR' ? entry.nameAr : entry.name) ??
      entry.name ??
      entry.nameAr ??
      '')
    : '';
  const structure = entry ? structureLabelKey(entry) : null;
  const website = absoluteUrl(entry?.companyWebsite ?? null);

  return (
    <SidePanel
      open={entry !== null}
      heading={name}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={error}
      testId="insurer-directory-panel"
      footer={
        entry && onAdd ? (
          <Button
            data-testid="insurer-directory-panel-add"
            onClick={() => onAdd(entry)}
          >
            {t('insAddCompanyButton')}
          </Button>
        ) : null
      }
    >
      {entry ? (
        <dl
          style={directoryPanelGridStyle}
          data-testid="insurer-directory-panel-values"
        >
          {/* ⚠️ BOTH NAMES WHEN THEY DIFFER. The heading carries the reader's language; a company
              registered under an English legal name is found by that name, and hiding it here
              would make the panel less useful than the card it replaced. */}
          {entry.nameAr && entry.name && entry.nameAr !== entry.name ? (
            /*
             * ⚠️ THE LABEL FOLLOWS THE NAME, NOT THE READER. The heading already carries the name in
             * the reader's own language, so this row is the OTHER one — and an Arabic reader sees
             * the English name under «الاسم القانوني (إنجليزي)» while an English reader sees the
             * Arabic name under «Legal name (Arabic)». A single label here would have been wrong
             * for exactly one of the two languages, which is the half nobody tests.
             */
            <Row
              label={t(
                language === 'AR'
                  ? 'insNewLegalNameLabel'
                  : 'insNewLegalNameArLabel',
              )}
            >
              <bdi>{language === 'AR' ? entry.name : entry.nameAr}</bdi>
            </Row>
          ) : null}
          {structure ? (
            <Row label={t('insDetailStructureLabel')}>{t(structure)}</Row>
          ) : null}
          {entry.companyPhone ? (
            <Row label={t('insDetailPhoneLabel')}>
              <a href={`tel:${entry.companyPhone.replace(/\s+/g, '')}`}>
                <Ltr>{entry.companyPhone}</Ltr>
              </a>
            </Row>
          ) : null}
          {entry.companyEmail ? (
            <Row label={t('insDetailEmailLabel')}>
              <a href={`mailto:${entry.companyEmail}`}>
                <Ltr>{entry.companyEmail}</Ltr>
              </a>
            </Row>
          ) : null}
          {entry.companyWebsite ? (
            <Row label={t('insDetailWebsiteLabel')}>
              {website ? (
                /* ⚠️ `noreferrer` AS WELL AS `noopener`: a directory entry is a URL another office
                   typed, so it is untrusted — one denies the opened page a handle on this window,
                   the other keeps this product's URL out of its referrer. */
                <a href={website} target="_blank" rel="noopener noreferrer">
                  <bdi>{entry.companyWebsite}</bdi>
                </a>
              ) : (
                /* ⛔ NOT LINKED. Without a scheme this is a RELATIVE path and the browser would
                   navigate inside this app. Shown, never linked. */
                <bdi>{entry.companyWebsite}</bdi>
              )}
            </Row>
          ) : null}
          {entry.companyCorrespondenceAddress ? (
            <Row label={t('insDetailAddressLabel')}>
              <bdi>{entry.companyCorrespondenceAddress}</bdi>
            </Row>
          ) : null}
          <Row label={t('insLinesLabel')}>
            {entry.lines.length === 0 ? (
              t('insLinesNone')
            ) : (
              <bdi>
                {entry.lines
                  .map((line) =>
                    language === 'AR' ? line.nameAr : line.nameEn,
                  )
                  .join(' · ')}
              </bdi>
            )}
          </Row>
        </dl>
      ) : null}
    </SidePanel>
  );
}
