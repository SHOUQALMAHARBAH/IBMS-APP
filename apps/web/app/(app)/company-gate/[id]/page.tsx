'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { isPermissionRefused } from '../../../../lib/auth/api-client';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  hasAnyPermission,
  hasPermission,
} from '../../../../lib/auth/permissions';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { formatDateTime } from '../../../../lib/i18n/format';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import {
  companyGetRequest,
  companyMoveRequest,
  type CompanyGateDetail,
  type GateRequestState,
} from '../../../../lib/gate/gate-api';
import { RecordPage } from '../../../../components/templates';
import {
  Button,
  ErrorState,
  Field,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  TextArea,
  type BadgeTone,
} from '../../../../components/ui';
import { usePublishRecordTrail } from '../../../../components/app/record-trail';
import { OpenForUnsavedPaper } from '../../../../components/paper/OfferedPapers';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { CompanyApplicationPane } from '../../../../components/gate/CompanyApplicationPane';
import { CompanyIssuancePane } from '../../../../components/gate/CompanyIssuancePane';
import { CompanyHistoryPane } from '../../../../components/gate/CompanyHistoryPane';
import { CompanyPricingPane } from '../../../../components/gate/CompanyPricingPane';
import { CompanyQuestionsPane } from '../../../../components/gate/CompanyQuestionsPane';
import { CompanyRequestPane } from '../../../../components/gate/CompanyRequestPane';
import { cgPanelFormStyle } from '../../../../components/gate/company-gate.styles';
import {
  GATE_REASON_MIN_LENGTH,
  useGateAct,
} from '../../../../components/gate/use-gate-act';

type Move = 'UNDER_REVIEW' | 'UNDERWRITING';

/**
 * The moves a person at the company makes BY HAND — the api's `COMPANY_MOVES`, mirrored exactly.
 * Every other move is part of an act with its own route (asking for information, submitting or
 * approving a price, the customer's choice, the validity passing).
 */
const HAND_MOVES: Partial<Record<GateRequestState, readonly Move[]>> = {
  NEW: ['UNDER_REVIEW'],
  UNDER_REVIEW: ['UNDERWRITING'],
  UNDERWRITING: ['UNDER_REVIEW'],
};
const MAY_DECLINE: readonly GateRequestState[] = [
  'NEW',
  'UNDER_REVIEW',
  'INFORMATION_REQUIRED',
  'UNDERWRITING',
  'QUOTATION_PREPARED',
];
function moveLabel(from: GateRequestState, to: Move): TranslationKey {
  if (to === 'UNDERWRITING') return 'm19CoMoveUnderwriting';
  return from === 'UNDERWRITING' ? 'm19CoMoveBackToReview' : 'm19CoMoveReview';
}

const TONE: Record<GateRequestState, BadgeTone> = {
  NEW: 'brand',
  UNDER_REVIEW: 'info',
  INFORMATION_REQUIRED: 'warning',
  UNDERWRITING: 'info',
  QUOTATION_PREPARED: 'info',
  QUOTATION_SENT: 'info',
  SELECTED: 'success',
  NOT_SELECTED: 'neutral',
  DECLINED: 'neutral',
  EXPIRED: 'warning',
  CANCELLED: 'neutral',
  ISSUANCE_PENDING: 'info',
  POLICY_ISSUED: 'info',
  SENT_TO_BROKER: 'info',
  COMPLETED: 'success',
};
/** From the customer's choice on, the request has a policy to issue or one already issued. */
const HAS_ISSUANCE: readonly GateRequestState[] = [
  'SELECTED',
  'ISSUANCE_PENDING',
  'POLICY_ISSUED',
  'SENT_TO_BROKER',
  'COMPLETED',
];

/**
 * 🔴 MODULE 19, PART 1 — ONE REQUEST AS THE INSURANCE COMPANY READS IT (brief items 11 to 17).
 *
 * Each tab is a thing the company does or reads: the request as it left the office, the questions
 * asked of the office and their answers, the price and its approval, the insurance application, from
 * the customer's choice on the policy itself, and the history with the company's own internal notes.
 *
 * ⚠️ OPENING THIS PAGE IS ITSELF RECORDED. `GET /company-gate/requests/:id` stamps the first look
 * once, and the office's line follows it — so there is one read of the request per visit, here,
 * and every act afterwards uses the request the api answers WITH instead of reading again.
 *
 * ⛔ EACH CODE GATES ITS OWN CONTROLS AND NOTHING ELSE: `gate.request.handle` the moves, the
 * decline, the questions and the notes; `gate.quotation.prepare` and `gate.quotation.approve` the
 * two halves of a price; `gate.application.handle` the application. A reader holding only
 * `gate.request.read` is shown every tab and not one button. `gate.policy.issue` issues, answers a
 * change and sends a file again; a medical paper is opened by `gate.medical-document.read` alone.
 */
