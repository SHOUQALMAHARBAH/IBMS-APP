'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate } from '../../../lib/i18n/format';
import { lineDisplayName } from '../../../lib/i18n/names';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { ApiError } from '../../../lib/auth/api-client';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import {
  WIND_DOWN_ARRANGEMENT_KINDS,
  downloadWindDownPaper,
  getLicenseWindDown,
  recordWindDownArrangement,
  type LicenseWindDown,
  type WindDownArrangementKind,
  type WindDownContract,
  type WindDownTab,
} from '../../../lib/broker-relations/broker-relations-api';
import {
  Badge,
  Button,
  DateField,
  EmptyState,
  ErrorState,
  Field,
  Form,
  Note,
  Select,
  SidePanel,
  SkeletonList,
  TextArea,
  TextInput,
} from '../../../components/ui';
import { Ltr } from '../../../components/ui/Ltr';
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
} from '../../../components/claim/claim-follow.styles';
import { brPanelStackStyle } from '../../../components/broker-relations/broker-relations.styles';
import {
  CustomerNameSearch,
  PaperButton,
  PaperField,
  insurerName,
} from '../../../components/broker-relations/shared';

/*
 * MODULE 13 item 6 — the contracts the office goes on serving after its licence is suspended or
 * cancelled (CBJ Instructions 9/2026 art. 22/ي): until each ends, or the legal maximum, whichever
 * is first.
 *
 * ⛔ IT WARNS AND RECORDS AND BLOCKS NOTHING. A contract with no arrangement, no written consent
 * or no date the company was told says so; none of the three stops anything from being saved.
 */

/** One page of the list. The server searches, counts both tabs and pages (leftover 4). */
const PAGE_SIZE = 25;
type Tab = WindDownTab;

const KIND_LABEL: Record<WindDownArrangementKind, TranslationKey> = {
  OTHER_LICENSED_BROKER: 'm13WdKindBroker',
  INSURER: 'm13WdKindInsurer',
};

const isOpen = (c: WindDownContract) =>
  c.missing.arrangement || c.missing.customerConsent || c.missing.insurerTold;

