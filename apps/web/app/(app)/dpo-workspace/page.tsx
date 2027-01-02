'use client';

import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { legalBasisWord } from '../../../lib/i18n/stored-value-words';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  getDpoWorkspaceSummary,
  spelledWait,
  type DpoWorkspaceSummary,
} from '../../../lib/pdpl/dpo-workspace-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  EmptyState,
  ErrorState,
  KeyValue,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../../../components/ui';
import { SettingsPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasAnyPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { ltrIsolate } from '../../../lib/i18n/bidi';
import {
  formatDate,
  formatDateTimeToMinute,
  formatNumber,
} from '../../../lib/i18n/format';
import { BreachClockBadge } from '../../../components/compliance-risk/BreachNoticesSection';
import type { BreachClock } from '../../../lib/compliance-risk/incident-api';
import Link from 'next/link';
import {
  cfHeadingStyle,
  cfStackStyle,
} from '../../../components/claim/claim-follow.styles';
import {
  countryInWords,
  useCustomerFormLists,
} from '../../../components/customer/CustomerFileInputs';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

const ROLES = ['dpo-workspace.view'];

/**
 * The three consent figures, on one line.
 *
 * ⚠️ This replaces `sectionStyle`, which gave every one of the six sections its own `2rem`
 * vertical margin — six blocks each spacing itself is «فش مسافة موحدة معهم» on one screen,
 * and the tab strip owns that spacing now.
 */
const consentFiguresStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-5)',
};

