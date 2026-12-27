'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate } from '../../../lib/i18n/format';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { ApiError } from '../../../lib/auth/api-client';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import {
  completeCoBrokerage,
  downloadCoBrokeragePaper,
  listCoBrokerage,
  recordCoBrokerage,
  type BrokerPaper,
  type CoBrokerageAgreement,
  type CoBrokerageList,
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
  SidePanel,
  SkeletonList,
  TextArea,
  TextInput,
} from '../../../components/ui';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { Ltr } from '../../../components/ui/Ltr';
import { SettingsPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  cfCardStyle,
  cfFormStyle,
  cfGridStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfNarrowFieldStyle,
  cfQuietStyle,
  cfRowStyle,
  cfTightStackStyle,
} from '../../../components/claim/claim-follow.styles';
import {
  InsurerField,
  PaperButton,
  PaperField,
  insurerName,
} from '../../../components/broker-relations/shared';

/*
 * MODULE 13 item 8 — the co-brokerage agreement (CBJ Instructions 9/2026 art. 16/ط): one record
 * per case, four conditions, each with its evidence or a written reason it is missing.
 *
 * ⛔ THE SPLIT IS STORED AND COMPUTES NOTHING. Sharing the commission is part 2 of the module
 * and waits for module 9; the screen says so beside the two boxes.
 *
 * ⛔ AND THERE IS NO BOX FOR A SECOND BROKER'S NUMBER (item 9): one broker registration number
 * is fixed on a policy schedule, and the api refuses a second by name.
 */

const PAGE = 25;
const REASON_MIN = 10;

type ConditionKey =
  | 'otherBrokerLicensed'
  | 'customerConsent'
  | 'insurerConsent'
  | 'signedAgreement';
const CONDITIONS: readonly ConditionKey[] = [
  'otherBrokerLicensed',
  'customerConsent',
  'insurerConsent',
  'signedAgreement',
];
const CONDITION_LABEL: Record<ConditionKey, TranslationKey> = {
  otherBrokerLicensed: 'm13CondLicensed',
  customerConsent: 'm13CondCustomerConsent',
  insurerConsent: 'm13CondInsurerConsent',
  signedAgreement: 'm13CondAgreement',
};

interface Draft {
  customerId: string;
  insurerId: string;
  subject: string;
  otherBrokerName: string;
  licenseNumber: string;
  licenseExpiresOn: string;
  licenseReason: string;
  customerConsentReason: string;
  insurerConsentReason: string;
  agreementReason: string;
  duties: string;
  ours: string;
  theirs: string;
}
const EMPTY: Draft = {
  customerId: '',
  insurerId: '',
  subject: '',
  otherBrokerName: '',
  licenseNumber: '',
  licenseExpiresOn: '',
  licenseReason: '',
  customerConsentReason: '',
  insurerConsentReason: '',
  agreementReason: '',
  duties: '',
  ours: '',
  theirs: '',
};