export default function LicenseWindDownPage() {
  const { user } = useAuth();
  const { t, language } = useLanguage();

  const canRead =
    hasPermission(user, 'license.wind-down.read') ||
    hasPermission(user, 'license.wind-down.manage');
  const canManage = hasPermission(user, 'license.wind-down.manage');

  const [view, setView] = useState<LicenseWindDown | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('open');
  const [page, setPage] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [listBusy, setListBusy] = useState(false);
  const [target, setTarget] = useState<WindDownContract | null>(null);
  const [kind, setKind] = useState<WindDownArrangementKind>(
    'OTHER_LICENSED_BROKER',
  );
  const [brokerName, setBrokerName] = useState('');
  const [brokerNumber, setBrokerNumber] = useState('');
  const [toldOn, setToldOn] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!canRead) return;
    setListBusy(true);
    try {
      setView(
        await getLicenseWindDown({
          tab,
          search: searchTerm || undefined,
          page,
          pageSize: PAGE_SIZE,
        }),
      );
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusalAnyOf(t, 'm13WdRefusalAct', [
              'license.wind-down.read',
              'license.wind-down.manage',
            ])
          : actionErrorText(err, t, 'm13LoadError'),
      );
    } finally {
      setListBusy(false);
    }
  }, [canRead, tab, searchTerm, page, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (!user) return null;

  if (!canRead) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm13WdRefusalAct', [
            'license.wind-down.read',
            'license.wind-down.manage',
          ])}
        />
      </main>
    );
  }

  function open(contract: WindDownContract) {
    const a = contract.arrangement;
    setPanelError(null);
    setMessage(null);
    setTarget(contract);
    setKind(a?.kind ?? 'OTHER_LICENSED_BROKER');
    setBrokerName(a?.otherBrokerName ?? '');
    setBrokerNumber(a?.otherBrokerLicenseNumber ?? '');
    setToldOn(a?.insurerToldOn ?? '');
    setNote('');
    setFile(null);
  }

  async function save() {
    if (target === null) return;
    setBusy(true);
    setPanelError(null);
    const byOtherBroker = kind === 'OTHER_LICENSED_BROKER';
    try {
      await recordWindDownArrangement(
        target.policyId,
        {
          kind,
          otherBrokerName: byOtherBroker ? brokerName.trim() : undefined,
          otherBrokerLicenseNumber: byOtherBroker
            ? brokerNumber.trim()
            : undefined,
          insurerToldOn: toldOn || undefined,
          note: note.trim() || undefined,
        },
        byOtherBroker ? file : null,
      );
      /* The route answers with the first page of every contract; this screen is on ONE tab,
         one search and one page of it, so the page it is on is read again. */
      await load();
      setTarget(null);
      setMessage(t('m13Saved'));
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm13ActionError'));
    } finally {
      setBusy(false);
    }
  }

  const date = (iso: string | null) =>
    iso === null ? t('m13NotRecorded') : formatDate(iso, language);

  // The page on screen belongs to the tab on screen only once its answer has arrived.
  const shownView = view !== null && view.tab === tab ? view : null;
  const rows = shownView?.items ?? [];
  const stopped = view !== null && view.stoppedAs !== 'NOT_STOPPED';

  const standing =
    view === null ? null : !stopped ? (
      <Note tone="info" data-testid="wind-down-standing">
        {t('m13WdNotStopped', { الأشهر: view.maxMonths ?? '—' })}
      </Note>
    ) : (
      <Note tone="warning" data-testid="wind-down-standing">
        {t(
          view.stoppedAs === 'SUSPENDED' ? 'm13WdSuspended' : 'm13WdCancelled',
          { التاريخ: date(view.since) },
        )}{' '}
        {view.since === null || view.maxMonths === null
          ? t('m13WdCannotCount')
          : t('m13WdRule', { الأشهر: view.maxMonths })}
        {view.decisionRef ? (
          <>
            {' '}
            {t('m13WdDecisionRef')} <Ltr>{view.decisionRef}</Ltr>
          </>
        ) : null}
      </Note>
    );

  const body =
    loadError ? (
      <ErrorState title={loadError} />
    ) : view === null ? (
      <SkeletonList rows={4} label={t('commonLoading')} />
    ) : !stopped ? (
      <EmptyState title={t('m13WdNothing')} data-testid="wind-down-empty" />
    ) : shownView === null ? (
      <SkeletonList rows={4} label={t('commonLoading')} />
    ) : rows.length === 0 && searchTerm ? (
      <EmptyState
        title={t('commonNoMatches')}
        data-testid="wind-down-no-match"
      />
    ) : rows.length === 0 ? (
      <EmptyState
        title={t(tab === 'open' ? 'm13WdOpenEmpty' : 'm13WdArrangedEmpty')}
        data-testid="wind-down-empty"
      />
    ) : (
      <ul style={cfListStyle} data-testid="wind-down-list">
        {rows.map((c) => (
          <li key={c.policyId} style={cfCardStyle} data-wind-down={c.policyId}>
            <div style={cfRowStyle}>
              <h3 style={cfHeadingStyle}>
                <Link href={`/policies/${c.policyId}`}>
                  <bdi>{lineDisplayName(c, language)}</bdi>
                </Link>
                {c.policyNumber ? (
                  <>
                    {' · '}
                    <Ltr>{c.policyNumber}</Ltr>
                  </>
                ) : null}
              </h3>
              <Badge
                tone={c.daysLeft <= 30 ? 'danger' : 'warning'}
                data-days-left={c.daysLeft}
              >
                {c.daysLeft >= 0
                  ? t('m13WdDaysLeft', { الأيام: c.daysLeft })
                  : t('m13WdPeriodOver')}
              </Badge>
            </div>
            <p style={cfLineStyle}>
              <Link href={`/customers/${c.customer.id}`}>
                <bdi>{c.customer.name}</bdi>
              </Link>
              {' — '}
              {insurerName(c.insurer, language)}
            </p>
            <p style={cfQuietStyle} data-ends-by={c.endsBy}>
              {t(
                c.endsBy === 'POLICY_END'
                  ? 'm13WdUntilPolicyEnd'
                  : 'm13WdUntilMaximum',
                { التاريخ: date(c.servedUntil) },
              )}
            </p>
            {c.arrangement ? (
              <p style={cfLineStyle} data-arrangement={c.arrangement.kind}>
                {t(KIND_LABEL[c.arrangement.kind])}
                {c.arrangement.otherBrokerName ? (
                  <>
                    {': '}
                    <bdi>{c.arrangement.otherBrokerName}</bdi>
                  </>
                ) : null}
                {c.arrangement.otherBrokerLicenseNumber ? (
                  <>
                    {' · '}
                    <Ltr>{c.arrangement.otherBrokerLicenseNumber}</Ltr>
                  </>
                ) : null}
              </p>
            ) : null}
            {c.arrangement?.insurerToldOn ? (
              <p style={cfQuietStyle}>
                {t('m13WdInsurerTold', {
                  التاريخ: date(c.arrangement.insurerToldOn),
                })}
              </p>
            ) : null}
            {isOpen(c) ? (
              <ul style={cfListStyle} data-missing={c.policyId}>
                {c.missing.arrangement ? (
                  <li style={cfQuietStyle}>{t('m13WdMissingArrangement')}</li>
                ) : null}
                {c.missing.customerConsent ? (
                  <li style={cfQuietStyle}>{t('m13WdMissingConsent')}</li>
                ) : null}
                {c.missing.insurerTold ? (
                  <li style={cfQuietStyle}>{t('m13WdMissingTold')}</li>
                ) : null}
              </ul>
            ) : null}
            <div style={cfRowStyle}>
              {c.arrangement?.customerConsent ? (
                <PaperButton
                  paper={c.arrangement.customerConsent}
                  label={t('m13WdOpenConsent')}
                  fetchPaper={downloadWindDownPaper}
                  testId={`wind-down-consent-${c.policyId}`}
                />
              ) : null}
              {canManage ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => open(c)}
                  data-testid={`wind-down-arrange-${c.policyId}`}
                >
                  {t(c.arrangement ? 'm13WdChange' : 'm13WdArrange')}
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    );

  const byBroker = kind === 'OTHER_LICENSED_BROKER';

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m13WdHeading')}
        description={t('m13WdIntro')}
        tabs={
          stopped
            ? [
                {
                  key: 'open',
                  label: t('m13WdTabOpen'),
                  count: view.counts.open,
                },
                {
                  key: 'arranged',
                  label: t('m13WdTabArranged'),
                  count: view.counts.arranged,
                },
              ]
            : []
        }
        activeTab={tab}
        onSelectTab={(key) => {
          setMessage(null);
          setPage(0);
          setTab(key as Tab);
        }}
        tabStripLabel={t('m13WdHeading')}
        data-testid="license-wind-down"
      >
        <div style={brPanelStackStyle} data-testid="wind-down-body">
          {standing}
          {message ? (
            <Note tone="info" role="status" data-testid="wind-down-message">
              {message}
            </Note>
          ) : null}
          {stopped && !loadError ? (
            <CustomerNameSearch
              onSearch={(term) => {
                setPage(0);
                setSearchTerm(term);
              }}
              testId="wind-down-search"
            />
          ) : null}
          {stopped && shownView !== null && !loadError ? (
            <Pagination
              page={shownView.page}
              pageSize={shownView.pageSize}
              total={shownView.total}
              onPageChange={setPage}
              busy={listBusy}
              placement="above"
            />
          ) : null}
          {body}
        </div>
      </SettingsPage>

      <SidePanel
        open={target !== null}
        heading={t('m13WdArrange')}
        closeLabel={t('commonClose')}
        onClose={() => setTarget(null)}
        testId="wind-down-panel"
        error={panelError}
      >
        {target ? (
          <Form
            labels={{
              kind: t('m13WdKind'),
              otherBrokerName: t('m13OtherBrokerName'),
              otherBrokerLicenseNumber: t('m13LicenceNumber'),
              file: t('m13WdConsentFile'),
              insurerToldOn: t('m13WdInsurerToldOn'),
              note: t('m13WdNote'),
            }}
            style={cfFormStyle}
            onValidSubmit={() => void save()}
          >
            <p style={cfLineStyle}>
              <bdi>{target.customer.name}</bdi>
              {' — '}
              <bdi>{lineDisplayName(target, language)}</bdi>
            </p>
            <Note tone="info">{t('m13WdWarnsOnly')}</Note>
            <Field label={t('m13WdKind')} name="kind" required>
              {(props) => (
                <Select
                  {...props}
                  name="kind"
                  required
                  value={kind}
                  onChange={(e) =>
                    setKind(e.target.value as WindDownArrangementKind)
                  }
                  data-testid="wind-down-kind"
                >
                  {WIND_DOWN_ARRANGEMENT_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {t(KIND_LABEL[k])}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {byBroker ? (
              <>
                <Field
                  label={t('m13OtherBrokerName')}
                  name="otherBrokerName"
                  required
                >
                  {(props) => (
                    <TextInput
                      {...props}
                      name="otherBrokerName"
                      dir="auto"
                      required
                      maxLength={200}
                      value={brokerName}
                      onChange={(e) => setBrokerName(e.target.value)}
                      data-testid="wind-down-broker-name"
                    />
                  )}
                </Field>
                <Field
                  label={t('m13LicenceNumber')}
                  name="otherBrokerLicenseNumber"
                >
                  {(props) => (
                    <TextInput
                      {...props}
                      name="otherBrokerLicenseNumber"
                      dir="ltr"
                      maxLength={80}
                      value={brokerNumber}
                      onChange={(e) => setBrokerNumber(e.target.value)}
                      data-testid="wind-down-broker-number"
                    />
                  )}
                </Field>
                <PaperField
                  label={t('m13WdConsentFile')}
                  hint={t('m13WdConsentHint')}
                  name="file"
                  file={file}
                  onChoose={setFile}
                  testId="wind-down-file"
                />
              </>
            ) : null}
            <DateField
              label={t('m13WdInsurerToldOn')}
              name="insurerToldOn"
              value={toldOn}
              onChange={setToldOn}
              notFuture
              hint={t('m13WdInsurerToldHint')}
              testId="wind-down-told-on"
            />
            <Field label={t('m13WdNote')} name="note">
              {(props) => (
                <TextArea
                  {...props}
                  name="note"
                  dir="auto"
                  rows={3}
                  maxLength={1000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  data-testid="wind-down-note"
                />
              )}
            </Field>
            <div>
              <Button
                type="submit"
                variant="primary"
                loading={busy}
                data-testid="wind-down-save"
              >
                {t('commonSave')}
              </Button>
            </div>
          </Form>
        ) : null}
      </SidePanel>
    </main>
  );
}