export default function DpoWorkspacePage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canView = hasAnyPermission(user, ROLES);
  const canOpenRequest = hasAnyPermission(user, ['dsr.handle', 'dsr.close']);
  const canOpenIncident = hasAnyPermission(user, ['incident.report']);

  const [summary, setSummary] = useState<DpoWorkspaceSummary | null>(null);
  const lists = useCustomerFormLists();
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState('consent');

  /* MODULE 11 item 10 — the hour it is due by, and where it stands. */
  const clockCell = (clock: BreachClock) => (
    <>
      {clock.dueAt ? `${formatDateTimeToMinute(clock.dueAt, language)} ` : null}
      <BreachClockBadge clock={clock} />
    </>
  );

  const load = useCallback(async () => {
    try {
      setSummary(await getDpoWorkspaceSummary());
      setLoadError(null);
    } catch (err) {
      setSummary(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'dpowRefusalAct', 'dpo-workspace.view')
          : actionErrorText(err, t, 'dpowLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  if (isLoading || !user) return null;

  /*
   * ⚠️ THE SIX TABS, DECLARED ONCE AND COUNTED FROM THE SAME READ AS THE PANELS.
   *
   * ⛔ `count` IS THE REGISTER'S OWN LENGTH where it has one, because on this screen the count IS
   * the information: a DPO opens the workspace to learn whether there is anything owed, and
   * «0» beside «قائمة طلبات أصحاب البيانات» is the answer rather than noise — which is exactly the
   * distinction `TabItem`'s own header draws between a record's file and the home screen.
   *
   * ⛔ AND THE CONSENT TAB'S COUNT IS `null`, because that panel is three FIGURES rather than a
   * collection — «0» over it would be a measured claim about nothing.
   *
   * ⚠️ AND THE SIX LABELS ARE THE SIX `<h2>`s THIS SCREEN ALREADY HAD. No new Arabic: the headings
   * became the strip.
   */
  const tabs = [
    { key: 'consent', label: t('dpowConsentStatus'), count: null },
    {
      key: 'dsr',
      label: t('dpowDsrQueue'),
      count: summary?.dsrQueue.length ?? null,
    },
    {
      key: 'incidents',
      label: t('dpowIncidentRegister'),
      count: summary?.incidentRegister.length ?? null,
    },
    {
      key: 'dpia',
      label: t('dpowDpiaRegister'),
      count: summary?.dpiaRegister.length ?? null,
    },
    {
      key: 'holds',
      label: t('dpowHoldRegister'),
      count: summary?.legalHoldRegister.length ?? null,
    },
    {
      key: 'transfers',
      label: t('dpowCbtRegister'),
      count: summary?.crossBorderTransferRegister.length ?? null,
    },
  ];

  return (
    <main style={pageStackStyle}>
      {/*
        * `SettingsPage` — owner decision 195 ruling 1, on a READ-ONLY workspace of six registers.
        *
        * ## 🔴 HER COMPLAINT IS THE SECOND HALF OF HER NOTE, AND THE FIRST HALF IS ANOTHER SCREEN'S
        *
        * «الاضافة فوق الجدول ولازم انزل لتحت عشان اكتشف شو بالشاشة» — the add is above the table,
        * and I have to scroll down to discover what is on the screen. **Measured: this screen has
        * no «add» at all** — every one of its six panels is read-only, and the registers are
        * written by `/dsr`, `/incidents`, `/dpia` and the two PDPL screens. So the first clause
        * describes a sibling; the second describes this screen exactly, and it is what the tab
        * strip answers: all six are NAMED at the top, with their counts, so discovering what is
        * here costs no scrolling.
        *
        * ⛔ Her note is left exactly as she wrote it in the worklist.
        *
        * ## ⛔ TABS AND NOT A GRID, WHICH IS THE `/retention-disposal` CALL AND NOT A PREFERENCE
        *
        * `/screening-health` got a GRID in this same message because its ten cards answer ONE
        * question and an operator needs two of them in view at once. These six do not: a DPO works
        * the DSR queue, then the incident register, then the holds — one subject at a time, which
        * is the `/retention-disposal` reader. ⛔ And five tables side by side on a grid would be
        * five horizontal scrollers, which is what the `minWidth: 40rem` on each of them says.
        *
        * ## ⚠️ AND THE FIVE RAW `<table>`s ARE `Table`
        *
        * Each carried its own `borderCollapse` and `minWidth` inline, inside its own
        * `overflowX: 'auto'` wrapper — five copies of one shape. `Table` owns both.
        */}
      <SettingsPage
        title={t('dpowHeading')}
        description={t('dpowIntro')}
        tabs={tabs}
        activeTab={tab}
        onSelectTab={setTab}
        tabStripLabel={t('dpowHeading')}
      >
        {loadError ? <ErrorState title={loadError} /> : null}

        {!canView ? null : !summary ? (
          loadError ? null : (
            <SkeletonList rows={4} label={t('dpowLoading')} />
          )
        ) : (
          <>
            {tab === 'consent' ? (
              <div style={consentFiguresStyle} data-dpow-consent="">
                <span>
                  {t('dpowConsentActive')} {summary.consentStatus.activeCount}
                </span>
                <span>
                  {t('dpowConsentWithdrawn')}{' '}
                  {summary.consentStatus.withdrawnCount}
                </span>
                <span>
                  {t('dpowConsentDeclined')}{' '}
                  {summary.consentStatus.declinedCount}
                </span>
              </div>
            ) : null}

            {tab === 'dsr' ? (
              <div style={cfStackStyle} data-testid="dpow-referral">
                <h2 style={cfHeadingStyle}>{t('c1pDpoReferral')}</h2>
                <KeyValue
                  rows={[
                    {
                      term: t('c1pDpoReferralMean'),
                      value: spelledWait(
                        summary.dsrReferral.averageMinutes,
                        t,
                        language,
                      ),
                    },
                    {
                      term: t('c1pDpoReferralCount'),
                      value: formatNumber(
                        summary.dsrReferral.referred,
                        language,
                      ),
                    },
                    {
                      term: t('c1pDpoReferralWaiting'),
                      value: formatNumber(
                        summary.dsrReferral.waiting,
                        language,
                      ),
                    },
                  ]}
                />
              </div>
            ) : null}
            {tab === 'dsr' ? (
              summary.dsrQueue.length === 0 ? (
                <EmptyState title={t('dpowNoOpenDsr')} />
              ) : (
                <Table data-pipeline-table="">
                  <thead>
                    <Tr>
                      <Th>{t('c1pDsrNumber')}</Th>
                      <Th>{t('dpowColType')}</Th>
                      <Th>{t('dpowColStatus')}</Th>
                      <Th>{t('dpowColSlaDue')}</Th>
                      <Th>{t('dpowColDaysUntilDue')}</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {summary.dsrQueue.map((d) => (
                      <Tr key={d.id}>
                        <Td data-cell-label={t('c1pDsrNumber')}>
                          {canOpenRequest && d.recordNumber ? (
                            <Link href={`/dsr/${d.id}`}>
                              {ltrIsolate(d.recordNumber)}
                            </Link>
                          ) : d.recordNumber ? (
                            ltrIsolate(d.recordNumber)
                          ) : (
                            t('commonEmptyField')
                          )}
                        </Td>
                        <Td data-cell-label={t('dpowColType')}>{t(ENUM_LABEL.DsrType[d.type])}</Td>
                        <Td data-cell-label={t('dpowColStatus')}>{t(ENUM_LABEL.DsrStatus[d.status])}</Td>
                        <Td data-cell-label={t('dpowColSlaDue')}>{formatDate(d.slaDueAt, language)}</Td>
                        <Td data-cell-label={t('dpowColDaysUntilDue')}>
                          {d.daysUntilDue < 0
                            ? t('dpowOverdueBy', {
                                days: Math.abs(d.daysUntilDue),
                              })
                            : t('dpowDaysLeft', { days: d.daysUntilDue })}
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              )
            ) : null}

            {tab === 'incidents' ? (
              summary.incidentRegister.length === 0 ? (
                <EmptyState title={t('dpowNoOpenIncidents')} />
              ) : (
                <Table data-pipeline-table="">
                  <thead>
                    <Tr>
                      <Th>{t('dpowColTitle')}</Th>
                      <Th>{t('dpowColSeverity')}</Th>
                      <Th>{t('dpowColStatus')}</Th>
                      <Th>{t('m11dDpowPeople')}</Th>
                      <Th>{t('m11dDpowUnit')}</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {summary.incidentRegister.map((i) => (
                      <Tr key={i.id}>
                        <Td data-cell-label={t('dpowColTitle')}>
                          {canOpenIncident ? (
                            <Link href={`/incidents?incident=${i.id}`}>
                              {i.title}
                            </Link>
                          ) : (
                            i.title
                          )}
                        </Td>
                        <Td data-cell-label={t('dpowColSeverity')}>{t(ENUM_LABEL.IncidentSeverity[i.severity])}</Td>
                        <Td data-cell-label={t('dpowColStatus')}>{t(ENUM_LABEL.IncidentStatus[i.status])}</Td>
                        <Td data-cell-label={t('m11dDpowPeople')} data-breach-clock="people">
                          {clockCell(i.breachClocks.people)}
                        </Td>
                        <Td data-cell-label={t('m11dDpowUnit')} data-breach-clock="unit">
                          {clockCell(i.breachClocks.unit)}
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              )
            ) : null}

            {tab === 'dpia' ? (
              summary.dpiaRegister.length === 0 ? (
                <EmptyState title={t('dpowNoDpiaAwaiting')} />
              ) : (
                <Table data-pipeline-table="">
                  <thead>
                    <Tr>
                      <Th>{t('dpowColSubject')}</Th>
                      <Th>{t('dpowColOutcome')}</Th>
                      <Th>{t('dpowColReviewDue')}</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {summary.dpiaRegister.map((d) => (
                      <Tr key={d.id}>
                        <Td data-cell-label={t('dpowColSubject')}>{d.subjectDescription}</Td>
                        <Td data-cell-label={t('dpowColOutcome')}>{t(ENUM_LABEL.DpiaOutcome[d.outcome])}</Td>
                        <Td data-cell-label={t('dpowColReviewDue')}>
                          {d.dpoReviewDueAt
                            ? formatDate(d.dpoReviewDueAt, language)
                            : t('commonEmptyField')}
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              )
            ) : null}

            {tab === 'holds' ? (
              summary.legalHoldRegister.length === 0 ? (
                <EmptyState title={t('dpowNoHolds')} />
              ) : (
                <Table data-pipeline-table="">
                  <thead>
                    <Tr>
                      <Th>{t('dpowColScope')}</Th>
                      <Th>{t('dpowColNextReviewDue')}</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {summary.legalHoldRegister.map((h) => (
                      <Tr key={h.id}>
                        <Td>{h.scope}</Td>
                        <Td data-cell-label={t('dpowColNextReviewDue')}>{formatDate(h.nextReviewDueAt, language)}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              )
            ) : null}

            {tab === 'transfers' ? (
              summary.crossBorderTransferRegister.length === 0 ? (
                <EmptyState title={t('dpowNoCbt')} />
              ) : (
                <Table data-pipeline-table="">
                  <thead>
                    <Tr>
                      <Th>{t('dpowColDestination')}</Th>
                      <Th>{t('dpowColLegalBasis')}</Th>
                      <Th>{t('dpowColTransferredAt')}</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {summary.crossBorderTransferRegister.map((row) => (
                      <Tr key={row.id}>
                        <Td data-cell-label={t('dpowColDestination')}>
                          {countryInWords(
                            lists,
                            row.destinationCountry,
                            language,
                          )}
                        </Td>
                        {/* 🔴 The basis's own word — see
                            `/cross-border-transfers`, which carried the identical raw
                            render. One lookup, two screens. */}
                        <Td data-cell-label={t('dpowColLegalBasis')}>{legalBasisWord(row.legalBasis, language)}</Td>
                        <Td data-cell-label={t('dpowColTransferredAt')}>{formatDate(row.transferredAt, language)}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              )
            ) : null}
          </>
        )}
      </SettingsPage>
    </main>
  );
}
