'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { ApiError } from '../../../lib/auth/api-client';
import { useLanguage } from '../../../lib/i18n/language-context';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate, formatDateTime } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { ReportSuspicion } from '../../../components/module15/ReportSuspicion';
import type { TranslationKey } from '../../../lib/i18n/translations';
import {
  SUSPICION_DECISIONS,
  decideSuspicionReport,
  downloadUnitForm,
  getSuspicionReports,
  openSuspicionReport,
  recordUnitNotice,
  type SuspicionDecision,
  type SuspicionReportDetail,
  type SuspicionReportEvent,
  type SuspicionReportPage,
  type SuspicionReportRow,
  type SuspicionState,
  type SuspicionTab,
} from '../../../lib/aml-program/aml-program-api';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  Form,
  Note,
  PageHeader,
  Select,
  SidePanel,
  SkeletonList,
  TextArea,
  TextInput,
} from '../../../components/ui';
import { Pagination } from '../../../components/ui/Pagination';
import { SettingsPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../../../components/claim/claim-follow.styles';
import { brPanelStackStyle } from '../../../components/broker-relations/broker-relations.styles';
import {
  PaperButton,
  PaperField,
} from '../../../components/broker-relations/shared';

/*
 * MODULE 15 item 13 — the register of suspicion reports, for the notification officer and his
 * deputy alone (`suspicion.manage`).
 *
 * 🔴 AML Instructions 2/2016 art. 16/ج — no tipping off. Nothing on this screen links to a
 * customer's file and nothing here is drawn anywhere else: a link FROM a report to a file is a
 * click that writes a READ row on that file, naming the officer, for the file's own readers.
 * Opening a report is recorded in the report's own record, shown at the foot of the panel.
 */

const PAGE_SIZE = 25;

const STATE_LABEL: Record<SuspicionState, TranslationKey> = {
  AWAITING_DECISION: 'm15pSrStateAwaiting',
  FILED: 'm15pSrStateFiled',
  TO_NOTIFY_UNIT: 'm15pSrStateToNotify',
  UNIT_NOTIFIED: 'm15pSrStateNotified',
};
const STATE_TONE: Record<
  SuspicionState,
  'warning' | 'neutral' | 'danger' | 'success'
> = {
  AWAITING_DECISION: 'warning',
  FILED: 'neutral',
  TO_NOTIFY_UNIT: 'danger',
  UNIT_NOTIFIED: 'success',
};
const DECISION_LABEL: Record<SuspicionDecision, TranslationKey> = {
  NOTIFY_UNIT: 'm15pSrDecisionNotify',
  FILED: 'm15pSrDecisionFile',
};
const EMPTY: Record<SuspicionTab, readonly [TranslationKey, TranslationKey]> = {
  awaiting: ['m15pSrAwaitingEmpty', 'm15pSrAwaitingEmptyNext'],
  decided: ['m15pSrDecidedEmpty', 'm15pSrDecidedEmptyNext'],
  keeping: ['m11SrKeepingEmpty', 'm11SrKeepingEmptyNext'],
};
const EVENT_LABEL: Record<SuspicionReportEvent['kind'], TranslationKey> = {
  REPORTED: 'm15pSrEventReported',
  OPENED: 'm15pSrEventOpened',
  DECIDED: 'm15pSrEventDecided',
  UNIT_NOTIFIED: 'm15pSrEventUnitNotified',
  FORM_OPENED: 'm15pSrEventFormOpened',
};

export default function SuspicionReportsPage() {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const canRead = hasPermission(user, 'suspicion.manage');

  const [tab, setTab] = useState<SuspicionTab>('awaiting');
  const [page, setPage] = useState(0);
  const [view, setView] = useState<SuspicionReportPage | null>(null);
  const [shownTab, setShownTab] = useState<SuspicionTab | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [listBusy, setListBusy] = useState(false);

  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SuspicionReportDetail | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [decision, setDecision] = useState<SuspicionDecision>('NOTIFY_UNIT');
  const [reason, setReason] = useState('');
  const [noticeAt, setNoticeAt] = useState('');
  const [noticeBy, setNoticeBy] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!canRead) return;
    setListBusy(true);
    try {
      setView(
        await getSuspicionReports({ state: tab, page, pageSize: PAGE_SIZE }),
      );
      setShownTab(tab);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'm15pSrRefusalAct', 'suspicion.manage')
          : actionErrorText(err, t, 'm15pLoadError'),
      );
    } finally {
      setListBusy(false);
    }
  }, [canRead, tab, page, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (!user) return null;

  if (!canRead) {
    return (
      <main style={pageStackStyle} data-testid="suspicion-reports">
        {/*
          Every employee reaches this screen: reporting is everybody's duty (art. 16/أ). The
          REGISTER under the button is the officer's, and whoever may not read it is told so by
          name — and no request for it is made on his behalf.
        */}
        <PageHeader
          title={t('m15pSrHeading')}
          description={t('m15pRnIntro')}
          actions={<ReportSuspicion />}
        />
        <Note tone="neutral" data-testid="suspicion-register-refused">
          {permissionRefusal(t, 'm15pSrRefusalAct', 'suspicion.manage')}
        </Note>
      </main>
    );
  }

  const time = (iso: string) => formatDateTime(iso, language);
  const who = (name: string | null) => name ?? t('m15pUnknownPerson');

  function about(row: SuspicionReportRow) {
    if (row.customer === null && !row.subjectName) {
      return <span>{t('m15pSrNoSubject')}</span>;
    }
    return (
      <>
        {row.customer ? <bdi>{row.customer.name}</bdi> : null}
        {row.customer && row.subjectName ? ' — ' : null}
        {row.subjectName ? <bdi>{row.subjectName}</bdi> : null}
      </>
    );
  }

  // Said here and nowhere else: whoever runs the erasure reads «not due yet», as for any other file.
  const keeping = (row: SuspicionReportRow) =>
    row.keepsFile ? (
      <Note tone="warning" data-testid={`suspicion-keeps-${row.id}`}>
        {row.keepsFile.until
          ? t('m11SrKeepsUntil', {
              التاريخ: formatDate(row.keepsFile.until, language),
            })
          : t('m11SrKeepsUndecided')}
      </Note>
    ) : null;

  function resetForms() {
    setDecision('NOTIFY_UNIT');
    setReason('');
    setNoticeAt('');
    setNoticeBy('');
    setFile(null);
  }

  function open(row: SuspicionReportRow) {
    setPanelError(null);
    setMessage(null);
    setDetail(null);
    resetForms();
    setOpenId(row.id);
    openSuspicionReport(row.id)
      .then(setDetail)
      .catch((err: unknown) =>
        setPanelError(actionErrorText(err, t, 'm15pLoadError')),
      );
  }

  async function act(run: () => Promise<SuspicionReportDetail>) {
    setBusy(true);
    setPanelError(null);
    try {
      setDetail(await run());
      resetForms();
      setMessage(t('m15pSaved'));
      await load();
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm15pActionError'));
    } finally {
      setBusy(false);
    }
  }

  const rows = view !== null && shownTab === tab ? view.items : null;

  const body = loadError ? (
    <ErrorState title={loadError} />
  ) : rows === null ? (
    <SkeletonList rows={4} label={t('commonLoading')} />
  ) : rows.length === 0 ? (
    <EmptyState
      title={t(EMPTY[tab][0])}
      description={t(EMPTY[tab][1])}
      data-testid="suspicion-empty"
    />
  ) : (
    <ul style={cfListStyle} data-testid="suspicion-list">
      {rows.map((row) => (
        <li key={row.id} style={cfCardStyle} data-suspicion={row.id}>
          <div style={cfRowStyle}>
            <h3 style={cfHeadingStyle}>
              {t('m15pSrAbout')} {about(row)}
            </h3>
            <Badge tone={STATE_TONE[row.state]} data-state={row.state}>
              {t(STATE_LABEL[row.state])}
            </Badge>
          </div>
          <p style={cfQuietStyle}>
            {t('m15pSrReportedBy', {
              الاسم: who(row.reportedByName),
              الوقت: time(row.reportedAt),
            })}
          </p>
          {keeping(row)}
          <div style={cfRowStyle}>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => open(row)}
              data-testid={`suspicion-open-${row.id}`}
            >
              {t('m15pSrOpen')}
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );

  const decisionForm =
    detail && detail.state === 'AWAITING_DECISION' ? (
      <Form
        labels={{ decision: t('m15pSrDecision'), reason: t('m15pSrReason') }}
        style={cfFormStyle}
        onValidSubmit={() =>
          void act(() =>
            decideSuspicionReport(detail.id, {
              decision,
              reason: reason.trim() || undefined,
            }),
          )
        }
      >
        <h3 style={cfHeadingStyle}>{t('m15pSrDecisionHeading')}</h3>
        <Note tone="info">{t('m15pSrDecisionOnce')}</Note>
        <Field label={t('m15pSrDecision')} name="decision" required>
          {(props) => (
            <Select
              {...props}
              name="decision"
              required
              value={decision}
              onChange={(e) => setDecision(e.target.value as SuspicionDecision)}
              data-testid="suspicion-decision"
            >
              {SUSPICION_DECISIONS.map((d) => (
                <option key={d} value={d}>
                  {t(DECISION_LABEL[d])}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field
          label={t('m15pSrReason')}
          name="reason"
          hint={t('m15pSrReasonHint')}
          required={decision === 'FILED'}
        >
          {(props) => (
            <TextArea
              {...props}
              name="reason"
              dir="auto"
              rows={3}
              required={decision === 'FILED'}
              minLength={decision === 'FILED' ? 10 : undefined}
              maxLength={2000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              data-testid="suspicion-reason"
            />
          )}
        </Field>
        <div>
          <Button
            type="submit"
            variant="primary"
            loading={busy}
            data-testid="suspicion-decide"
          >
            {t('m15pSrDecide')}
          </Button>
        </div>
      </Form>
    ) : null;

  const noticeForm =
    detail && detail.state === 'TO_NOTIFY_UNIT' ? (
      <Form
        labels={{
          notifiedAt: t('m15pSrNoticeAt'),
          notifiedBy: t('m15pSrNoticeBy'),
          file: t('m15pSrNoticeFile'),
        }}
        style={cfFormStyle}
        onValidSubmit={() =>
          void act(() =>
            recordUnitNotice(
              detail.id,
              {
                notifiedAt: new Date(noticeAt).toISOString(),
                notifiedBy: noticeBy.trim(),
              },
              file,
            ),
          )
        }
      >
        <h3 style={cfHeadingStyle}>{t('m15pSrNoticeHeading')}</h3>
        <Field label={t('m15pSrNoticeAt')} name="notifiedAt" required>
          {(props) => (
            <TextInput
              {...props}
              name="notifiedAt"
              type="datetime-local"
              required
              value={noticeAt}
              onChange={(e) => setNoticeAt(e.target.value)}
              data-testid="suspicion-notice-at"
            />
          )}
        </Field>
        <Field
          label={t('m15pSrNoticeBy')}
          name="notifiedBy"
          hint={t('m15pSrNoticeByHint')}
          required
        >
          {(props) => (
            <TextInput
              {...props}
              name="notifiedBy"
              dir="auto"
              required
              maxLength={300}
              value={noticeBy}
              onChange={(e) => setNoticeBy(e.target.value)}
              data-testid="suspicion-notice-by"
            />
          )}
        </Field>
        <PaperField
          label={t('m15pSrNoticeFile')}
          hint={t('m15pSrNoticeFileHint')}
          name="file"
          file={file}
          onChoose={setFile}
          testId="suspicion-notice-file"
        />
        <div>
          <Button
            type="submit"
            variant="primary"
            loading={busy}
            data-testid="suspicion-record-notice"
          >
            {t('m15pSrRecordNotice')}
          </Button>
        </div>
      </Form>
    ) : null;

  const panelBody =
    openId === null ? null : detail === null ? (
      panelError ? null : (
        <SkeletonList rows={3} label={t('commonLoading')} />
      )
    ) : (
      <div style={cfStackStyle} data-testid="suspicion-detail">
        <div style={cfRowStyle}>
          <p style={cfLineStyle}>
            {t('m15pSrAbout')} {about(detail)}
          </p>
          <Badge tone={STATE_TONE[detail.state]} data-state={detail.state}>
            {t(STATE_LABEL[detail.state])}
          </Badge>
        </div>
        <p style={cfQuietStyle}>
          {t('m15pSrReportedBy', {
            الاسم: who(detail.reportedByName),
            الوقت: time(detail.reportedAt),
          })}
        </p>
        <section style={cfTightStackStyle}>
          <h3 style={cfHeadingStyle}>{t('m15pSrDescription')}</h3>
          <p style={cfLineStyle} dir="auto" data-testid="suspicion-description">
            {detail.description}
          </p>
        </section>
        {message ? (
          <Note tone="info" role="status" data-testid="suspicion-message">
            {message}
          </Note>
        ) : null}
        {detail.decision && detail.decidedAt ? (
          <section style={cfTightStackStyle} data-testid="suspicion-decided">
            <p style={cfLineStyle}>
              {t('m15pSrDecidedLine', {
                الاسم: who(detail.decidedByName),
                الوقت: time(detail.decidedAt),
                القرار: t(DECISION_LABEL[detail.decision]),
              })}
            </p>
            {detail.decisionReason ? (
              <p style={cfQuietStyle} dir="auto">
                {t('m15pSrReasonLine', { السبب: detail.decisionReason })}
              </p>
            ) : null}
          </section>
        ) : null}
        {detail.unitNotifiedAt ? (
          <section style={cfTightStackStyle} data-testid="suspicion-notified">
            <p style={cfLineStyle}>
              {t('m15pSrNoticeLine', {
                الوقت: time(detail.unitNotifiedAt),
                الكيفية: detail.unitNotifiedBy ?? '',
              })}
            </p>
            {detail.unitForm ? (
              <div>
                <PaperButton
                  paper={{
                    documentId: detail.id,
                    fileName: detail.unitForm.fileName ?? 'form',
                  }}
                  label={t('m15pSrOpenForm')}
                  fetchPaper={downloadUnitForm}
                  testId="suspicion-open-form"
                />
              </div>
            ) : null}
          </section>
        ) : null}
        {decisionForm}
        {noticeForm}
        <section style={cfTightStackStyle} data-testid="suspicion-trail">
          <h3 style={cfHeadingStyle}>{t('m15pSrTrailHeading')}</h3>
          <ul style={cfListStyle}>
            {detail.events.map((event) => (
              <li key={event.id} style={cfQuietStyle} data-event={event.kind}>
                {t('m15pSrEventLine', {
                  الحدث: t(EVENT_LABEL[event.kind]),
                  الاسم: who(event.byName),
                  الوقت: time(event.at),
                })}
              </li>
            ))}
          </ul>
        </section>
      </div>
    );

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m15pSrHeading')}
        description={t('m15pSrIntro')}
        createAction={<ReportSuspicion />}
        tabs={[
          {
            key: 'awaiting',
            label: t('m15pSrTabAwaiting'),
            count: view?.counts.awaiting ?? null,
          },
          {
            key: 'decided',
            label: t('m15pSrTabDecided'),
            count: view?.counts.decided ?? null,
          },
          {
            key: 'keeping',
            label: t('m11SrTabKeeping'),
            count: view?.counts.keeping ?? null,
          },
        ]}
        activeTab={tab}
        onSelectTab={(key) => {
          setPage(0);
          setTab(key as SuspicionTab);
        }}
        tabStripLabel={t('m15pSrHeading')}
        data-testid="suspicion-reports"
      >
        <div style={brPanelStackStyle} data-testid="suspicion-body">
          {rows !== null && view !== null && !loadError ? (
            <Pagination
              page={view.page}
              pageSize={view.pageSize}
              total={view.total}
              onPageChange={setPage}
              busy={listBusy}
              placement="above"
            />
          ) : null}
          {body}
        </div>
      </SettingsPage>

      <SidePanel
        open={openId !== null}
        heading={t('m15pSrDetailHeading')}
        closeLabel={t('commonClose')}
        onClose={() => {
          setOpenId(null);
          setMessage(null);
        }}
        testId="suspicion-panel"
        error={panelError}
      >
        {panelBody}
      </SidePanel>
    </main>
  );
}
