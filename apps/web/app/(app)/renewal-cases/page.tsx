'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { hasAnyPermission, hasPermission } from '../../../lib/auth/permissions';
import {
  listRenewalWork,
  runRenewalSweep,
  type HeldPolicyWorkRow,
  type RenewalCase,
  type RenewalSweepResult,
  type RenewalWorkPage,
} from '../../../lib/renewal/renewal-api';
import {
  RENEWAL_NO_OUTCOME_WORD,
  RENEWAL_OUTCOME_WORD,
  RENEWAL_STEP_WORD,
} from '../../../lib/renewal/renewal-words';
import {
  isRenewalWorkNarrowed,
  readRenewalWorkAddress,
  renewalWorkHref,
  type RenewalWorkAddress,
  type RenewalWorkView,
} from '../../../lib/renewal/renewal-work-address';
import {
  ActionStatus,
  Button,
  Note,
  type PipelineRow,
  type PipelineStage,
} from '../../../components/ui';
import { LtrOr } from '../../../components/ui/Ltr';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../../../components/claim/claim-follow.styles';
import {
  rwNarrowedTextStyle,
  rwNoteBodyStyle,
  rwTextLinkStyle,
} from '../../../components/renewal/renewal-work.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate, formatList, formatNumber } from '../../../lib/i18n/format';
import { ltrIsolate } from '../../../lib/i18n/bidi';
import {
  lineDisplayName,
  nullableLegalDisplayName,
} from '../../../lib/i18n/names';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import type { TranslationKey } from '../../../lib/i18n/translations';

/*
 * MODULE 18 ITEM 10 — `/renewal-cases`: THE WORK LIST.
 *
 * Nearest end first, on the office's own working calendar, each row with its next step and one
 * act that opens the renewal's record — where every act of a renewal is done. ⛔ No transition
 * and no flag is pressed from this list any more: a renewal ends only by its outcome, and the
 * outcome is recorded on the record.
 *
 * ## THE ADDRESS IS THE FILTER
 *
 * The rate screen links here with the year, the outcome and the group each figure counts, so the
 * list reads its narrowing from the address and from nowhere else (`renewal-work-address.ts`
 * writes the link and reads it). A list narrowed by its address SAYS what it is narrowed to and
 * offers one control that takes the narrowing off. ⛔ Nothing here is a box a person types an
 * identifier into.
 *
 * ## TWO THINGS BESIDE THE LIST THAT ARE NOT IN IT
 *
 * Policies in force with no end date have no renewal clock at all: the list says how many, and
 * opens them. And a policy a customer holds through ANOTHER broker is a date the office works
 * towards — shown in a section of its own, never edited here and in none of the office's figures.
 */

const READ_CODES = ['renewal.read', 'renewal.notice.record'] as const;
const VIEWS: readonly RenewalWorkView[] = ['open', 'ended'];

type Translate = (
  key: TranslationKey,
  params?: Record<string, string | number>,
) => string;

/** How near the end is, on the office's working calendar — in words where a number would mislead. */
function workingDaysLeft(
  row: Pick<RenewalCase, 'daysToEnd' | 'workingDaysToEnd'>,
  language: 'AR' | 'EN',
  t: Translate,
): string {
  if (row.daysToEnd === null || row.workingDaysToEnd === null) {
    return t('m18wNoEndDate');
  }
  if (row.daysToEnd < 0) return t('m18wEndPassed');
  if (row.daysToEnd === 0) return t('m18wEndsToday');
  if (row.workingDaysToEnd <= 0) return t('m18wNoWorkingDayLeft');
  return formatNumber(row.workingDaysToEnd, language);
}

