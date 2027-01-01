'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate, formatNumber } from '../../../lib/i18n/format';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { ApiError, isPermissionRefused } from '../../../lib/auth/api-client';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import {
  CO_BROKERAGE_CHANGED,
  completeCoBrokerage,
  downloadCoBrokeragePaper,
  listCoBrokerage,
  listLoosePapers,
  recordCoBrokerage,
  type BrokerPaper,
  type CoBrokerageAgreement,
  type CoBrokerageList,
  type CoBrokeragePaperKind,
  type CoBrokeragePapers,
  type CoBrokerageTab,
  type LoosePaper,
  type LoosePapers,
  type PaperChoice,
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
import { Pagination } from '../../../components/ui/Pagination';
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
import { SharedPolicies } from '../../../components/broker-relations/SharedPolicies';
import { ChoiceField } from '../../../components/employee/staff-form';
import { LoosePapersPanel } from '../../../components/broker-relations/LoosePapersPanel';
import { CustomerLine } from '../../../components/record-life/customer-line';
import { brPanelStackStyle } from '../../../components/broker-relations/broker-relations.styles';
import {
  CustomerNameSearch,
  InsurerField,
  PaperButton,
  PaperField,
  insurerName,
  withoutPlusSign,
} from '../../../components/broker-relations/shared';

/*
 * MODULE 13 item 8 — the co-brokerage agreement (CBJ Instructions 9/2026 art. 16/ط): one record
 * per case, four conditions, each with its evidence or a written reason it is missing.
 *
 * PART 2 — the split shares the commission RECEIVED on the policies the agreement names
 * (`SharedPolicies`); once one of them is issued the split changes only by a new signed agreement.
 *
 * ⛔ AND THERE IS NO BOX FOR A SECOND BROKER'S NUMBER (item 9): one broker registration number
 * is fixed on a policy schedule, and the api refuses a second by name.
 */

/** One page of the list. The server searches, counts both tabs and pages (leftover 4). */
const PAGE_SIZE = 25;
/** Every one of the four conditions has its evidence: the record is edited, not completed. */
const ALL_CONDITIONS = 4;
const REASON_MIN = 10;

const isStored = (
  choice: PaperChoice,
): choice is Exclude<PaperChoice, File | null> =>
  choice !== null && !(choice instanceof File);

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
  partnerId: string;
  signedOn: string;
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
  partnerId: '',
  signedOn: '',
};

const NO_PAPERS: CoBrokeragePapers = {
  customerConsent: null,
  insurerConsent: null,
  agreement: null,
};

export default function CoBrokeragePage() {
  return (
    <Suspense fallback={null}>
      <CoBrokerage />
    </Suspense>
  );
}

