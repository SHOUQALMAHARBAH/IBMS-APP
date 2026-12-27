'use client';

/**
 * MODULE 4 item 15 — who has not been told yet that the office changed its privacy notice, and the
 * one act that tells them. Offered to a holder of `privacy-notice.notify`.
 *
 * The api tells a handful per request and answers where to go on; this pane asks again until nobody
 * is left, so a list of thousands never outlasts one request.
 */
import { useCallback, useEffect, useState } from 'react';

import { ApiError } from '../../lib/auth/api-client';
import { actionErrorText } from '../../lib/i18n/action-error';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { formatDate, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import {
  listChangedNotices,
  listNoticeCustomers,
  sendNoticeToCustomers,
  type ChangedNotice,
  type NoticeCustomer,
  type ToldView,
} from '../../lib/pdpl/privacy-notice-delivery-api';
import {
  Card,
  ConfirmButton,
  EmptyState,
  ErrorState,
  Field,
  Note,
  Select,
  SkeletonList,
  Tabs,
  Tile,
  Tiles,
} from '../ui';
import { Pagination } from '../ui/Pagination';
import {
  cfLineStyle,
  cfListRowStyle,
  cfListStyle,
  cfNarrowFieldStyle,
  cfQuietStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';

export function PrivacyNoticeDeliveryPane() {
  const { t, language } = useLanguage();
  const [state, setState] = useState<{
    emailConnected: boolean;
    notices: ChangedNotice[];
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [chosen, setChosen] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<{
    lines: string[];
    warn: boolean;
  } | null>(null);
  // The customers' list is read again whenever a sending ends.
  const [round, setRound] = useState(0);

  const load = useCallback(async () => {
    try {
      setState(await listChangedNotices());
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'm4PnRefusalAct', 'privacy-notice.notify')
          : actionErrorText(err, t, 'pnLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (loadError) return <ErrorState title={loadError} />;
  if (state === null)
    return <SkeletonList rows={3} label={t('commonLoading')} />;

  const notice =
    state.notices.find((row) => row.id === chosen) ?? state.notices[0];
  if (notice === undefined)
    return (
      <EmptyState
        title={t('m4PnNone')}
        description={t('m4PnNoneNext')}
        data-testid="notice-delivery-none"
      />
    );

  const nameOf = (row: ChangedNotice) =>
    t('m4PnVersion', {
      الموضع: t(ENUM_LABEL.PrivacyNoticeTouchpoint[row.touchpoint]),
      رقم: row.versionNumber,
      التاريخ: formatDate(row.publishedAt, language),
    });
  const reachable = notice.notTold - notice.noEmail;

  async function send(noticeId: string) {
    setOutcome(null);
    setProgress(0);
    let told = 0;
    let failed = 0;
    let stopped = false;
    try {
      let next: string | null = null;
      do {
        const result = await sendNoticeToCustomers(noticeId, next);
        told += result.sent;
        failed += result.failed;
        stopped = result.stopped;
        next = result.next;
        setProgress(told);
      } while (next !== null);
      setOutcome({
        lines: [
          t('m4PnSent', { العدد: told }),
          ...(failed > 0 ? [t('m4PnFailed', { العدد: failed })] : []),
          ...(stopped ? [t('m4PnStopped')] : []),
        ],
        warn: failed > 0 || stopped,
      });
    } catch (err) {
      // What was sent before the fault is recorded, so the count is said beside the refusal.
      setOutcome({
        lines: [
          actionErrorText(err, t, 'pnActionError'),
          ...(told > 0 ? [t('m4PnSent', { العدد: told })] : []),
        ],
        warn: true,
      });
    } finally {
      setProgress(null);
      await load();
      setRound((n) => n + 1);
    }
  }

  return (
    <div style={cfStackStyle} data-testid="notice-delivery">
      <Card title={t('m4PnHeading')} description={t('m4PnIntro')}>
        <div style={cfTightStackStyle}>
          {state.notices.length > 1 ? (
            <Field label={t('pnTouchpointLabel')} name="notice">
              {(fp) => (
                <Select
                  {...fp}
                  name="notice"
                  value={notice.id}
                  onChange={(e) => {
                    setChosen(e.target.value);
                    setOutcome(null);
                  }}
                  data-testid="notice-delivery-choose"
                >
                  {state.notices.map((row) => (
                    <option key={row.id} value={row.id}>
                      {nameOf(row)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          ) : (
            <p style={cfLineStyle}>{nameOf(notice)}</p>
          )}
          <Tiles>
            <Tile
              icon="mail"
              value={formatNumber(notice.notTold, language)}
              label={t('m4PnNotTold')}
              data-testid="notice-not-told"
            />
            <Tile
              icon="check"
              value={formatNumber(notice.told, language)}
              label={t('m4PnTold')}
              data-testid="notice-told"
            />
            <Tile
              icon="person-question"
              value={formatNumber(notice.noEmail, language)}
              label={t('m4PnNoEmail')}
              data-testid="notice-no-email"
            />
          </Tiles>
          {state.emailConnected ? null : (
            <Note tone="warning" data-testid="notice-mailbox-off">
              {t('m4PnMailboxOff')}
            </Note>
          )}
          {progress !== null ? (
            <Note tone="info" role="status">
              {t('m4PnSending', { العدد: progress })}
            </Note>
          ) : null}
          {outcome ? (
            <Note
              tone={outcome.warn ? 'warning' : 'info'}
              role="status"
              data-testid="notice-delivery-outcome"
            >
              {outcome.lines.map((line) => (
                <p key={line} style={cfLineStyle}>
                  {line}
                </p>
              ))}
            </Note>
          ) : null}
          {reachable > 0 ? (
            <div style={cfNarrowFieldStyle}>
              <ConfirmButton
                triggerLabel={t('m4PnSend')}
                heading={t('m4PnSend')}
                body={t('m4PnConfirm')}
                confirmLabel={t('m4PnSend')}
                cancelLabel={t('commonCancel')}
                tone="primary"
                variant="primary"
                disabled={progress !== null || !state.emailConnected}
                onConfirm={() => void send(notice.id)}
                testId="notice-delivery-send"
              />
            </div>
          ) : null}
        </div>
      </Card>
      <NoticeCustomers key={`${notice.id}-${round}`} notice={notice} />
    </div>
  );
}

function NoticeCustomers({ notice }: { notice: ChangedNotice }) {
  const { t, language } = useLanguage();
  const [view, setView] = useState<ToldView>('NOT_TOLD');
  const [page, setPage] = useState(0);
  const [list, setList] = useState<{
    view: ToldView;
    items: NoticeCustomer[];
    total: number;
    pageSize: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const answer = await listNoticeCustomers(notice.id, view, page);
        if (cancelled) return;
        setList({ ...answer, view });
        setError(null);
      } catch (err) {
        if (!cancelled) setError(actionErrorText(err, t, 'pnLoadError'));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [notice.id, view, page, t]);

  const shown = list?.view === view ? list : null;
  return (
    <div style={cfTightStackStyle}>
      <Tabs
        tabs={[
          { key: 'NOT_TOLD', label: t('m4PnNotTold'), count: notice.notTold },
          { key: 'TOLD', label: t('m4PnTold'), count: notice.told },
        ]}
        active={view}
        onSelect={(key) => {
          setView(key === 'TOLD' ? 'TOLD' : 'NOT_TOLD');
          setPage(0);
        }}
        label={t('m4PnHeading')}
      />
      {error ? (
        <ErrorState title={error} />
      ) : shown === null ? (
        <SkeletonList rows={4} label={t('commonLoading')} />
      ) : shown.items.length === 0 ? (
        <EmptyState title={t('m4PnNobody')} />
      ) : (
        <>
          <ul style={cfListStyle} data-testid="notice-customers">
            {shown.items.map((customer) => (
              <li key={customer.id} style={cfListRowStyle}>
                <span style={cfLineStyle}>
                  <bdi>{customer.name}</bdi>
                </span>
                <span style={cfQuietStyle}>
                  {customer.toldAt
                    ? t('m4PnToldOn', {
                        التاريخ: formatDate(customer.toldAt, language),
                      })
                    : t(
                        customer.hasEmail ? 'm4PnRowWaiting' : 'm4PnRowNoEmail',
                      )}
                </span>
              </li>
            ))}
          </ul>
          <Pagination
            page={page}
            pageSize={shown.pageSize}
            total={shown.total}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
