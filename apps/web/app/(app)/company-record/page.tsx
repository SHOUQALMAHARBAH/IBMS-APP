'use client';

import { LtrOr } from '../../../components/ui/Ltr';
import { Ltr, ErrorState, Table, Td, Th, Tr } from '../../../components/ui';
import { organisationInitials } from '../../../lib/i18n/initials';
import { RecordPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { ApiError } from '../../../lib/auth/api-client';
import {
  fetchOwnRecord,
  type CompanyRecord,
  type NamedRow,
} from '../../../lib/company/company-record-api';

/**
 * MODULE 0-ب ITEM (f), COMPANY HALF — an insurance company's own registry record.
 *
 * ## READ-ONLY, AND IT SAYS SO BEFORE THE FIRST FIELD
 *
 * There is no form, no save and no client function for one. A company's registry record is what the
 * PROVIDER filed, and a company editing it here would make two sources of truth for a fact a
 * regulator reads. The intro states that correcting anything goes through the operator, because a
 * read-only screen that does not say why reads as a screen whose buttons are missing.
 *
 * ## THE 403 IS NOT A PERMISSION REFUSAL, SO IT DOES NOT USE `permissionRefusal`
 *
 * This route has no permission code — it asks whether the caller IS the company whose record it
 * shows, which is identity rather than capability (see `company-record.controller.ts`). So the
 * refusal names the ORGANIZATION TYPE and points a brokerage reader at their own licence screen,
 * rather than telling them to ask for a grant that does not exist. A refusal that sends somebody to
 * request a non-existent permission is worse than a bare 403.
 *
 * ## RECORD STATE SAYS WHAT WE HOLD AND MAKES NO FINDING ABOUT THE COMPANY
 *
 * Decision 88's rule four, written for the office registration pack and applying here unchanged. A
 * company licensed by the Central Bank already filed its certificate with the regulator, so our not
 * holding a copy is OUR gap. And "recorded" means the document's name, location and filer are
 * recorded — never that the file can be fetched, because this product has no object storage.
 */

const rowStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'minmax(12rem, 18rem) 1fr',
  gap: '0.5rem 1rem',
  padding: '0.3rem 0',
};
const labelStyle: CSSProperties = { color: 'var(--ink-muted)' };
const noteStyle: CSSProperties = {
  color: 'var(--ink-muted)',
  fontSize: '0.9rem',
  lineHeight: 1.6,
  marginTop: '0.75rem',
};
/**
 * The sentence that says what the licence standing IS and what it is NOT — derived rather than
 * stored, and gating nothing.
 *
 * ⚠️ Declared rather than stated inline, which is where it was. `role="status"`, never `alert`:
 * it is a description of a figure, not a finding about it.
 */
const derivedNoteStyle: CSSProperties = { color: 'var(--ink-secondary)' };

