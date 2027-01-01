'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { OpenForUnsavedPaper } from '../../../../components/paper/OfferedPapers';
import { useParams, useRouter } from 'next/navigation';

import { usePublishRecordTrail } from '../../../../components/app/record-trail';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { CustomerLine } from '../../../../components/record-life/customer-line';
import {
  nextStepTarget,
  RenewalRecordBody,
  type RenewalAbilities,
  type RenewalAct,
  type RenewalRecordTab,
} from '../../../../components/renewal/RenewalRecordBody';
import { RecordPage } from '../../../../components/templates';
import {
  Button,
  ErrorState,
  Note,
  SkeletonList,
} from '../../../../components/ui';
import { LtrOr } from '../../../../components/ui/Ltr';
import { WorkflowHistoryLink } from '../../../../components/ui/WorkflowHistoryLink';
import { permissionNameAr } from '../../../../lib/admin/permission-names';
import { ApiError, isPermissionRefused } from '../../../../lib/auth/api-client';
import { useAuth } from '../../../../lib/auth/auth-context';
import { NewApplicationButton } from '../../../../components/application-form/NewApplication';
import {
  hasAnyPermission,
  hasPermission,
} from '../../../../lib/auth/permissions';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { ltrIsolate } from '../../../../lib/i18n/bidi';
import { ENUM_LABEL } from '../../../../lib/i18n/enum-labels';
import { formatDate } from '../../../../lib/i18n/format';
import { useLanguage } from '../../../../lib/i18n/language-context';
import {
  insurerDisplayName,
  lineDisplayName,
} from '../../../../lib/i18n/names';
import { permissionRefusalAnyOf } from '../../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import { OPPORTUNITY_STATUS_LABEL_KEY } from '../../../../lib/opportunity/opportunity-status';
import {
  getRenewalCase,
  type RenewalCaseRecord,
  type RenewalStatus,
} from '../../../../lib/renewal/renewal-api';
import {
  RENEWAL_NO_OUTCOME_WORD,
  RENEWAL_OUTCOME_WORD,
  RENEWAL_STEP_WORD,
} from '../../../../lib/renewal/renewal-words';

const READ_CODES = ['renewal.read', 'renewal.notice.record'] as const;

/** The work on a renewal, in its order. It ENDS by its outcome, which is not a stage of this path. */
const STAGES: readonly RenewalStatus[] = [
  'RENEWAL_DUE',
  'IN_PROGRESS',
  'QUOTES_OBTAINED',
  'RECOMMENDED',
  'CLIENT_DECISION',
];

/** Why the record is not on the screen. Only a fault of the moment offers «حاول مرة أخرى». */
interface LoadFailure {
  kind: 'notFound' | 'refused' | 'blocked' | 'error';
  sentence: string;
}

/**
 * MODULE 18 — ONE RENEWAL OF A CUSTOMER'S POLICY (CBJ INSTRUCTIONS 9/2026 ART. 15/د، ن, 16/م,
 * 19/أ/٦; LAW 11 OF 2026 ART. 29; OWNER DECISIONS 225, 238, 242).
 *
 * The facts first; the NEXT STEP is the primary button and opens the act it names; everything a
 * renewal carries is under four tabs. A reader holds `renewal.read` or `renewal.notice.record` to
 * be here at all, and each act asks for its own code — one he does not hold is not on his screen.
 *
 * ⛔ «تجديد» on this page is the renewal of a CUSTOMER'S POLICY. The office's own licence renewal
 * is another thing with other words (decision 128), and none of them is used here.
 */