function CoBrokerage() {
  const { user } = useAuth();
  const { t, language } = useLanguage();

  const canRead =
    hasPermission(user, 'co-brokerage.read') ||
    hasPermission(user, 'co-brokerage.manage');
  const canManage = hasPermission(user, 'co-brokerage.manage');

  const [list, setList] = useState<CoBrokerageList | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // «paper» names one waiting paper: the bell opens the tab on it.
  const address = useSearchParams();
  const askedPaper = address.get('paper');
  const [tab, setTab] = useState<CoBrokerageTab | 'papers'>(
    address.get('tab') === 'papers' ? 'papers' : 'incomplete',
  );
  const agreementsTab: CoBrokerageTab = tab === 'complete' ? tab : 'incomplete';
  const [loose, setLoose] = useState<LoosePapers | null>(null);
  const [looseError, setLooseError] = useState<string | null>(null);
  // A new agreement opened from a waiting paper is for that paper's customer.
  const [fromPaper, setFromPaper] = useState<LoosePaper | null>(null);
  const [page, setPage] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [listBusy, setListBusy] = useState(false);
  // The save was refused because somebody else saved this agreement after it was opened.
  const [changedSinceOpened, setChangedSinceOpened] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [editing, setEditing] = useState<CoBrokerageAgreement | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [papers, setPapers] = useState<CoBrokeragePapers>(NO_PAPERS);
  const choosePaper = (kind: CoBrokeragePaperKind, choice: PaperChoice) =>
    setPapers((now) => ({ ...now, [kind]: choice }));
  const [panelError, setPanelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!canRead) return;
    setListBusy(true);
    try {
      setList(
        await listCoBrokerage({
          tab: agreementsTab,
          search: searchTerm || undefined,
          page,
          pageSize: PAGE_SIZE,
        }),
      );
      setLoadError(null);
    } catch (err) {
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusalAnyOf(t, 'm13CoRefusalAct', [
              'co-brokerage.read',
              'co-brokerage.manage',
            ])
          : actionErrorText(err, t, 'm13LoadError'),
      );
    } finally {
      setListBusy(false);
    }
  }, [canRead, agreementsTab, searchTerm, page, t]);

  const loadLoose = useCallback(async () => {
    if (!canRead) return;
    try {
      setLoose(await listLoosePapers());
      setLooseError(null);
    } catch (err) {
      setLooseError(actionErrorText(err, t, 'm11PapersLoadError'));
    }
  }, [canRead, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);
  useEffect(() => {
    void (async () => {
      await loadLoose();
    })();
  }, [loadLoose]);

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
    setChangedSinceOpened(false);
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
            partnerId: row.partner.id,
            signedOn: row.signedOn ?? '',
          }
        : EMPTY,
    );
    setPapers(NO_PAPERS);
    setFromPaper(null);
    setPanelOpen(true);
  }

  function openWith(paper: LoosePaper, kind: CoBrokeragePaperKind) {
    open(null);
    setDraft({ ...EMPTY, customerId: paper.customerId });
    setPapers({ ...NO_PAPERS, [kind]: paper });
    setFromPaper(paper);
  }

  /*
   * The agreement as it is NOW, after a save was refused because somebody else saved first.
   * Asked for by its customer — the route that already exists — because the record may have
   * changed tab since this page was read. What the reader typed is replaced by the record: the
   * refusal has already said nothing of theirs was saved.
   */
  async function openAgain(stale: CoBrokerageAgreement) {
    setBusy(true);
    try {
      const fresh = await listCoBrokerage({
        customerId: stale.customer.id,
        pageSize: 200,
      });
      const row = fresh.items.find((r) => r.id === stale.id);
      await load();
      if (row) open(row);
      else setPanelOpen(false);
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm13LoadError'));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    setPanelError(null);
    setChangedSinceOpened(false);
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
      signedOn: draft.signedOn,
    };
    try {
      if (editing) {
        await completeCoBrokerage(editing, conditions, papers, choosePaper);
      } else {
        await recordCoBrokerage(
          {
            ...conditions,
            customerId: draft.customerId,
            insurerId: draft.insurerId,
            subject: draft.subject.trim(),
            otherBrokerName: draft.otherBrokerName.trim(),
            partnerId: draft.partnerId,
          },
          papers,
          choosePaper,
        );
      }
      // Each says its own failure in its own place; neither waits on the other's answer.
      await load();
      await loadLoose();
      setPanelOpen(false);
      setMessage(t('m13Saved'));
    } catch (err) {
      setChangedSinceOpened(
        err instanceof ApiError && err.code === CO_BROKERAGE_CHANGED,
      );
      setPanelError(actionErrorText(err, t, 'm13ActionError'));
      // What was uploaded before the refusal is waiting now, and its tab says so.
      await loadLoose();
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

  // The page on screen belongs to the tab on screen only once its answer has arrived.
  const shownList = list !== null && list.tab === tab ? list : null;
  const rows = shownList?.items ?? [];
  const actLabel = (row: CoBrokerageAgreement): TranslationKey =>
    row.conditionsMet === ALL_CONDITIONS ? 'm13CoEdit' : 'm13CoComplete';

  const body =
    loadError ? (
      <ErrorState title={loadError} />
    ) : shownList === null ? (
      <SkeletonList rows={4} label={t('commonLoading')} />
    ) : rows.length === 0 && searchTerm ? (
      <EmptyState
        title={t('commonNoMatches')}
        data-testid="co-brokerage-no-match"
      />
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
        {rows.map((row) => (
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
                : t('m13SplitNone')}
              {row.signedOn
                ? ` ${t('m13sSignedLine', {
                    التاريخ: formatDate(row.signedOn, language),
                  })}`
                : null}
            </p>
            <SharedPolicies
              agreement={row}
              canManage={canManage}
              onChanged={load}
            />
            {canManage ? (
              <div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => open(row)}
                  data-testid={`co-complete-${row.id}`}
                >
                  {t(actLabel(row))}
                </Button>
              </div>
            ) : null}
          </li>
        ))}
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
    kind: CoBrokeragePaperKind,
    reason: string,
    onReason: (v: string) => void,
  ) => (
    <fieldset style={cfCardStyle} data-condition-form={key}>
      <legend style={cfHeadingStyle}>{t(CONDITION_LABEL[key])}</legend>
      {has(key) ? (
        <p style={cfQuietStyle}>{t('m13CondAlreadyMet')}</p>
      ) : (
        <>
          {isStored(papers[kind]) ? (
            <div style={cfRowStyle} data-testid={`co-stored-${key}`}>
              <span style={cfLineStyle}>
                {t('m11PaperStored')} <bdi>{papers[kind].fileName}</bdi>
              </span>
              <Button size="sm" onClick={() => choosePaper(kind, null)}>
                {t('m11PaperChooseOther')}
              </Button>
            </div>
          ) : (
            <PaperField
              label={t('m13CondPaper')}
              hint={
                loose === null
                  ? t('m10PaperFile')
                  : `${t('m10PaperFile')} ${t('m11PaperWaits', {
                      الأيام: formatNumber(loose.days, language),
                    })}`
              }
              name={fileName}
              file={papers[kind]}
              onChoose={(file) => choosePaper(kind, file)}
              testId={`co-file-${key}`}
            />
          )}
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

  const knownPartners = list?.choices?.partners ?? [];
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
        signedOn: t('m13sSignedOn'),
        partnerId: t('m13sPartnerPick'),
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
          {fromPaper ? (
            <p style={cfLineStyle}>
              <CustomerLine
                number={fromPaper.customerNumber}
                name={fromPaper.customerName}
              />
            </p>
          ) : (
            <EntitySearch
              kind="customer"
              name="customerId"
              value={draft.customerId}
              onChange={(id) => set({ customerId: id })}
              label={t('m13Customer')}
              required
            />
          )}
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
          {knownPartners.length > 0 ? (
            <ChoiceField
              label={t('m13sPartnerPick')}
              hint={t('m13sPartnerPickHint')}
              name="partnerId"
              value={draft.partnerId}
              onChange={(id) => {
                const known = knownPartners.find((p) => p.id === id);
                set({
                  partnerId: id,
                  otherBrokerName: known?.name ?? '',
                  licenseNumber: known?.licenseNumber ?? '',
                });
              }}
              options={knownPartners.map((p) => ({
                value: p.id,
                label: p.name,
              }))}
              emptyLabel={t('m13sPartnerNew')}
              testId="co-partner"
            />
          ) : null}
          {draft.partnerId === '' ? (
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
          ) : null}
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
        'customerConsent',
        draft.customerConsentReason,
        (v) => set({ customerConsentReason: v }),
      )}
      {paperCondition(
        'insurerConsent',
        'insurerConsent',
        'insurerConsentMissingReason',
        'insurerConsent',
        draft.insurerConsentReason,
        (v) => set({ insurerConsentReason: v }),
      )}
      {paperCondition(
        'signedAgreement',
        'agreement',
        'agreementMissingReason',
        'agreement',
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
      <Note tone="info">
        {t(editing?.splitIsFixed ? 'm13sSplitFixed' : 'm13sSplitRule')}
      </Note>
      <DateField
        label={t('m13sSignedOn')}
        hint={t('m13sSignedOnHint')}
        name="signedOn"
        value={draft.signedOn}
        onChange={(v) => set({ signedOn: v })}
        disabled={editing?.splitIsFixed}
        notFuture
        testId="co-signed-on"
      />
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
              disabled={editing?.splitIsFixed}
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
              disabled={editing?.splitIsFixed}
              onChange={(e) => set({ theirs: e.target.value })}
              data-testid="co-their-share"
            />
          )}
        </Field>
      </div>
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
      {editing && changedSinceOpened ? (
        <div>
          <Button
            variant="secondary"
            loading={busy}
            onClick={() => void openAgain(editing)}
            data-testid="co-open-again"
          >
            {t('m13CoOpenAgain')}
          </Button>
        </div>
      ) : null}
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
            count: list?.counts.incomplete ?? null,
          },
          {
            key: 'complete',
            label: t('m13CoTabComplete'),
            count: list?.counts.complete ?? null,
          },
          {
            key: 'papers',
            label: t('m11PapersTab'),
            count: loose?.items.length ?? null,
          },
        ]}
        activeTab={tab}
        onSelectTab={(key) => {
          setMessage(null);
          setPage(0);
          setTab(key as CoBrokerageTab | 'papers');
        }}
        tabStripLabel={t('m13CoHeading')}
        data-testid="co-brokerage"
      >
        <div style={brPanelStackStyle} data-testid="co-brokerage-body">
          {message ? (
            <Note tone="info" role="status" data-testid="co-brokerage-message">
              {message}
            </Note>
          ) : null}
          {loadError || tab === 'papers' ? null : (
            <CustomerNameSearch
              onSearch={(term) => {
                setPage(0);
                setSearchTerm(term);
              }}
              testId="co-brokerage-search"
            />
          )}
          {shownList !== null && !loadError ? (
            <Pagination
              page={shownList.page}
              pageSize={shownList.pageSize}
              total={shownList.total}
              onPageChange={setPage}
              busy={listBusy}
              placement="above"
            />
          ) : null}
          {tab === 'papers' ? (
            <LoosePapersPanel
              papers={loose}
              failed={looseError}
              asked={askedPaper}
              onNewAgreement={openWith}
              onAttached={async () => {
                setMessage(t('m11PaperAttached'));
                await load();
                await loadLoose();
              }}
            />
          ) : (
            body
          )}
        </div>
      </SettingsPage>

      <SidePanel
        open={panelOpen}
        heading={
          editing ? t(actLabel(editing)) : withoutPlusSign(t('m13NewCo'))
        }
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