export default function CompanyGateRequestPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const requestId = params.id;
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();
  const canHandle = hasPermission(user, 'gate.request.handle');
  const canPrepare = hasPermission(user, 'gate.quotation.prepare');
  const canApprove = hasPermission(user, 'gate.quotation.approve');
  const canApplication = hasPermission(user, 'gate.application.handle');
  const canIssue = hasPermission(user, 'gate.policy.issue');
  const canOpenMedical = hasPermission(user, 'gate.medical-document.read');
  const canReadIssuance = hasAnyPermission(user, [
    'gate.policy.issue',
    'gate.request.read',
  ]);
  const canOpenPapers = hasAnyPermission(user, [
    'gate.request.read',
    'gate.request.handle',
    'gate.policy.issue',
  ]);

  const [detail, setDetail] = useState<CompanyGateDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState('request');
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const act = useGateAct(setDetail);

  const load = useCallback(async () => {
    try {
      setDetail(await companyGetRequest(requestId));
      setLoadError(null);
    } catch (err) {
      setDetail(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusalAnyOf(t, 'm19CoDRefusalAct', [
              'gate.request.read',
              'gate.request.handle',
              'gate.quotation.prepare',
              'gate.quotation.approve',
              'gate.application.handle',
              'gate.policy.issue',
            ])
          : actionErrorText(err, t, 'm19CoDLoadError'),
      );
    }
  }, [requestId, t]);

  /** What the policy's own acts moved on the request. A failed read keeps what is on the screen. */
  const refresh = useCallback(() => {
    void (async () => {
      try {
        setDetail(await companyGetRequest(requestId));
      } catch {
        // The act itself was said where it was made; the next visit reads the request again.
      }
    })();
  }, [requestId]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load]);

  usePublishRecordTrail(
    detail
      ? [
          { label: t('navCompanyGate'), href: '/company-gate' },
          { label: detail.requestNumber, ltr: true },
        ]
      : [],
  );

  if (isLoading || !user) return null;

  async function decline() {
    if (detail === null) return;
    const ok = await act.run('m19CoMoveError', () =>
      companyMoveRequest(detail.id, { to: 'DECLINED', reason: reason.trim() }),
    );
    if (ok) setDeclining(false);
  }

  const state = detail?.state ?? 'NEW';
  const moves = canHandle ? (HAND_MOVES[state] ?? []) : [];
  const mayDecline = canHandle && MAY_DECLINE.includes(state);
  const questions = detail?.informationRequests ?? [];
  const applications = detail?.applications ?? [];
  const quotations = detail?.quotations ?? [];
  const tabs = [
    { key: 'request', label: t('m19CoDTabRequest'), count: null },
    {
      key: 'questions',
      label: t('m19CoDTabQuestions'),
      count: questions.length,
    },
    { key: 'pricing', label: t('m19CoDTabPricing'), count: quotations.length },
    {
      key: 'application',
      label: t('m19CoDTabApplication'),
      count: applications.length,
    },
    ...(canReadIssuance && HAS_ISSUANCE.includes(state)
      ? [{ key: 'issuance', label: t('m19CiTab'), count: null }]
      : []),
    { key: 'history', label: t('m19CoDTabHistory'), count: null },
  ];
  const activeTab = tabs.some((item) => item.key === tab) ? tab : 'request';
  const pair = (ar: string | null | undefined, en: string | null | undefined) =>
    (language === 'AR' ? ar || en : en || ar) || t('commonEmptyField');

  return (
    <main style={pageStackStyle}>
      {loadError ? <ErrorState title={loadError} /> : null}
      {detail === null && loadError === null ? (
        <SkeletonList label={t('commonLoading')} />
      ) : null}
      {detail ? (
        <RecordPage
          data-testid="company-gate-record"
          monogram={detail.requestNumber.trim().slice(-2)}
          name={detail.requestNumber}
          status={{
            label: detail?.stateLabelAr ?? detail.state,
            tone: TONE[detail.state] ?? 'neutral',
          }}
          facts={[
            {
              label: t('m19CoFactOffice'),
              value: pair(detail.officeNameAr, detail.officeNameEn),
            },
            { label: t('m19CoFactCustomer'), value: detail.customerName },
            {
              label: t('m19CoFactLine'),
              value: pair(
                detail.insuranceLineNameAr,
                detail.insuranceLineNameEn,
              ),
            },
            {
              label: t('m19CoFactArrived'),
              value: formatDateTime(detail.sentAt, language),
            },
            {
              label: t('m19CoFactSentBy'),
              value: detail?.sentByName ?? t('commonEmptyField'),
            },
          ]}
          primaryAction={
            moves.length === 0 ? null : (
              <>
                {moves.map((to) => (
                  <Button
                    key={to}
                    variant="primary"
                    disabled={act.busy}
                    onClick={() =>
                      void act.run('m19CoMoveError', () =>
                        companyMoveRequest(detail.id, { to }),
                      )
                    }
                    data-testid={`company-gate-move-${to}`}
                  >
                    {t(moveLabel(detail.state, to))}
                  </Button>
                ))}
              </>
            )
          }
          moreActions={
            mayDecline ? (
              <Button
                variant="secondary"
                onClick={() => {
                  act.clearError();
                  setReason('');
                  setDeclining(true);
                }}
                data-testid="company-gate-decline"
              >
                {t('m19CoDecline')}
              </Button>
            ) : null
          }
          alerts={
            !declining && act.error ? (
              <Note tone="warning" role="alert">
                {act.error}
              </Note>
            ) : null
          }
          journey={[]}
          journeyLabels={null}
          tabs={tabs}
          activeTab={activeTab}
          onSelectTab={setTab}
          tabStripLabel={detail.requestNumber}
        >
          <OpenForUnsavedPaper
            onArrive={(address) => {
              if (address.get('tab') === 'issuance') setTab('issuance');
            }}
          />
          {activeTab === 'request' ? (
            <CompanyRequestPane detail={detail} />
          ) : null}
          {activeTab === 'questions' ? (
            <CompanyQuestionsPane
              detail={detail}
              canHandle={canHandle}
              canOpenPapers={canOpenPapers}
              canOpenMedical={canOpenMedical}
              onChanged={setDetail}
            />
          ) : null}
          {activeTab === 'pricing' ? (
            <CompanyPricingPane
              detail={detail}
              canPrepare={canPrepare}
              canApprove={canApprove}
              onChanged={setDetail}
            />
          ) : null}
          {activeTab === 'application' ? (
            <CompanyApplicationPane
              detail={detail}
              canHandle={canApplication}
              onChanged={setDetail}
            />
          ) : null}
          {activeTab === 'issuance' ? (
            <CompanyIssuancePane
              detail={detail}
              canIssue={canIssue}
              canOpenMedical={canOpenMedical}
              onMoved={refresh}
            />
          ) : null}
          {activeTab === 'history' ? (
            <CompanyHistoryPane
              detail={detail}
              canHandle={canHandle}
              onChanged={setDetail}
            />
          ) : null}
        </RecordPage>
      ) : null}

      <SidePanel
        open={declining}
        heading={t('m19CoDecline')}
        closeLabel={t('commonClose')}
        onClose={() => setDeclining(false)}
        testId="company-gate-decline-panel"
      >
        <Form
          labels={{ declineReason: t('m19CoDeclineReason') }}
          onValidSubmit={() => void decline()}
          style={cgPanelFormStyle}
          data-testid="company-gate-decline-form"
        >
          <Field
            label={t('m19CoDeclineReason')}
            name="declineReason"
            hint={t('m19CoDeclineHint')}
            required
          >
            {(fp) => (
              <TextArea
                {...fp}
                name="declineReason"
                rows={4}
                required
                minLength={GATE_REASON_MIN_LENGTH}
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            )}
          </Field>
          {act.error ? (
            <Note tone="warning" role="alert">
              {act.error}
            </Note>
          ) : null}
          <div>
            <Button type="submit" variant="primary" disabled={act.busy}>
              {t('m19CoDeclineConfirm')}
            </Button>
          </div>
        </Form>
      </SidePanel>
    </main>
  );
}