export default function RenewalRecordPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { user, isLoading } = useAuth();
  const { language, t, tPlural } = useLanguage();

  const [record, setRecord] = useState<RenewalCaseRecord | null>(null);
  const [failure, setFailure] = useState<LoadFailure | null>(null);
  const [chosenTab, setChosenTab] = useState<RenewalRecordTab | null>(null);
  const [act, setAct] = useState<RenewalAct | null>(null);

  const mayRead = hasAnyPermission(user, READ_CODES);

  const load = useCallback(async () => {
    try {
      setRecord(await getRenewalCase(params.id));
      setFailure(null);
    } catch (err) {
      setRecord(null);
      if (err instanceof ApiError && err.status === 404) {
        setFailure({ kind: 'notFound', sentence: t('m18kNotFound') });
      } else if (isPermissionRefused(err)) {
        setFailure({
          kind: 'refused',
          sentence: permissionRefusalAnyOf(t, 'm18kRefusalAct', [
            'renewal.read',
            'renewal.notice.record',
          ]),
        });
      } else {
        setFailure({
          // A blocked file is not a fault of the moment: asking again answers the same.
          kind:
            err instanceof ApiError && err.code === 'RECORD_IS_BLOCKED'
              ? 'blocked'
              : 'error',
          sentence: actionErrorText(err, t, 'm18kLoadError'),
        });
      }
    }
  }, [params.id, t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user || !mayRead) return;
    void (async () => {
      await load();
    })();
  }, [user, mayRead, load]);

  const policyName =
    record === null
      ? null
      : record.policyNumber !== null && record.policyNumber !== ''
        ? ltrIsolate(record.policyNumber)
        : null;

  usePublishRecordTrail(
    record
      ? [
          { label: t('navRenewalCases'), href: '/renewal-cases' },
          { label: policyName ?? t('m18kPolicyNoNumber') },
        ]
      : [],
  );

  if (isLoading || !user) return null;

  // A reader with neither code is told so with its reason, and nothing is asked of the api.
  if (!mayRead) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          data-testid="renewal-record-refused"
          title={permissionRefusalAnyOf(t, 'm18kRefusalAct', [
            'renewal.read',
            'renewal.notice.record',
          ])}
        />
      </main>
    );
  }

  const abilities: RenewalAbilities = {
    canRecordNotices: hasPermission(user, 'renewal.notice.record'),
    canManage: hasPermission(user, 'renewal.manage'),
    canOpenOpportunity: hasPermission(user, 'opportunity.read'),
    canOpenPolicy: hasPermission(user, 'policy.read'),
    canOpenRetention: hasPermission(user, 'retention-case.manage'),
    canOpenViolations: hasAnyPermission(user, [
      'insurer-violation.read',
      'insurer-violation.manage',
    ]),
  };
  const canOpenCustomer = hasPermission(user, 'customer.360-view.read');

  const tab: RenewalRecordTab =
    chosenTab ?? (record !== null && !record.open ? 'outcome' : 'dates');

  /** When the policy ends, with what is left of the calendar and of the office's working days. */
  const endsLine = (r: RenewalCaseRecord): string => {
    if (r.expiryDate === null) return t('m18kNotRecorded');
    const day = formatDate(r.expiryDate, language);
    if (r.daysToEnd === null) return day;
    if (r.daysToEnd < 0) {
      return t('m18kEndsPassed', {
        التاريخ: day,
        المدّة: tPlural('m7PeriodDays', -r.daysToEnd),
      });
    }
    if (r.daysToEnd === 0) return t('m18kEndsToday', { التاريخ: day });
    if (r.workingDaysToEnd === null) {
      return t('m18kEndsInNoWorking', {
        التاريخ: day,
        المدّة: tPlural('m7PeriodDays', r.daysToEnd),
      });
    }
    return t('m18kEndsIn', {
      التاريخ: day,
      المدّة: tPlural('m7PeriodDays', r.daysToEnd),
      العمل: tPlural('m7PeriodWorkingDays', r.workingDaysToEnd),
    });
  };

  /** The next step as its button — or, where this reader cannot take it, as words with the reason. */
  const nextStep = (
    r: RenewalCaseRecord,
  ): { button: ReactNode; words: string | null } => {
    const target = r.open ? nextStepTarget(r.nextStep) : null;
    if (target === null) return { button: null, words: null };
    const word = t(RENEWAL_STEP_WORD[r.nextStep]);
    const needs = (code: string) =>
      `${word} — ${t('m18kStepNeedsCode', {
        الصلاحية: language === 'AR' ? permissionNameAr(code) : code,
      })}`;

    if ('act' in target) {
      if (!hasPermission(user, target.code)) {
        return { button: null, words: needs(target.code) };
      }
      return {
        button: (
          <Button
            variant="primary"
            onClick={() => {
              setChosenTab(target.tab);
              setAct(target.act);
            }}
            data-testid="renewal-next-step"
          >
            {word}
          </Button>
        ),
        words: null,
      };
    }

    const opportunityId = r.opportunityId;
    if (opportunityId === null) {
      return { button: null, words: `${word} — ${t('m18kNoOpportunity')}` };
    }
    if (!abilities.canOpenOpportunity) {
      return { button: null, words: needs('opportunity.read') };
    }
    return {
      button: (
        <Button
          variant="primary"
          onClick={() => router.push(`/opportunities/${opportunityId}`)}
          data-testid="renewal-next-step"
          data-opens-opportunity={opportunityId}
        >
          {word}
        </Button>
      ),
      words: null,
    };
  };

  const step = record !== null ? nextStep(record) : null;

  const opportunityWord = (r: RenewalCaseRecord): string => {
    const status = r.opportunityStatus;
    const key: TranslationKey | undefined =
      status !== null && status in OPPORTUNITY_STATUS_LABEL_KEY
        ? OPPORTUNITY_STATUS_LABEL_KEY[
            status as keyof typeof OPPORTUNITY_STATUS_LABEL_KEY
          ]
        : undefined;
    return key ? t(key) : t('m18kOpportunityOpen');
  };

  const stageIndex = record !== null ? STAGES.indexOf(record.status) : -1;

  return (
    <main style={pageStackStyle}>
      {record === null && failure === null ? (
        <SkeletonList rows={4} label={t('commonLoading')} />
      ) : null}

      {failure !== null ? (
        <ErrorState
          data-testid={`renewal-record-${failure.kind}`}
          title={failure.sentence}
          action={
            failure.kind === 'notFound' ? (
              <Link href="/renewal-cases" data-testid="renewal-record-back">
                {t('m18rHomeActOpen')}
              </Link>
            ) : failure.kind === 'error' ? (
              <Button
                variant="secondary"
                onClick={() => void load()}
                data-testid="renewal-record-retry"
              >
                {t('m18kRetry')}
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {record !== null ? (
        <RecordPage
          data-testid="renewal-record"
          monogram={(record.customerLegalName ?? '—').trim().slice(0, 2)}
          name={
            policyName !== null
              ? t('m18kHeading', { الوثيقة: policyName })
              : t('m18kHeadingNoNumber')
          }
          status={
            record.open
              ? {
                  label: t(ENUM_LABEL.RenewalStatus[record.status]),
                  tone: 'info',
                }
              : {
                  label:
                    record.outcome !== null
                      ? t(RENEWAL_OUTCOME_WORD[record.outcome])
                      : t(RENEWAL_NO_OUTCOME_WORD),
                  tone:
                    record.outcome === 'RENEWED_SAME_INSURER' ||
                    record.outcome === 'RENEWED_OTHER_INSURER'
                      ? 'success'
                      : 'neutral',
                }
          }
          facts={[
            {
              label: t('policiesCustomerLabel'),
              value: canOpenCustomer ? (
                <Link
                  href={`/customers/${record.customerId}`}
                  data-testid="renewal-customer-link"
                >
                  <CustomerLine
                    number={record.customerNumber}
                    name={record.customerLegalName}
                  />
                </Link>
              ) : (
                <CustomerLine
                  number={record.customerNumber}
                  name={record.customerLegalName}
                />
              ),
            },
            {
              label: t('claimsQueuePolicyLabel'),
              value: abilities.canOpenPolicy ? (
                <Link
                  href={`/policies/${record.policyId}`}
                  data-testid="renewal-policy-link"
                >
                  <LtrOr
                    value={record.policyNumber}
                    fallback={t('m18kPolicyNoNumber')}
                  />
                </Link>
              ) : (
                <LtrOr
                  value={record.policyNumber}
                  fallback={t('m18kPolicyNoNumber')}
                />
              ),
            },
            {
              label: t('poldInsurer'),
              value: insurerDisplayName(
                { name: record.insurerName, nameAr: record.insurerNameAr },
                language,
              ),
            },
            {
              label: t('dashInsuranceLineLabel'),
              value: lineDisplayName(record, language),
            },
            {
              label: t('m18kFactEnds'),
              value: (
                <span
                  data-testid="renewal-ends"
                  data-days-to-end={
                    record.daysToEnd !== null ? String(record.daysToEnd) : ''
                  }
                >
                  {endsLine(record)}
                </span>
              ),
            },
            {
              label: t('m10ColResponsible'),
              value: (
                <span data-testid="renewal-responsible">
                  {record.responsibleName ?? t('m10NoResponsible')}
                </span>
              ),
            },
            {
              label: t('m18kFactOpportunity'),
              value:
                record.opportunityId === null ? (
                  <span data-testid="renewal-opportunity">
                    {t('m18kOpportunityNotYet')}
                  </span>
                ) : abilities.canOpenOpportunity ? (
                  <Link
                    href={`/opportunities/${record.opportunityId}`}
                    data-testid="renewal-opportunity"
                  >
                    {opportunityWord(record)}
                  </Link>
                ) : (
                  <span data-testid="renewal-opportunity">
                    {opportunityWord(record)}
                  </span>
                ),
            },
          ]}
          primaryAction={step?.button ?? null}
          moreActions={
            <>
              {record.open ? (
                <NewApplicationButton
                  start={{
                    customer: {
                      id: record.customerId,
                      legalName: record.customerLegalName,
                    },
                    kind: 'RENEWAL',
                    renewalCaseId: record.id,
                  }}
                  labelKey="c1aNewRenewal"
                  testId="renewal-application-new"
                />
              ) : null}
              <WorkflowHistoryLink
                entityType="RenewalCase"
                entityId={record.id}
              />
            </>
          }
          journey={
            record.open && stageIndex >= 0
              ? STAGES.map((stage, index) => ({
                  label: t(ENUM_LABEL.RenewalStatus[stage]),
                  state:
                    index < stageIndex
                      ? ('done' as const)
                      : index === stageIndex
                        ? ('current' as const)
                        : ('todo' as const),
                  href: undefined,
                  testId: `renewal-stage-${String(index)}`,
                }))
              : []
          }
          journeyLabels={{
            pathLabel: t('m18kFactStage'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
          }}
          alerts={
            step?.words ? (
              <Note tone="info" data-testid="renewal-next-step-words">
                {t('commonNextStep')}
                {': '}
                {step.words}
              </Note>
            ) : null
          }
          tabs={
            record.open
              ? [
                  { key: 'dates', label: t('m18kTabDates'), count: null },
                  { key: 'request', label: t('m18kTabRequest'), count: null },
                  { key: 'terms', label: t('m18kTabTerms'), count: null },
                  { key: 'outcome', label: t('m18kTabOutcome'), count: null },
                ]
              : [
                  { key: 'outcome', label: t('m18kTabOutcome'), count: null },
                  { key: 'dates', label: t('m18kTabDates'), count: null },
                  { key: 'request', label: t('m18kTabRequest'), count: null },
                  { key: 'terms', label: t('m18kTabTerms'), count: null },
                ]
          }
          activeTab={tab}
          onSelectTab={(key) => setChosenTab(key as RenewalRecordTab)}
          tabStripLabel={
            policyName !== null
              ? t('m18kHeading', { الوثيقة: policyName })
              : t('m18kHeadingNoNumber')
          }
        >
          {/* The bell: the insurer's notice was uploaded and not saved. */}
          <OpenForUnsavedPaper
            onArrive={() => setAct({ kind: 'insurerNotice' })}
          />
          <RenewalRecordBody
            record={record}
            tab={tab}
            abilities={abilities}
            act={act}
            onAct={setAct}
            onRecord={(next) => {
              setRecord(next);
              // A renewal that just ended shows how it ended.
              if (record.open && !next.open) setChosenTab('outcome');
            }}
            onReload={load}
          />
        </RecordPage>
      ) : null}
    </main>
  );
}
