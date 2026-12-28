'use client';

/**
 * MODULE 4 item 15 — who has not been told yet that the office changed its privacy notice, and the
 * one act that tells them. Offered to a holder of `privacy-notice.notify`.
 *
 * The api tells a handful per request and answers where to go on; this pane asks again until nobody
 * is left, so a list of thousands never outlasts one request.
 */
import { useCallback, useEffect, useState } from 'react';

import { isPermissionRefused } from '../../lib/auth/api-client';
import { actionErrorText } from '../../lib/i18n/action-error';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { formatDate, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../lib/i18n/translations';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import {
  listChangedNotices,
  listNoticeCustomers,
  recordToldAnotherWay,
  sendNoticeToCustomers,
  TOLD_CHANNELS,
  type ChangedNotice,
  type NoticeCustomer,
  type ToldChannel,
  type ToldView,
} from '../../lib/pdpl/privacy-notice-delivery-api';
import {
  ActForm,
  Button,
  Card,
  ConfirmButton,
  DateField,
  EmptyState,
  ErrorState,
  Field,
  FormCell,
  FormGrid,
  Note,
  Select,
  SidePanel,
  SkeletonList,
  Tabs,
  Tile,
  Tiles,
} from '../ui';
import { todayForDateInput } from '../ui/Field';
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

const CHANNEL_LABEL: Record<'EMAIL' | ToldChannel, TranslationKey> = {
  EMAIL: 'm7ChannelEmail',
  PHONE: 'm7ChannelPhone',
  IN_PERSON: 'm7ChannelInPerson',
  TEXT_MESSAGE: 'm7ChannelText',
  LETTER: 'm7ChannelLetter',
};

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
        isPermissionRefused(err)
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
      <NoticeCustomers
        key={`${notice.id}-${round}`}
        notice={notice}
        onRecorded={load}
      />
    </div>
  );
}

/** Where one customer stands, in a sentence. */
function rowWord(customer: NoticeCustomer): TranslationKey {
  if (customer.delivery === 'SENDING') return 'm7PnRowSending';
  if (customer.delivery === 'INTERRUPTED') return 'm7PnRowInterrupted';
  if (customer.delivery === 'FAILED') return 'm7PnRowFailed';
  return customer.hasEmail ? 'm4PnRowWaiting' : 'm4PnRowNoEmail';
}

function NoticeCustomers({
  notice,
  onRecorded,
}: {
  notice: ChangedNotice;
  onRecorded: () => Promise<void>;
}) {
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
  const [telling, setTelling] = useState<NoticeCustomer | null>(null);
  const [recorded, setRecorded] = useState<string | null>(null);
  const [round, setRound] = useState(0);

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
  }, [notice.id, view, page, round, t]);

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
      {recorded !== null ? (
        <Note tone="info" role="status" data-testid="notice-told-recorded">
          {t('m7PnRecorded', { العميل: recorded })}
        </Note>
      ) : null}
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
                  {customer.toldAt && customer.toldBy
                    ? t('m7PnToldRow', {
                        التاريخ: formatDate(customer.toldAt, language),
                        الطريقة: t(CHANNEL_LABEL[customer.toldBy]),
                        الاسم: customer.toldByName ?? '',
                      })
                    : t(rowWord(customer))}
                </span>
                {view === 'NOT_TOLD' && customer.delivery !== 'SENDING' ? (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setRecorded(null);
                      setTelling(customer);
                    }}
                    data-testid={`notice-told-else-${customer.id}`}
                  >
                    {t('m7PnToldElse')}
                  </Button>
                ) : null}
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
      {telling ? (
        <ToldAnotherWay
          notice={notice}
          customer={telling}
          onClose={() => setTelling(null)}
          onSaved={() => {
            setRecorded(telling.name);
            setTelling(null);
            setRound((n) => n + 1);
            void onRecorded();
          }}
        />
      ) : null}
    </div>
  );
}

function ToldAnotherWay({
  notice,
  customer,
  onClose,
  onSaved,
}: {
  notice: ChangedNotice;
  customer: NoticeCustomer;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useLanguage();
  const [channel, setChannel] = useState<ToldChannel | ''>('');
  const [toldOn, setToldOn] = useState(todayForDateInput());
  const [busy, setBusy] = useState(false);
  const labels = { channel: t('m7PnHow'), toldOn: t('m7PnWhen') };
  const errors = useFieldErrors(labels);

  async function save() {
    if (channel === '') return;
    setBusy(true);
    errors.clear();
    try {
      await recordToldAnotherWay(notice.id, customer.id, { channel, toldOn });
      onSaved();
    } catch (err) {
      errors.capture(err, 'pnActionError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      heading={t('m7PnToldElsePanel', { العميل: customer.name })}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={errors.banner}
      testId="notice-told-else-panel"
    >
      <p style={cfQuietStyle}>{t('m7PnToldElseIntro')}</p>
      <ActForm
        labels={labels}
        onValidSubmit={save}
        submitLabel={t('m7PnRecordSave')}
        busyLabel={t('commonWorking')}
        busy={busy}
        serverError={errors.fieldError}
        variant="primary"
        submitTestId="notice-told-else-save"
      >
        <FormGrid>
          <FormCell span={12}>
            <Field
              label={labels.channel}
              name="channel"
              required
              error={errors.fieldError('channel')}
            >
              {(fp) => (
                <Select
                  {...fp}
                  name="channel"
                  required
                  value={channel}
                  onChange={(e) =>
                    setChannel(e.target.value as ToldChannel | '')
                  }
                  data-testid="notice-told-else-how"
                >
                  <option value="">{t('m3NoChoice')}</option>
                  {TOLD_CHANNELS.map((code) => (
                    <option key={code} value={code}>
                      {t(CHANNEL_LABEL[code])}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </FormCell>
          <FormCell span={12}>
            <DateField
              label={labels.toldOn}
              name="toldOn"
              required
              max={todayForDateInput()}
              value={toldOn}
              onChange={setToldOn}
              error={errors.fieldError('toldOn')}
              testId="notice-told-else-when"
            />
          </FormCell>
        </FormGrid>
      </ActForm>
    </SidePanel>
  );
}
