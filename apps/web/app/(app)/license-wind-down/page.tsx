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
import {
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

const PAGE = 25;
type Tab = 'open' | 'arranged';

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
  const [shown, setShown] = useState(PAGE);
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
    try {
      setView(await getLicenseWindDown());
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
    }
  }, [canRead, t]);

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
      const next = await recordWindDownArrangement(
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
      /* The route answers with the whole list, so it is put where the list goes; a body that is
         not the list is followed by a read instead. */
      if (next && Array.isArray(next.contracts)) setView(next);
      else await load();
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

  const contracts = view?.contracts ?? [];
  const rows = contracts.filter((c) =>
    tab === 'open' ? isOpen(c) : !isOpen(c),
  );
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
    loadError && view === null ? (
      <ErrorState title={loadError} />
    ) : view === null ? (
      <SkeletonList rows={4} label={t('commonLoading')} />
    ) : !stopped ? (
      <EmptyState title={t('m13WdNothing')} data-testid="wind-down-empty" />
    ) : rows.length === 0 ? (
      <EmptyState
        title={t(tab === 'open' ? 'm13WdOpenEmpty' : 'm13WdArrangedEmpty')}
        data-testid="wind-down-empty"
      />
    ) : (
      <ul style={cfListStyle} data-testid="wind-down-list">
        {rows.slice(0, shown).map((c) => (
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
        {rows.length > shown ? (
          <div>
            <Button
              variant="secondary"
              onClick={() => setShown(shown + PAGE)}
              data-testid="wind-down-more"
            >
              {t('m13ShowMore', { الباقي: rows.length - shown })}
            </Button>
          </div>
        ) : null}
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
                  count: contracts.filter(isOpen).length,
                },
                {
                  key: 'arranged',
                  label: t('m13WdTabArranged'),
                  count: contracts.filter((c) => !isOpen(c)).length,
                },
              ]
            : []
        }
        activeTab={tab}
        onSelectTab={(key) => {
          setMessage(null);
          setShown(PAGE);
          setTab(key as Tab);
        }}
        tabStripLabel={t('m13WdHeading')}
        data-testid="license-wind-down"
      >
        {standing}
        {message ? (
          <Note tone="info" role="status" data-testid="wind-down-message">
            {message}
          </Note>
        ) : null}
        {body}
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
