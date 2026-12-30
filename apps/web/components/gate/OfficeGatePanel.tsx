'use client';

import { ltrIsolate } from '../../lib/i18n/bidi';
import { useCallback, useEffect, useState } from 'react';
import { isPermissionRefused } from '../../lib/auth/api-client';
import { hasPermission } from '../../lib/auth/permissions';
import { useAuth } from '../../lib/auth/auth-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate, formatDateTime, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  officeAnswerInformation,
  officeGateRoutes,
  officeGateView,
  officeSendApplication,
  officeSendThroughPortal,
  type GateQuotationKind,
  type GateRequestState,
  type OfficeGateRoute,
  type OfficeGateView,
} from '../../lib/gate/gate-api';
import { Button, Note } from '../ui';
import { OfficeApplicationForm } from './OfficeApplicationForm';
import { OfficeIssuancePart } from './OfficeIssuancePart';
import { OfficeQuestionCard } from './OfficeQuestionCard';
import {
  m6CardStyle,
  m6HeadingStyle,
  m6LetterStyle,
  m6ListStyle,
  m6QuietStyle,
  m6RowStyle,
  m6StackStyle,
} from '../module6/module6.styles';

const KIND_KEY: Record<GateQuotationKind, TranslationKey> = {
  ORIGINAL: 'm19OfKindOriginal',
  REVISION: 'm19OfKindRevision',
  EXTENSION: 'm19OfKindExtension',
  AMENDMENT: 'm19OfKindAmendment',
};

/** The states in which the chosen company issues the policy, or has. */
const ISSUING: readonly GateRequestState[] = [
  'SELECTED',
  'ISSUANCE_PENDING',
  'POLICY_ISSUED',
  'SENT_TO_BROKER',
  'COMPLETED',
];

/**
 * 🔴 MODULE 19 ITEMS 8, 10, 12, 13 AND 17 — THE OFFICE'S SIDE OF THE PORTAL, ONE CARD PER COMPANY.
 *
 * Item 8: «the office sees which route each company has before sending». So the route is the
 * first line of every card, and it is read from the api — a company linked to a portal
 * organization receives inside the system, a company this office registered itself keeps the
 * download, and the card of the second kind carries no portal button at all (a control a reader
 * cannot use does not exist on their screen).
 *
 * ⛔ WHAT THIS PANEL CANNOT SHOW, BECAUSE THE API DOES NOT SEND IT: a price the company has not
 * approved, the company's internal notes, and who at the company did anything. The office's view
 * is `GateRequest` and its approved `GateQuotation` rows; drafts and notes live in tables whose
 * policy admits the company alone.
 *
 * ⚠️ THE STATE WORD IS THE API'S (`stateLabelAr`), the same one the company reads, so the two
 * sides cannot name one state two ways.
 */