export default function CoBrokeragePage() {
  const { user } = useAuth();
  const { t, language } = useLanguage();

  const canRead =
    hasPermission(user, 'co-brokerage.read') ||
    hasPermission(user, 'co-brokerage.manage');
  const canManage = hasPermission(user, 'co-brokerage.manage');

  const [list, setList] = useState<CoBrokerageList | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [tab, setTab] = useState<'incomplete' | 'complete'>('incomplete');
  const [panelOpen, setPanelOpen] = useState(false);
  const [editing, setEditing] = useState<CoBrokerageAgreement | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [customerConsent, setCustomerConsent] = useState<File | null>(null);
  const [insurerConsent, setInsurerConsent] = useState<File | null>(null);
  const [agreement, setAgreement] = useState<File | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!canRead) return;
    try {
      setList(await listCoBrokerage());
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusalAnyOf(t, 'm13CoRefusalAct', [
              'co-brokerage.read',
              'co-brokerage.manage',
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
          title={permissionRefusalAnyOf(t, 'm13CoRefusalAct', [
            'co-brokerage.read',
            'co-brokerage.manage',
          ])}
        />
      </main>
    );
  }

  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });

  function open(row: CoBrokerageAgreement | null) {
    setPanelError(null);
    setMessage(null);
    setEditing(row);
    const c = row?.conditions;
    setDraft(
      row && c
        ? {
            ...EMPTY,
            customerId: row.customer.id,
            insurerId: row.insurer.id,
            subject: row.subject,
            otherBrokerName: row.otherBrokerName,
            licenseNumber: c.otherBrokerLicensed.licenseNumber ?? '',
            licenseExpiresOn: c.otherBrokerLicensed.licenseExpiresOn ?? '',
            licenseReason: c.otherBrokerLicensed.missingReason ?? '',
            customerConsentReason: c.customerConsent.missingReason ?? '',
            insurerConsentReason: c.insurerConsent.missingReason ?? '',
            agreementReason: c.signedAgreement.missingReason ?? '',
            duties: row.duties ?? '',
            ours: row.ourSharePercent ?? '',
            theirs: row.otherSharePercent ?? '',
          }
        : EMPTY,
    );
    setCustomerConsent(null);
    setInsurerConsent(null);
    setAgreement(null);
    setPanelOpen(true);
  }

  async function save() {
    setBusy(true);
    setPanelError(null);
    const conditions = {
      otherBrokerLicenseNumber: draft.licenseNumber.trim(),
      otherBrokerLicenseExpiresOn: draft.licenseExpiresOn,
      licenseMissingReason: draft.licenseReason.trim(),
      customerConsentMissingReason: draft.customerConsentReason.trim(),
      insurerConsentMissingReason: draft.insurerConsentReason.trim(),
      agreementMissingReason: draft.agreementReason.trim(),
      duties: draft.duties.trim(),
      ourSharePercent: draft.ours.trim(),
      otherSharePercent: draft.theirs.trim(),
    };
    const papers = { customerConsent, insurerConsent, agreement };
    try {
      if (editing) {
        await completeCoBrokerage(editing.id, conditions, papers);
      } else {
        await recordCoBrokerage(
          {
            ...conditions,
            customerId: draft.customerId,
            insurerId: draft.insurerId,
            subject: draft.subject.trim(),
            otherBrokerName: draft.otherBrokerName.trim(),
          },
          papers,
        );
      }
      await load();
      setPanelOpen(false);
      setMessage(t('m13Saved'));
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm13ActionError'));
    } finally {
      setBusy(false);
    }
  }

  const date = (iso: string | null) =>
    iso === null ? t('m13NotRecorded') : formatDate(iso, language);

  const conditionLine = (row: CoBrokerageAgreement, key: ConditionKey) => {
    const c = row.conditions[key];
    const paper: BrokerPaper | null =
      'paper' in c ? (c.paper as BrokerPaper | null) : null;
    return (
      <li
        key={key}
        style={cfTightStackStyle}
        data-condition={key}
        data-condition-met={c.met ? 'true' : 'false'}
      >
        <div style={cfRowStyle}>
          <Badge tone={c.met ? 'success' : 'warning'}>
            {t(c.met ? 'm13CondMet' : 'm13CondMissing')}
          </Badge>
          <span style={cfLineStyle}>{t(CONDITION_LABEL[key])}</span>
        </div>
        {key === 'otherBrokerLicensed' && c.met ? (
          <p style={cfQuietStyle}>
            {t('m13LicenceLine')}{' '}
            <Ltr>{row.conditions.otherBrokerLicensed.licenseNumber ?? ''}</Ltr>
            {' — '}
            {t('m13LicenceExpires', {
              التاريخ: date(
                row.conditions.otherBrokerLicensed.licenseExpiresOn,
              ),
            })}
            {row.conditions.otherBrokerLicensed.licenseExpired ? (
              <>
                {' '}
                <Badge tone="danger">{t('m13LicenceExpired')}</Badge>
              </>
            ) : null}
          </p>
        ) : null}
        {!c.met && c.missingReason ? (
          <p style={cfQuietStyle}>
            {t('m13CondReason')} <bdi>{c.missingReason}</bdi>
          </p>
        ) : null}
        {paper ? (
          <div>
            <PaperButton
              paper={paper}
              label={t('m13OpenPaper')}
              fetchPaper={downloadCoBrokeragePaper}
              testId={`co-paper-${row.id}-${key}`}
            />
          </div>
        ) : null}
      </li>
    );
  };

  const all = list?.agreements ?? [];
  const rows = all.filter((r) =>
    tab === 'complete' ? r.conditionsMet === 4 : r.conditionsMet < 4,
  );

  const body =
    loadError && list === null ? (
      <ErrorState title={loadError} />
    ) : list === null ? (
      <SkeletonList rows={4} label={t('commonLoading')} />
    ) : rows.length === 0 ? (
      <EmptyState
        title={t(tab === 'complete' ? 'm13CoEmptyComplete' : 'm13CoEmpty')}
        description={
          canManage && tab === 'incomplete' ? t('m13CoEmptyNext') : undefined
        }
        data-testid="co-brokerage-empty"
      />
    ) : (
      <ul style={cfListStyle} data-testid="co-brokerage-list">
        {rows.slice(0, shown).map((row) => (
          <li key={row.id} style={cfCardStyle} data-co-brokerage={row.id}>
            <div style={cfRowStyle}>
              <h3 style={cfHeadingStyle}>
                <bdi>{row.subject}</bdi>
              </h3>
              <Badge tone={row.conditionsMet === 4 ? 'success' : 'warning'}>
                {t('m13CondCount', { العدد: row.conditionsMet })}
              </Badge>
            </div>
            <p style={cfLineStyle}>
              <Link href={`/customers/${row.customer.id}`}>
                <bdi>{row.customer.name}</bdi>
              </Link>
              {' — '}
              {insurerName(row.insurer, language)}
            </p>
            <p style={cfQuietStyle}>
              {t('m13OtherBroker')} <bdi>{row.otherBrokerName}</bdi>
            </p>
            <ul style={cfListStyle}>
              {CONDITIONS.map((key) => conditionLine(row, key))}
            </ul>
            {row.duties ? (
              <p style={cfQuietStyle}>
                {t('m13Duties')}: <bdi>{row.duties}</bdi>
              </p>
            ) : null}
            <p style={cfQuietStyle} data-split={row.id}>
              {row.ourSharePercent !== null || row.otherSharePercent !== null
                ? t('m13SplitLine', {
                    لنا: row.ourSharePercent ?? '—',
                    لهم: row.otherSharePercent ?? '—',
                  })
                : t('m13SplitNone')}{' '}
              {t('m13SplitStoredOnly')}
            </p>
            {canManage ? (
              <div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => open(row)}
                  data-testid={`co-complete-${row.id}`}
                >
                  {t('m13CoComplete')}
                </Button>
              </div>
            ) : null}
          </li>
        ))}
        {rows.length > shown ? (
          <div>
            <Button
              variant="secondary"
              onClick={() => setShown(shown + PAGE)}
              data-testid="co-brokerage-more"
            >
              {t('m13ShowMore', { الباقي: rows.length - shown })}
            </Button>
          </div>
        ) : null}
      </ul>
    );

  const has = (key: ConditionKey) => editing?.conditions[key].met === true;

  /* A paper condition: the file, or the written reason it is missing. Neither box is `required`
     — the rule is «one of the two», which no single control can express — so the hint says it,
     and the api's own sentence answers a form sent with neither. */
  const paperCondition = (
    key: Exclude<ConditionKey, 'otherBrokerLicensed'>,
    fileName: string,
    reasonName: string,
    file: File | null,
    onChoose: (f: File | null) => void,
    reason: string,
    onReason: (v: string) => void,
  ) => (
    <fieldset style={cfCardStyle} data-condition-form={key}>
      <legend style={cfHeadingStyle}>{t(CONDITION_LABEL[key])}</legend>
      {has(key) ? (
        <p style={cfQuietStyle}>{t('m13CondAlreadyMet')}</p>
      ) : (
        <>
          <PaperField
            label={t('m13CondPaper')}
            hint={t('m10PaperFile')}
            name={fileName}
            file={file}
            onChoose={onChoose}
            testId={`co-file-${key}`}
          />
          <Field
            label={t('m13CondWhyMissing')}
            name={reasonName}
            hint={t('m13CondWhyMissingHint')}
          >
            {(props) => (
              <TextArea
                {...props}
                name={reasonName}
                dir="auto"
                rows={2}
                minLength={REASON_MIN}
                maxLength={500}
                value={reason}
                onChange={(e) => onReason(e.target.value)}
                data-testid={`co-reason-${key}`}
              />
            )}
          </Field>
        </>
      )}
    </fieldset>
  );

  const form = (
    <Form
      labels={{
        customerId: t('m13Customer'),
        insurerId: t('m13Company'),
        subject: t('m13CoSubject'),
        otherBrokerName: t('m13OtherBrokerName'),
        otherBrokerLicenseNumber: t('m13LicenceNumber'),
        otherBrokerLicenseExpiresOn: t('m13LicenceExpiresOn'),
        licenseMissingReason: t('m13CondWhyMissing'),
        customerConsentMissingReason: t('m13CondWhyMissing'),
        insurerConsentMissingReason: t('m13CondWhyMissing'),
        agreementMissingReason: t('m13CondWhyMissing'),
        duties: t('m13Duties'),
        ourSharePercent: t('m13OurShare'),
        otherSharePercent: t('m13TheirShare'),
      }}
      style={cfFormStyle}
      onValidSubmit={() => void save()}
    >
      <Note tone="info">{t('m13CoRule')}</Note>
      {editing ? (
        <p style={cfLineStyle}>
          <bdi>{editing.subject}</bdi>
        </p>
      ) : (
        <>
          <EntitySearch
            kind="customer"
            name="customerId"
            value={draft.customerId}
            onChange={(id) => set({ customerId: id })}
            label={t('m13Customer')}
            required
          />
          <InsurerField
            label={t('m13Company')}
            insurers={list?.choices?.insurers ?? []}
            value={draft.insurerId}
            onChange={(id) => set({ insurerId: id })}
            testId="co-insurer"
          />
          <Field label={t('m13CoSubject')} name="subject" required>
            {(props) => (
              <TextInput
                {...props}
                name="subject"
                dir="auto"
                required
                maxLength={300}
                value={draft.subject}
                onChange={(e) => set({ subject: e.target.value })}
                data-testid="co-subject"
              />
            )}
          </Field>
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
                value={draft.otherBrokerName}
                onChange={(e) => set({ otherBrokerName: e.target.value })}
                data-testid="co-other-broker"
              />
            )}
          </Field>
        </>
      )}

      <fieldset style={cfCardStyle} data-condition-form="otherBrokerLicensed">
        <legend style={cfHeadingStyle}>{t('m13CondLicensed')}</legend>
        <div style={cfGridStyle}>
          <Field label={t('m13LicenceNumber')} name="otherBrokerLicenseNumber">
            {(props) => (
              <TextInput
                {...props}
                name="otherBrokerLicenseNumber"
                dir="ltr"
                maxLength={80}
                value={draft.licenseNumber}
                onChange={(e) => set({ licenseNumber: e.target.value })}
                data-testid="co-licence-number"
              />
            )}
          </Field>
          <DateField
            label={t('m13LicenceExpiresOn')}
            name="otherBrokerLicenseExpiresOn"
            value={draft.licenseExpiresOn}
            onChange={(v) => set({ licenseExpiresOn: v })}
            testId="co-licence-expires"
          />
        </div>
        <Field
          label={t('m13CondWhyMissing')}
          name="licenseMissingReason"
          hint={t('m13CondWhyMissingHint')}
        >
          {(props) => (
            <TextArea
              {...props}
              name="licenseMissingReason"
              dir="auto"
              rows={2}
              minLength={REASON_MIN}
              maxLength={500}
              value={draft.licenseReason}
              onChange={(e) => set({ licenseReason: e.target.value })}
              data-testid="co-reason-otherBrokerLicensed"
            />
          )}
        </Field>
      </fieldset>

      {paperCondition(
        'customerConsent',
        'customerConsent',
        'customerConsentMissingReason',
        customerConsent,
        setCustomerConsent,
        draft.customerConsentReason,
        (v) => set({ customerConsentReason: v }),
      )}
      {paperCondition(
        'insurerConsent',
        'insurerConsent',
        'insurerConsentMissingReason',
        insurerConsent,
        setInsurerConsent,
        draft.insurerConsentReason,
        (v) => set({ insurerConsentReason: v }),
      )}
      {paperCondition(
        'signedAgreement',
        'agreement',
        'agreementMissingReason',
        agreement,
        setAgreement,
        draft.agreementReason,
        (v) => set({ agreementReason: v }),
      )}

      <Field label={t('m13Duties')} name="duties" hint={t('m13DutiesHint')}>
        {(props) => (
          <TextArea
            {...props}
            name="duties"
            dir="auto"
            rows={3}
            maxLength={2000}
            value={draft.duties}
            onChange={(e) => set({ duties: e.target.value })}
            data-testid="co-duties"
          />
        )}
      </Field>
      <div style={cfGridStyle}>
        <Field
          label={t('m13OurShare')}
          name="ourSharePercent"
          style={cfNarrowFieldStyle}
        >
          {(props) => (
            <TextInput
              {...props}
              name="ourSharePercent"
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              step="0.01"
              value={draft.ours}
              onChange={(e) => set({ ours: e.target.value })}
              data-testid="co-our-share"
            />
          )}
        </Field>
        <Field
          label={t('m13TheirShare')}
          name="otherSharePercent"
          style={cfNarrowFieldStyle}
        >
          {(props) => (
            <TextInput
              {...props}
              name="otherSharePercent"
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              step="0.01"
              value={draft.theirs}
              onChange={(e) => set({ theirs: e.target.value })}
              data-testid="co-their-share"
            />
          )}
        </Field>
      </div>
      <p style={cfQuietStyle}>{t('m13SplitStoredOnly')}</p>
      <div>
        <Button
          type="submit"
          variant="primary"
          loading={busy}
          data-testid="co-save"
        >
          {t(editing ? 'commonSave' : 'm13SaveCo')}
        </Button>
      </div>
    </Form>
  );

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m13CoHeading')}
        description={t('m13CoIntro')}
        createAction={
          canManage && list ? (
            <Button
              variant="primary"
              onClick={() => open(null)}
              data-testid="co-brokerage-new"
            >
              {t('m13NewCo')}
            </Button>
          ) : undefined
        }
        tabs={[
          {
            key: 'incomplete',
            label: t('m13CoTabIncomplete'),
            count: list ? all.filter((r) => r.conditionsMet < 4).length : null,
          },
          {
            key: 'complete',
            label: t('m13CoTabComplete'),
            count: list
              ? all.filter((r) => r.conditionsMet === 4).length
              : null,
          },
        ]}
        activeTab={tab}
        onSelectTab={(key) => {
          setMessage(null);
          setShown(PAGE);
          setTab(key as 'incomplete' | 'complete');
        }}
        tabStripLabel={t('m13CoHeading')}
        data-testid="co-brokerage"
      >
        {message ? (
          <Note tone="info" role="status" data-testid="co-brokerage-message">
            {message}
          </Note>
        ) : null}
        {body}
      </SettingsPage>

      <SidePanel
        open={panelOpen}
        heading={t(editing ? 'm13CoComplete' : 'm13NewCo')}
        closeLabel={t('commonClose')}
        onClose={() => setPanelOpen(false)}
        testId="co-brokerage-panel"
        error={panelError}
      >
        {panelOpen ? form : null}
      </SidePanel>
    </main>
  );
}