export default function RenewalWorkListPage() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();

  const mayRead = hasAnyPermission(user, READ_CODES);
  const canSweep = hasPermission(user, 'renewal.manage');
  const mayOpenPolicies = hasPermission(user, 'policy.read');
  const mayOpenBrokerMoves = hasAnyPermission(user, [
    'broker-move.read',
    'broker-move.manage',
  ]);

  const address = readRenewalWorkAddress((key) => params.get(key));
  const narrowed = isRenewalWorkNarrowed(address);
  // The address as the list reads it: two addresses that ask the same thing are one key.
  const addressKey = renewalWorkHref(address) + `#${address.view}`;

  // The page belongs to ONE address: another address starts at its first page.
  const [paging, setPaging] = useState({ key: addressKey, page: 0 });
  const page = paging.key === addressKey ? paging.page : 0;

  /* An answer belongs to the address it was asked for. Another view's rows are not drawn under
     this view's columns while the new ones are on their way: the list waits instead. */
  const [answer, setAnswer] = useState<{
    key: string;
    data: RenewalWorkPage;
  } | null>(null);
  const data =
    answer !== null && answer.key === addressKey ? answer.data : null;
  /* The two counts are the whole office's, whatever the list is narrowed to, so the last ones
     read stay on the strip while another view is on its way or failed to arrive. */
  const [counts, setCounts] = useState<RenewalWorkPage['counts'] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /* The policies held elsewhere are sent with the FIRST page of the whole open list only, and
     stay on the screen while the reader pages through it. */
  const [held, setHeld] = useState<HeldPolicyWorkRow[]>([]);
  const [sweeping, setSweeping] = useState(false);
  const [sweepResult, setSweepResult] = useState<RenewalSweepResult | null>(
    null,
  );
  const [sweepError, setSweepError] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);
  // Only the newest question may answer: a slower, older one would cover the list asked for last.
  const asked = useRef(0);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user || !mayRead) return;
    const mine = ++asked.current;
    const wanted = readRenewalWorkAddress((key) => params.get(key));
    void (async () => {
      setBusy(true);
      try {
        const result = await listRenewalWork({ ...wanted, page });
        if (mine !== asked.current) return;
        // An answer that is not a page of the list is a read that failed: said as one, never
        // drawn as «no renewal is open».
        if (!Array.isArray(result.items) || !result.counts) {
          throw new Error('GET /renewal-cases/work did not answer a page');
        }
        setAnswer({
          key: renewalWorkHref(wanted) + `#${wanted.view}`,
          data: result,
        });
        setCounts(result.counts ?? null);
        setLoadError(null);
        if (
          wanted.view === 'open' &&
          !isRenewalWorkNarrowed(wanted) &&
          (result.page ?? 0) === 0
        ) {
          setHeld(result.heldElsewhere ?? []);
        }
      } catch (err) {
        if (mine !== asked.current) return;
        setAnswer(null);
        setLoadError(
          isPermissionRefused(err)
            ? permissionRefusalAnyOf(t, 'm18wListRefusalAct', [
                'renewal.read',
                'renewal.notice.record',
              ])
            : actionErrorText(err, t, 'm18wListLoadError'),
        );
      } finally {
        if (mine === asked.current) setBusy(false);
      }
    })();
    // `addressKey` stands for `params`: it changes exactly when what the list asks for changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, mayRead, addressKey, page, reloads, t]);

  if (isLoading || !user) return null;

  function goTo(next: RenewalWorkAddress) {
    setSweepResult(null);
    setSweepError(null);
    router.replace(renewalWorkHref(next));
  }

  async function sweep() {
    setSweeping(true);
    setSweepResult(null);
    setSweepError(null);
    try {
      setSweepResult(await runRenewalSweep());
      setReloads((n) => n + 1);
    } catch (err) {
      setSweepError(actionErrorText(err, t, 'm18wSweepError'));
    } finally {
      setSweeping(false);
    }
  }

  const items = data?.items ?? [];
  const first = items[0];
  const count = (n: number) => formatNumber(n, language);
  const insurerOf = (row: {
    insurerName: string;
    insurerNameAr: string | null;
  }) =>
    nullableLegalDisplayName(
      { legalName: row.insurerName, legalNameAr: row.insurerNameAr },
      language,
    ) || t('commonNameNotResolved');
  /** A policy held elsewhere may name no line at all; the words are the reader's own language. */
  const heldLineOf = ({
    insuranceLine: stored,
    insuranceLineAr,
  }: {
    insuranceLine: string | null;
    insuranceLineAr: string | null;
  }) =>
    lineDisplayName(
      { insuranceLine: stored ?? '', insuranceLineAr },
      language,
    ) || t('m18wHeldNoLine');
  const numberOf = (row: { customerNumber: number }) =>
    t('drDsrCustomerNumber', { الرقم: ltrIsolate(String(row.customerNumber)) });

  /* What the address narrows the list to, in words. A name is read off the rows the filter
     itself returned — every row of a list narrowed to one insurer names that insurer — and where
     nothing matched, the filter is said without a name rather than with an identifier. */
  const narrowedParts: string[] = [];
  if (address.year !== undefined) {
    narrowedParts.push(
      t('m18wNarrowYear', { السنة: ltrIsolate(String(address.year)) }),
    );
  }
  if (address.outcome !== undefined) {
    narrowedParts.push(
      t('m18wNarrowOutcome', {
        النتيجة: t(
          address.outcome === 'NONE'
            ? RENEWAL_NO_OUTCOME_WORD
            : RENEWAL_OUTCOME_WORD[address.outcome],
        ),
      }),
    );
  }
  if (address.insurerId !== undefined) {
    narrowedParts.push(
      first
        ? t('m18wNarrowInsurer', { الاسم: insurerOf(first) })
        : t('m18wNarrowInsurerUnnamed'),
    );
  }
  if (
    address.insuranceLineId !== undefined ||
    address.officeInsuranceLineId !== undefined
  ) {
    narrowedParts.push(
      first
        ? t('m18wNarrowLine', { الاسم: lineDisplayName(first, language) })
        : t('m18wNarrowLineUnnamed'),
    );
  }
  if (address.responsibleUserId !== undefined) {
    narrowedParts.push(
      first?.responsibleName
        ? t('m18wNarrowResponsible', { الاسم: first.responsibleName })
        : t('m18wNarrowResponsibleUnnamed'),
    );
  }
  if (address.customerId !== undefined) {
    narrowedParts.push(
      first
        ? t('m18wNarrowCustomer', { الاسم: first.customerLegalName })
        : t('m18wNarrowCustomerUnnamed'),
    );
  }

  const stages: PipelineStage[] = VIEWS.map((view) => ({
    key: view,
    label: t(view === 'open' ? 'm18wStageOpen' : 'm18wStageEnded'),
    count: counts?.[view] ?? 0,
  }));

  const openRecord = (row: RenewalCase) => {
    const step =
      row.open && row.nextStep !== 'NONE'
        ? (RENEWAL_STEP_WORD[row.nextStep] ?? 'm18wOpenRecord')
        : 'm18wOpenRecord';
    return (
      <Button
        variant={step === 'm18wOpenRecord' ? 'secondary' : 'primary'}
        size="sm"
        onClick={() => router.push(`/renewal-cases/${row.id}`)}
        aria-label={t('m18wRowActAria', {
          الخطوة: t(step),
          العميل: row.customerLegalName,
        })}
        data-renewal-open={row.id}
        data-renewal-step={row.nextStep}
      >
        {t(step)}
      </Button>
    );
  };

  const shared = (row: RenewalCase) => [
    <LtrOr
      key="policy"
      value={row.policyNumber}
      fallback={t('m18wNoPolicyNumber')}
    />,
    lineDisplayName(row, language),
    insurerOf(row),
    row.expiryDate ? formatDate(row.expiryDate, language) : t('m18wNoEndDate'),
  ];

  const rows: PipelineRow[] | null =
    data === null
      ? null
      : items.map((row) => ({
          id: row.id,
          name: row.customerLegalName,
          href: `/renewal-cases/${row.id}`,
          // What tells two customers of one name apart, and what people say to each other.
          meta: numberOf(row),
          cells:
            address.view === 'open'
              ? [
                  ...shared(row),
                  workingDaysLeft(row, language, t),
                  row.responsibleName ?? t('m18wNoResponsible'),
                ]
              : [
                  ...shared(row),
                  <span
                    key="outcome"
                    data-renewal-outcome={row.outcome ?? 'NONE'}
                  >
                    {t(
                      row.outcome
                        ? (RENEWAL_OUTCOME_WORD[row.outcome] ??
                            RENEWAL_NO_OUTCOME_WORD)
                        : RENEWAL_NO_OUTCOME_WORD,
                    )}
                  </span>,
                  row.outcomeAt
                    ? formatDate(row.outcomeAt, language)
                    : t('m18wNotRecorded'),
                  row.renewedPolicy ? (
                    mayOpenPolicies ? (
                      <Link
                        key="new-policy"
                        href={`/policies/${row.renewedPolicy.id}`}
                        prefetch={false}
                        data-renewal-new-policy={row.id}
                      >
                        <LtrOr
                          value={row.renewedPolicy.policyNumber}
                          fallback={t('m18wNoPolicyNumber')}
                        />
                      </Link>
                    ) : (
                      <LtrOr
                        key="new-policy"
                        value={row.renewedPolicy.policyNumber}
                        fallback={t('m18wNoPolicyNumber')}
                        data-renewal-new-policy={row.id}
                      />
                    )
                  ) : (
                    t('m18wNoNewPolicy')
                  ),
                ],
          action: openRecord(row),
        }));

  const withoutEnd = data?.policiesWithoutEndDate ?? 0;
  const showHeld = address.view === 'open' && !narrowed && held.length > 0;

  const sweepSentence =
    sweepResult === null
      ? null
      : [
          t('m18wSweepDone', {
            المفحوصة: count(sweepResult.scanned),
            المفتوحة: count(sweepResult.opened),
            المتروكة: count(sweepResult.skippedAlreadyOpen),
            الفاشلة: count(sweepResult.failed),
          }),
          ...((sweepResult.opportunitiesAttached ?? 0) > 0
            ? [
                t('m18wSweepAttached', {
                  العدد: count(sweepResult.opportunitiesAttached),
                }),
              ]
            : []),
          ...((sweepResult.settled ?? 0) > 0
            ? [t('m18wSweepSettled', { العدد: count(sweepResult.settled) })]
            : []),
        ].join(' ');

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('navRenewalCases')}
        description={t('m18wListIntro')}
        /*
         * The sweep is a header act and not a create: it opens a case for EVERY policy inside
         * its window. ⛔ Absent for a reader who may not run it, never disabled. And there is no
         * «+ new case»: a renewal case opens by itself.
         */
        createAction={
          canSweep && mayRead ? (
            <Button
              variant="secondary"
              loading={sweeping}
              onClick={() => void sweep()}
              data-testid="renewal-sweep"
            >
              {t('renRunRenewalSweepNow')}
            </Button>
          ) : null
        }
        above={
          mayRead ? (
            <div style={cfStackStyle} data-renewal-above="">
              <ActionStatus
                outcome={sweepSentence ?? undefined}
                error={sweepError ?? undefined}
                testId="renewal-sweep"
              />
              {withoutEnd > 0 ? (
                <Note tone="warning" data-testid="renewal-without-end-date">
                  <span style={rwNoteBodyStyle}>
                    <span>
                      {t('m18wWithoutEndDate', { العدد: count(withoutEnd) })}
                    </span>
                    {mayOpenPolicies ? (
                      /* The api counts with the filter this link applies, so the figure and the
                         list it opens agree. */
                      <Link
                        href="/policies?gap=NO_EXPIRY"
                        prefetch={false}
                        data-testid="renewal-without-end-date-link"
                      >
                        {t('m18wWithoutEndDateOpen')}
                      </Link>
                    ) : null}
                  </span>
                </Note>
              ) : null}
              {narrowed && data !== null ? (
                <Note tone="info" role="status" data-testid="renewal-narrowed">
                  <span style={rwNoteBodyStyle}>
                    <span
                      style={rwNarrowedTextStyle}
                      data-renewal-narrowed-text=""
                    >
                      {t('m18wNarrowedTo', {
                        القيود: formatList(narrowedParts, language),
                        العدد: count(data.total ?? 0),
                      })}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => goTo({ view: address.view })}
                      data-testid="renewal-narrowed-clear"
                    >
                      {t('m18wClearNarrowing')}
                    </Button>
                  </span>
                </Note>
              ) : null}
            </div>
          ) : null
        }
        list={{
          testId: 'renewal-work',
          /* No strip before the first answer: a stage without a figure draws its POSITION where a
             reader reads a count, and a zero would be a figure nobody sent. */
          stages: mayRead && counts !== null ? stages : [],
          selected: address.view,
          onSelectStage: (key: string) =>
            /* The other view of the SAME narrowing. The year and the outcome describe an ended
               renewal, so the open view is asked without them (`renewalWorkHref` leaves them
               out). */
            goTo({ ...address, view: key === 'ended' ? 'ended' : 'open' }),
          columns:
            address.view === 'open'
              ? [
                  t('m18wColPolicy'),
                  t('m18wColLine'),
                  t('m18wColInsurer'),
                  t('m18wColEnds'),
                  t('m18wColWorkingDays'),
                  t('m18wColResponsible'),
                ]
              : [
                  t('m18wColPolicy'),
                  t('m18wColLine'),
                  t('m18wColInsurer'),
                  t('m18wColEnds'),
                  t('m18wColOutcome'),
                  t('m18wColOutcomeDate'),
                  t('m18wColNewPolicy'),
                ],
          columnKinds:
            address.view === 'open'
              ? ['code', 'name', 'name', 'code', 'code', 'person']
              : ['code', 'name', 'name', 'code', 'name', 'code', 'code'],
          rows: mayRead ? rows : null,
          /* A reader who holds neither code is told so without a request being made. */
          loadError: mayRead
            ? loadError
            : permissionRefusalAnyOf(t, 'm18wListRefusalAct', [
                'renewal.read',
                'renewal.notice.record',
              ]),
          page: data?.page ?? page,
          pageSize: data?.pageSize ?? 0,
          total: data?.total ?? 0,
          onPageChange: (next: number) =>
            setPaging({ key: addressKey, page: next }),
          busy: busy && data !== null,
          labels: {
            name: t('m18wColCustomer'),
            action: t(
              address.view === 'open' ? 'm18wColNextStep' : 'm18wColAction',
            ),
            orderLegend: t('m18wOrderLegend'),
            empty: narrowed
              ? t('m18wEmptyNarrowed')
              : address.view === 'ended'
                ? t('m18wEmptyEnded')
                : canSweep
                  ? t('m18wEmptyOpenManager')
                  : t('m18wEmptyOpen'),
            stripLabel: t('m18wStripLabel'),
            terminalStripLabel: t('m18wStripLabel'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
        }}
      />

      {showHeld ? (
        <section
          style={cfStackStyle}
          aria-labelledby="renewal-held-heading"
          data-testid="renewal-held-elsewhere"
        >
          <h2 id="renewal-held-heading" style={cfHeadingStyle}>
            {t('m18wHeldHeading')}
          </h2>
          {/* ⛔ No control in this section writes anything: these are another broker's policies. */}
          <Note tone="neutral" data-testid="renewal-held-notice">
            {t('m18wHeldNotice')}
          </Note>
          <ul style={cfListStyle}>
            {held.map((row) => (
              <li key={row.id} style={cfCardStyle} data-held-policy={row.id}>
                <div style={cfRowStyle}>
                  <h3 style={cfHeadingStyle}>
                    <bdi>{row.customerLegalName}</bdi>
                  </h3>
                  <span style={cfQuietStyle} data-held-customer-number="">
                    {numberOf(row)}
                  </span>
                </div>
                <p style={cfLineStyle}>
                  <bdi>{insurerOf(row)}</bdi>
                  {' · '}
                  <bdi>{heldLineOf(row)}</bdi>
                </p>
                <p style={cfQuietStyle}>
                  {t('m18wColPolicy')}
                  {': '}
                  <LtrOr
                    value={row.policyNumber}
                    fallback={t('m18wNoPolicyNumber')}
                  />
                </p>
                <p style={cfLineStyle} data-held-ends={row.id}>
                  {row.daysToEnd === 0
                    ? t('m18wHeldEndsToday', {
                        التاريخ: formatDate(row.endsOn, language),
                      })
                    : row.workingDaysToEnd <= 0
                      ? t('m18wHeldEndsNoWorkingDay', {
                          التاريخ: formatDate(row.endsOn, language),
                        })
                      : t('m18wHeldEnds', {
                          التاريخ: formatDate(row.endsOn, language),
                          الأيام: count(row.workingDaysToEnd),
                        })}
                </p>
                {mayOpenBrokerMoves ? (
                  <p style={cfQuietStyle}>
                    <Link
                      href={`/broker-moves?customerId=${encodeURIComponent(row.customerId)}`}
                      prefetch={false}
                      style={rwTextLinkStyle}
                      data-held-customer-link={row.id}
                    >
                      {t('m18wHeldOpenCustomer')}
                    </Link>
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