export function OfficeGatePanel({
  rfqId,
  names,
  reloadSignal,
  onChanged,
}: {
  rfqId: string;
  /** submissionId → the company's display name, from the request the page already holds. */
  names: Record<string, string>;
  /** Bumped by the page when something outside this panel changed a line. */
  reloadSignal: number;
  /** A send or an answer moved a line: the page re-reads the request. */
  onChanged: () => void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const canAct = hasPermission(user, 'rfq.insurer.update');
  const canApply = hasPermission(user, 'insurance-application.manage');

  const [routes, setRoutes] = useState<OfficeGateRoute[] | null>(null);
  const [views, setViews] = useState<Record<string, OfficeGateView>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [rowError, setRowError] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      // `?? []`: a fixture that answers this route with another body is «no portal lines».
      const list = (await officeGateRoutes(rfqId)) ?? [];
      const rows = Array.isArray(list) ? list : [];
      setRoutes(rows);
      const sent = rows.filter((r) => (r?.gate ?? null) !== null);
      const loaded = await Promise.all(
        sent.map(
          async (r) =>
            [r.rfqInsurerId, await officeGateView(r.rfqInsurerId)] as const,
        ),
      );
      setViews(
        Object.fromEntries(
          loaded.filter(
            (pair): pair is readonly [string, OfficeGateView] =>
              pair[1] != null,
          ),
        ),
      );
      setLoadError(null);
    } catch (err) {
      // A reader without the code is shown the request as before; this panel is simply absent.
      if (isPermissionRefused(err)) {
        setRoutes([]);
        return;
      }
      setLoadError(actionErrorText(err, t, 'm19OfLoadError'));
    }
  }, [rfqId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load, reloadSignal]);

  async function act(
    rowId: string,
    fallback: TranslationKey,
    work: () => Promise<unknown>,
  ) {
    setBusy(rowId);
    setRowError((prev) => ({ ...prev, [rowId]: '' }));
    try {
      await work();
      await load();
      onChanged();
    } catch (err) {
      setRowError((prev) => ({
        ...prev,
        [rowId]: actionErrorText(err, t, fallback),
      }));
    } finally {
      setBusy(null);
    }
  }

  if (loadError) return <p role="alert">{loadError}</p>;
  if (routes === null || routes.length === 0) return null;
  // What came back from a company is read before the companies nothing was sent to.
  const sentFirst = [...routes].sort(
    (a, b) => Number(a.gate === null) - Number(b.gate === null),
  );

  return (
    <section style={m6StackStyle} data-testid="rfq-gate">
      <h3 style={m6HeadingStyle}>{t('m19OfTitle')}</h3>
      <p style={m6QuietStyle}>{t('m19OfIntro')}</p>
      {sentFirst.map((line) => {
        const id = line.rfqInsurerId;
        const view = views[id] ?? null;
        const portal = line.route === 'PORTAL';
        const questions = view?.informationRequests ?? [];
        const quotations = view?.quotations ?? [];
        const applications = view?.applications ?? [];
        const events = view?.events ?? [];
        const letter =
          [...events].reverse().find((e) => (e.message ?? null) !== null)
            ?.message ?? null;
        return (
          <div key={id} style={m6CardStyle} data-testid={`rfq-gate-line-${id}`}>
            <div style={m6RowStyle}>
              <strong>{names[id] ?? ''}</strong>
              <span
                data-testid={`rfq-gate-route-${id}`}
                data-route={line.route}
              >
                {t(portal ? 'm19OfRoutePortal' : 'm19OfRouteDownload')}
              </span>
              {portal && line.gate === null && canAct ? (
                <Button
                  disabled={busy === id}
                  onClick={() =>
                    void act(id, 'm19OfSendError', () =>
                      officeSendThroughPortal(id),
                    )
                  }
                  data-testid={`rfq-gate-send-${id}`}
                >
                  {t('m19OfSend')}
                </Button>
              ) : null}
            </div>

            {view !== null ? (
              <>
                <p data-testid={`rfq-gate-state-${id}`} data-state={view.state}>
                  {t('m19OfState', { الحالة: view.stateLabelAr })}
                </p>
                <p style={m6QuietStyle}>
                  {t('m19OfSentAt', {
                    الوقت: formatDateTime(view.sentAt, language),
                    الاسم: view.sentByName,
                  })}
                  {' · '}
                  {view.firstOpenedAt
                    ? t('m19OfOpenedAt', {
                        الوقت: formatDateTime(view.firstOpenedAt, language),
                      })
                    : t('m19OfNotOpened')}
                </p>
                {view.declineReason ? (
                  <Note tone="warning" data-testid={`rfq-gate-decline-${id}`}>
                    {t('m19OfDeclineReason', { السبب: view.declineReason })}
                  </Note>
                ) : null}
              </>
            ) : null}

            {questions.length > 0 ? (
              <div style={m6StackStyle}>
                <h4 style={m6HeadingStyle}>{t('m19OfQuestions')}</h4>
                {questions.map((q) => (
                  <OfficeQuestionCard
                    key={q.id}
                    rfqId={rfqId}
                    question={q}
                    canAnswer={canAct}
                    busy={busy === id}
                    onAnswer={(body) =>
                      void act(id, 'm19OfAnswerError', () =>
                        officeAnswerInformation(q.id, body),
                      )
                    }
                  />
                ))}
              </div>
            ) : null}

            {quotations.length > 0 ? (
              <div style={m6StackStyle}>
                <h4 style={m6HeadingStyle}>{t('m19OfQuotations')}</h4>
                <p style={m6QuietStyle}>{t('m19OfQuotationNote')}</p>
                <ul
                  style={m6ListStyle}
                  data-testid={`rfq-gate-quotations-${id}`}
                >
                  {quotations.map((q) => (
                    <li key={q.id}>
                      {t(KIND_KEY[q.kind] ?? 'm19OfKindOriginal')}
                      {' — '}
                      {t('m19OfQuotationLine', {
                        الإصدار: q.versionNumber,
                        الرقم: ltrIsolate(q.quotationNumber),
                        الإجمالي: formatMoney(q.total, language, q.currency),
                        التاريخ: formatDate(q.validUntil, language),
                      })}
                      {q.amendmentReason ? (
                        <>
                          {' — '}
                          {t('m19OfAmendmentReason', {
                            السبب: q.amendmentReason,
                          })}
                        </>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {view !== null &&
            (view.state === 'SELECTED' || applications.length > 0) ? (
              <div style={m6StackStyle}>
                <h4 style={m6HeadingStyle}>{t('m19OfApplication')}</h4>
                {applications.map((a) => (
                  <div key={a.id} data-testid={`rfq-gate-application-${a.id}`}>
                    <p>
                      {t('m19OfApplicationSent', {
                        الوقت: formatDateTime(a.sentAt, language),
                      })}
                      {' · '}
                      {a.openedAt
                        ? t('m19OfApplicationOpened', {
                            الوقت: formatDateTime(a.openedAt, language),
                          })
                        : t('m19OfApplicationNotOpened')}
                    </p>
                    {(a.responses ?? []).map((r) => (
                      <p key={r.id}>
                        {r.kind === 'ACCEPTED'
                          ? t('m19OfApplicationAccepted', {
                              الوقت: formatDateTime(r.respondedAt, language),
                            })
                          : t('m19OfApplicationRefused', {
                              الوقت: formatDateTime(r.respondedAt, language),
                              السبب: r.note ?? '',
                            })}
                      </p>
                    ))}
                  </div>
                ))}
                {applications.length === 0 && canApply ? (
                  <OfficeApplicationForm
                    rfqInsurerId={id}
                    busy={busy === id}
                    onSend={(application) =>
                      void act(id, 'm19OfApplicationError', () =>
                        officeSendApplication(id, application),
                      )
                    }
                  />
                ) : null}
              </div>
            ) : null}

            {view !== null && ISSUING.includes(view.state) ? (
              <OfficeIssuancePart
                rfqInsurerId={id}
                rfqId={rfqId}
                reloadSignal={reloadSignal}
                onChanged={async () => {
                  await load();
                  onChanged();
                }}
              />
            ) : null}

            {letter !== null ? (
              <div style={m6StackStyle}>
                <h4 style={m6HeadingStyle}>{t('m19OfLetter')}</h4>
                <p style={m6LetterStyle} data-testid={`rfq-gate-letter-${id}`}>
                  {letter}
                </p>
              </div>
            ) : null}

            {events.length > 0 ? (
              <details>
                <summary>{t('m19OfHistory')}</summary>
                <ul style={m6ListStyle} data-testid={`rfq-gate-history-${id}`}>
                  {events.map((e) => (
                    <li key={e.id}>
                      {t('m19OfEventLine', {
                        الحالة: e.toStateLabelAr ?? '',
                        الوقت: formatDateTime(e.occurredAt, language),
                      })}
                      {e.reason ? ` — ${e.reason}` : ''}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}

            {rowError[id] ? <p role="alert">{rowError[id]}</p> : null}
          </div>
        );
      })}
    </section>
  );
}