export default function CompanyRecordPage() {
  const { t, language } = useLanguage();
  const { user, isLoading } = useAuth();
  const router = useRouter();

  const [record, setRecord] = useState<CompanyRecord | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState('identity');

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  const load = useCallback(async () => {
    try {
      setRecord(await fetchOwnRecord());
      setLoadError(null);
    } catch (err) {
      setRecord(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? t('companyRecordRefusal')
          : t('companyRecordLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!user) return;
    // The house async-IIFE form. `void load()` inside an effect is a lint ERROR here.
    void (async () => {
      await load();
    })();
  }, [user, load]);

  /** Both names come over the wire and the SCREEN picks, because an Arabic name is nullable and the
   *  caller is the one that knows which language it is rendering — the `DetailPart` rule. */
  const named = (row: NamedRow | null) =>
    row ? (language === 'AR' ? (row.nameAr ?? row.nameEn) : row.nameEn) : null;

  const field = (
    labelKey: Parameters<typeof t>[0],
    value: string | null,
    /** A phone, an e-mail, an address on the web: read left to right in an Arabic line. */
    ltr = false,
  ) => (
    <div style={rowStyle} key={String(labelKey)}>
      <span style={labelStyle}>{t(labelKey)}</span>
      {/* An em dash would say "there is no such thing"; this says nobody has entered it, which is a
          different fact and the only one of the two that is actionable. */}
      <span>
        {value === null ? (
          t('companyNotRecorded')
        ) : ltr ? (
          <Ltr>{value}</Ltr>
        ) : (
          value
        )}
      </span>
    </div>
  );

  /*
   * ⚠️ THE FOUR TABS, DECLARED ONCE. ⛔ `count: null` on every one, because none of them is a
   * collection the reader opened the file to count — and `TabItem`'s own header is explicit that a
   * «0» beside a section name is «a measured claim about nothing».
   *
   * ⚠️ The licensed-lines tab is the one that COULD carry a count, and deliberately does not: the
   * figure is already a FACT on the record-state tab (`companyLicensedLineCount`), so a count on
   * the strip would be decision 153 ruling 1's two copies in one viewport.
   */
  const tabs = [
    { key: 'identity', label: t('companySectionIdentity'), count: null },
    { key: 'lines', label: t('companySectionLicensedLines'), count: null },
    { key: 'certificate', label: t('companySectionCertificate'), count: null },
    { key: 'state', label: t('companySectionRecordState'), count: null },
  ];

  if (!user) return null;

  if (loadError) {
    return (
      <main style={pageStackStyle}>
        <ErrorState title={loadError} data-testid="company-record-error" />
      </main>
    );
  }

  if (!record) {
    return (
      <main style={pageStackStyle}>
        <p role="status" data-testid="company-record-loading">
          {t('companyRecordLoading')}
        </p>
      </main>
    );
  }

  /*
   * ⚠️ THE LICENCE STANDING IS THE RECORD'S STATUS, which is what `RecordPage` draws beside the
   * name — and the three states keep the wording they shipped with.
   *
   * THREE STATES, and the third is worded as a fact about OUR RECORDS rather than about the
   * company: «we hold no licence term on record» is not «expired». Telling a company its licence
   * has expired when what is true is that nobody wrote one down is a false statement about its
   * regulatory standing — the `isCurrentlyLapsed === null` lesson from the broker side, where
   * collapsing the two reported an expiry nobody had recorded.
   *
   * ⛔ AND THE TONE FOLLOWS THAT DISTINCTION. `EXPIRED` is a `danger` and «nothing on record» is a
   * `neutral`, never a warning: the absence is a gap in our own filing, not a finding about them.
   */
  const standing = record.identity.licenseStanding.standing;
  const status =
    standing === 'CURRENT'
      ? { label: t('companyLicenseStandingCurrent'), tone: 'success' as const }
      : standing === 'EXPIRED'
        ? { label: t('companyLicenseStandingExpired'), tone: 'danger' as const }
        : { label: t('companyLicenseStandingNone'), tone: 'neutral' as const };

  const displayName =
    (language === 'AR'
      ? (record.identity.legalNameAr ?? record.identity.legalName)
      : record.identity.legalName) ?? t('companyNotRecorded');

  return (
    <main style={pageStackStyle}>
      {/*
        * `RecordPage` — owner decision 195 ruling 1, and this is the FIRST screen on it.
        *
        * ## 🔴 IT WAS A BARE `<h1>` OVER FOUR STACKED `<section>`s, EACH WITH ITS OWN `<h2>`
        *
        * Identity — thirty fields of it — then the licensed lines, then the certificate, then the
        * record state: four scrolls of page for four questions a reader asks one at a time, under
        * a head that agreed with no other screen's.
        *
        * ⟶ One tab strip over the same four, with the office's own legal name, its LICENCE
        * STANDING as the record's status, and the four figures a reader checks first as the facts
        * row.
        *
        * ## ⚠️ AND ITS WORKLIST ROW DECLARED `ListPage`, WHICH IS A TRANSCRIPTION MISMATCH I AM
        * REPORTING RATHER THAN BUILDING AROUND
        *
        * Her note against this route is «كل كارت لشركة صح بس لما اضغط ع وحدة منهم تظهرلي شاشة
        * أكبر» — each card per company is right, but pressing one should open a bigger screen.
        * **This screen shows ONE record and has no cards**: the cards-per-company screens are
        * `/insurers` and `/insurer-directory`. So the note describes a sibling, and the TEMPLATE
        * column — which is my transcription and not her words — is corrected to `RecordPage`,
        * which is what one record in four sections is.
        *
        * ⛔ HER NOTE IS NOT CHANGED, and ⛔ no cards were invented here to make this screen match
        * a sentence about another one. §5's own recorded lesson is that it was once worked from
        * the wrong list.
        *
        * ## ⛔ NO JOURNEY AND NO ACTIONS
        *
        * `journey: []` draws no bar, which is right: an office's own company record has no path it
        * is walked along. And it is READ-ONLY — every field is written by the provider's
        * registration, so a primary action here would be a control with nothing behind it.
        */}
      <RecordPage
        monogram={organisationInitials(displayName)}
        name={<bdi>{displayName}</bdi>}
        status={status}
        facts={[
          { label: t('companyCode'), value: record.identity.code ?? t('companyNotRecorded') },
          {
            label: t('companyInsurerLicenseNumber'),
            value: (
              <LtrOr
                value={record.identity.insurerLicenseNumber}
                fallback={t('companyNotRecorded')}
              />
            ),
          },
          {
            label: t('companyLicenseExpiresAt'),
            value: record.identity.licenseStanding.currentTerm
              ? formatDate(
                  record.identity.licenseStanding.currentTerm.expiresAt,
                  language,
                )
              : t('companyNotRecorded'),
          },
          {
            label: t('companyRegisteredAt'),
            value: formatDate(record.identity.registeredAt, language),
          },
        ]}
        primaryAction={null}
        moreActions={null}
        journey={[]}
        journeyLabels={null}
        tabs={tabs}
        activeTab={tab}
        onSelectTab={setTab}
        tabStripLabel={t('companyRecordHeading')}
      >
        {tab === 'identity' ? (
          <div data-testid="company-identity">
            <p style={noteStyle}>{t('companyRecordIntro')}</p>
            {field('companyLegalName', record.identity.legalName)}
            {field('companyLegalNameAr', record.identity.legalNameAr)}
            {field('companyShortName', record.identity.shortName)}
            {field('companyCode', record.identity.code)}
            {field(
              'companyNationalEstablishmentNo',
              record.identity.nationalEstablishmentNo,
            )}
            {field(
              'companyCommercialRegistrationNo',
              record.identity.commercialRegistrationNo,
            )}
            {field('companyTaxNumber', record.identity.taxNumber, true)}
            {field(
              'companyInsurerLicenseNumber',
              record.identity.insurerLicenseNumber,
            )}
            {/*
              BATCH 5 GROUP 7d — THE DERIVED LICENCE STANDING, on the company's own record and
              NOWHERE ELSE. It gates nothing: we hold no article gating an office's dealings with a
              company whose recorded licence has run out, and
              `insurance-company-license.inventory.spec.ts` asserts that no service refuses, warns
              or branches on it.

              ⚠️ THE STANDING ITSELF IS THE RECORD'S STATUS NOW, beside the name — so it is not
              repeated as a field here (decision 153 ruling 1). What stays is the SENTENCE below,
              which says what the standing is and what it is NOT.
            */}
            <p
              role="status"
              data-testid="company-license-standing-derived"
              style={derivedNoteStyle}
            >
              {t('companyLicenseStandingDerived')}
            </p>
            {record.identity.licenseStanding.currentTerm ? (
              <>
                {/*
                  🔴 BOTH OF THESE WERE ISO SLICES, AND `check:date-formatting` COULD NOT SEE THEM.
                  That gate's budget is ZERO and it reported zero — because it scanned LINE BY LINE
                  and `prettier` had wrapped `.slice(\n 0,\n 10,\n )` across four lines, so no
                  single line held the pattern. It reads the whole body now, and named both by line
                  the moment it could. ⟶ `formatDate`, which is decision 156 ruling 1's one shape
                  and also the reader's own day rather than the UTC one.
                */}
                {field(
                  'companyLicenseExpiresAt',
                  formatDate(
                    record.identity.licenseStanding.currentTerm.expiresAt,
                    language,
                  ),
                )}
                {field(
                  'companyLicenseIssuedAt',
                  record.identity.licenseStanding.currentTerm.issuedAt
                    ? formatDate(
                        record.identity.licenseStanding.currentTerm.issuedAt,
                        language,
                      )
                    : null,
                )}
                {field(
                  'companyLicenseTermCount',
                  String(record.identity.licenseStanding.termCount),
                )}
              </>
            ) : null}
            {field('companyLegalForm', named(record.identity.legalForm))}
            {field(
              'companyLicensingAuthority',
              named(record.identity.licensingAuthority),
            )}
            {field('companyBusinessModel', named(record.identity.businessModel))}
            {field('companyCountry', named(record.identity.country))}
            {field('companyCity', named(record.identity.city))}
            {field('companyAddress', record.identity.address)}
            {field('companyPhone', record.identity.phone, true)}
            {field('companyEmail', record.identity.email, true)}
            {field('companyWebsite', record.identity.website, true)}
            {field('companyQuotationEmail', record.identity.quotationEmail, true)}
            {field('companyClaimsEmail', record.identity.claimsEmail, true)}
            {field(
              'companyIntegrationMethod',
              record.identity.integrationMethod,
            )}
            {field(
              'companyRegisteredAt',
              formatDate(record.identity.registeredAt, language),
            )}
          </div>
        ) : null}

        {tab === 'lines' ? (
          <div data-testid="company-licensed-lines">
            {record.licensedLines.length === 0 ? (
              <p role="status" style={noteStyle}>
                {t('companyNoLicensedLines')}
              </p>
            ) : (
              <>
                {field(
                  'companyLicensedCategories',
                  record.licensedCategories.join(' · '),
                )}
                {/* ⚠️ `Table` AND ITS PRIMITIVES, where this was a raw `<table>` with its own
                    `tableStyle`/`thStyle`/`tdStyle` — three inline style objects for a shape the
                    design system already owns. */}
                <Table>
                  <thead>
                    <Tr>
                      <Th>{t('companyLineCode')}</Th>
                      <Th>{t('companyLineName')}</Th>
                      <Th>{t('companyLineCategory')}</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {record.licensedLines.map((line) => (
                      <Tr key={line.code}>
                        <Td>{line.code}</Td>
                        <Td>{named(line)}</Td>
                        <Td>
                          {t(ENUM_LABEL.InsuranceLineCategory[line.category])}
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </>
            )}
          </div>
        ) : null}

        {tab === 'certificate' ? (
          <div data-testid="company-certificate">
            {record.certificate ? (
              <>
                {field(
                  'companyCertificateFileName',
                  record.certificate.fileName,
                )}
                {field(
                  'companyCertificateRecordedAt',
                  formatDate(record.certificate.recordedAt, language),
                )}
              </>
            ) : (
              <p role="status" style={noteStyle}>
                {t('companyNoCertificate')}
              </p>
            )}
          </div>
        ) : null}

        {tab === 'state' ? (
          <div data-testid="company-record-state">
            {field(
              'companyCertificateOnRecord',
              record.recordState.certificateOnRecord
                ? t('companyYes')
                : t('companyNo'),
            )}
            {field(
              'companyLicensedLineCount',
              String(record.recordState.licensedLineCount),
            )}
            {/* The clause that may never become a finding about the company. */}
            <p style={noteStyle} data-testid="company-record-state-scope">
              {t('companyRecordStateScope')}
            </p>
          </div>
        ) : null}
      </RecordPage>
    </main>
  );
}
