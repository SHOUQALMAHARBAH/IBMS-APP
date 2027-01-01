'use client';

/**
 * MODULE 5, OWNER DECISION 211 — THE FOURTH TAB OF AN INSURER'S FILE: THE AGREEMENT.
 *
 * Her answer 1: «one agreement record per insurer, in one tab. A change adds a dated row and
 * never erases the old one.» So this pane has three things on it, in the order a reader needs
 * them (decision 195 ruling 2 — information before the form): the terms IN FORCE, the state of
 * the data-processing agreement, and the change history. The form is behind ONE named button,
 * in a side panel.
 *
 * ⛔ THE COMMISSION RATE IS NOT IN THE AGREEMENT'S RESPONSE, FOR ANYBODY (answer 7 — «the api
 * omits the rate; hiding it on screen is not enough»). The rates section below is drawn from
 * `GET /commission/agreements`, the route that has always served them, and this pane calls it
 * ONLY for a reader holding one of that route's own codes — so a reader without them sends no
 * request at all, and a reader who somehow did would be refused by the route's guard rather
 * than by this file. `canReadRates` decides a REQUEST, never a `display`.
 *
 * ⚠️ NOTHING HERE COMPUTES A DEADLINE. The remittance, credit and commission figures are stored
 * and read back; no invoice, receipt, remittance or commission code reads them yet (module 7),
 * and `insurer-agreement.readers.inventory.spec.ts` in the api holds that.
 *
 * ⚠️ THE DATA-PROCESSING AGREEMENT WARNS AND NEVER BLOCKS (Part 2). Its absence is a `Note` —
 * not an `ErrorState`, not a disabled button — and the save button's `disabled` never reads it.
 */

import { Ltr } from '../ui/Ltr';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Badge,
  Button,
  DateInput,
  ErrorState,
  Field,
  Form,
  Select,
  SkeletonList,
  TextInput,
} from '../ui';
import { KeyValue, Note } from '../ui/Panels';
import { SidePanel } from '../ui/SidePanel';
import { Table, Td, Th, Tr } from '../ui/Table';
import { quietLineStyle } from '../ui/design-system.styles';
import { isPermissionRefused } from '../../lib/auth/api-client';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatDate } from '../../lib/i18n/format';
import { lineDisplayName } from '../../lib/i18n/names';
import { actionErrorText } from '../../lib/i18n/action-error';
import { permissionRefusalAnyOf } from '../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  COLLECTION_BY_LABEL_KEY,
  REMITTANCE_BASIS_LABEL_KEY,
  SETTLEMENT_CYCLES,
  COMMISSION_EARNINGS,
  COMMISSION_EARNING_LABEL_KEY,
  SETTLEMENT_CYCLE_LABEL_KEY,
  SIGNED_COPY_MAX_BYTES,
  attachAgreementSignedCopy,
  downloadAgreementSignedCopy,
  getInsurerAgreement,
  liftInsurerAgreementSuspension,
  recordInsurerAgreement,
  suspendInsurerAgreement,
  type InsurerAgreementRecord,
  type InsurerAgreementVersion,
  type RecordInsurerAgreementInput,
} from '../../lib/insurer/insurer-agreement-api';
import {
  listCommissionAgreements,
  type CommissionAgreement,
} from '../../lib/commission/commission-api';
import { createVendor } from '../../lib/supporting-operations/vendor-api';
import { saveBlob } from '../../lib/download-blob';
import { visuallyHiddenFileInput } from '../customer/customer-import.styles';
import {
  agreementFormStyle,
  agreementHeadRowStyle,
  agreementHeadingStyle,
  agreementHistoryRowStyle,
  agreementStackStyle,
  agreementSuspensionRowStyle,
} from './insurer.styles';

/** Every term as the form holds it: text, so an empty box is «not set» and not a zero. */
interface Draft {
  agreementReference: string;
  startsOn: string;
  endsOn: string;
  signedFileRef: string;
  premiumCollectionBy: string;
  remittanceDays: string;
  remittanceBasis: string;
  maxClientCreditDays: string;
  quoteResponseDays: string;
  claimResponseDays: string;
  commissionPaymentDays: string;
  commissionSettlementCycle: string;
  commissionEarning: string;
  changeNote: string;
}

const EMPTY_DRAFT: Draft = {
  agreementReference: '',
  startsOn: '',
  endsOn: '',
  signedFileRef: '',
  premiumCollectionBy: '',
  remittanceDays: '',
  remittanceBasis: '',
  maxClientCreditDays: '',
  quoteResponseDays: '',
  claimResponseDays: '',
  commissionPaymentDays: '',
  commissionSettlementCycle: '',
  commissionEarning: '',
  changeNote: '',
};

/**
 * The form opens on the terms IN FORCE, because a submission is the whole next row: a box left
 * as it was carries forward and a box emptied is recorded as «not set». Starting from blank
 * would make changing one figure erase the other ten.
 */
function draftFrom(version: InsurerAgreementVersion | null): Draft {
  if (version === null) return EMPTY_DRAFT;
  const n = (v: number | null) => (v === null ? '' : String(v));
  return {
    agreementReference: version.agreementReference ?? '',
    startsOn: version.startsOn ?? '',
    endsOn: version.endsOn ?? '',
    signedFileRef: version.signedFileRef ?? '',
    premiumCollectionBy: version.premiumCollectionBy ?? '',
    remittanceDays: n(version.remittanceDays),
    remittanceBasis: version.remittanceBasis ?? '',
    maxClientCreditDays: n(version.maxClientCreditDays),
    quoteResponseDays: n(version.quoteResponseDays),
    claimResponseDays: n(version.claimResponseDays ?? null),
    commissionPaymentDays: n(version.commissionPaymentDays),
    commissionSettlementCycle: version.commissionSettlementCycle ?? '',
    commissionEarning: version.commissionEarning ?? '',
    changeNote: '',
  };
}

const DAY_FIELDS = [
  'remittanceDays',
  'maxClientCreditDays',
  'quoteResponseDays',
  'commissionPaymentDays',
  'claimResponseDays',
] as const;

function payloadFrom(draft: Draft): RecordInsurerAgreementInput {
  const body: Record<string, unknown> = {};
  for (const key of Object.keys(draft) as (keyof Draft)[]) {
    const value = draft[key].trim();
    if (value === '') continue;
    body[key] = (DAY_FIELDS as readonly string[]).includes(key)
      ? Number(value)
      : value;
  }
  return body as RecordInsurerAgreementInput;
}

function pct(v: string): string {
  const n = Number(v);
  return Number.isFinite(n) ? `${n.toFixed(2)}%` : v;
}

export function InsurerAgreementPane({
  insurerId,
  insurerName,
  canManage,
  canReadRates,
  canRegisterVendor,
  canOpenVendor,
}: {
  insurerId: string;
  /** The name a vendor row is created under when the office registers this company there. */
  insurerName: string;
  canManage: boolean;
  canReadRates: boolean;
  canRegisterVendor: boolean;
  canOpenVendor: boolean;
}) {
  const { t, language } = useLanguage();
  const [record, setRecord] = useState<InsurerAgreementRecord | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rates, setRates] = useState<CommissionAgreement[] | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [vendorBusy, setVendorBusy] = useState(false);
  /*
   * OWNER DECISION 217 — «موقوفة». `suspensionPanel` is which of the two acts the panel is open
   * for; both take a WRITTEN reason and both add a new dated row, like every other change.
   * ⛔ Nothing on this tab is disabled by a suspension: «It warns and never blocks».
   */
  const [suspensionPanel, setSuspensionPanel] = useState<
    'suspend' | 'lift' | null
  >(null);
  const [suspensionReason, setSuspensionReason] = useState('');
  const [suspensionBusy, setSuspensionBusy] = useState(false);
  const [suspensionError, setSuspensionError] = useState<string | null>(null);
  /* OWNER DECISION 215 item 6 — the signed copy ITSELF, beside the text line that stays. */
  const copyInputRef = useRef<HTMLInputElement | null>(null);
  const [copyBusy, setCopyBusy] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [vendorError, setVendorError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRecord(await getInsurerAgreement(insurerId));
      setLoadError(null);
    } catch (err) {
      setRecord(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusalAnyOf(t, 'insAgrRefusalAct', [
              'insurer-agreement.read',
              'insurer-agreement.manage',
            ])
          : t('insAgrLoadError'),
      );
    }
  }, [insurerId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  useEffect(() => {
    if (!canReadRates) return;
    void (async () => {
      try {
        setRates(await listCommissionAgreements({ insurerId }));
      } catch {
        /* The rates are an addition to this tab, not its subject: a failure here leaves the
           section out rather than replacing the agreement with an error about another route. */
        setRates(null);
      }
    })();
  }, [canReadRates, insurerId]);

  if (loadError !== null) return <ErrorState title={loadError} />;
  if (record === null)
    return <SkeletonList rows={5} label={t('commonLoading')} />;

  const inForce = record.inForce;
  const dpa = record.dataProcessingAgreement;
  const unset = t('insAgrUnset');
  const days = (v: number | null, key: TranslationKey = 'insAgrDays') =>
    v === null ? unset : t(key, { days: v });
  const text = (v: string | null) => (v === null ? unset : <bdi>{v}</bdi>);
  const date = (v: string | null) =>
    v === null ? unset : formatDate(v, language);

  /** The eleven terms of one version, in the order the form asks for them. */
  const termRows = (v: InsurerAgreementVersion) => [
    {
      term: t('insAgrReferenceLabel'),
      // A reference reads left to right in an Arabic line (owner decision 233/3).
      value:
        v.agreementReference === null ? (
          unset
        ) : (
          <Ltr>{v.agreementReference}</Ltr>
        ),
    },
    { term: t('insAgrStartsLabel'), value: date(v.startsOn) },
    { term: t('insAgrEndsLabel'), value: date(v.endsOn) },
    {
      term: t('insAgrStatusLabel'),
      value:
        v.status === null
          ? unset
          : t(
              v.status === 'IN_EFFECT'
                ? 'insAgrStatusInEffect'
                : 'insAgrStatusEnded',
            ),
    },
    { term: t('insAgrSignedFileLabel'), value: text(v.signedFileRef) },
    {
      term: t('insAgrSignedCopyLabel'),
      value: !v.signedCopy ? (
        t('insAgrSignedCopyNone')
      ) : (
        <>
          <bdi>{v.signedCopy.fileName}</bdi>{' '}
          <Button
            type="button"
            variant="secondary"
            data-agreement-copy-download={v.id}
            onClick={() => downloadSignedCopy(v)}
          >
            {t('insAgrSignedCopyDownload')}
          </Button>
        </>
      ),
    },
    {
      term: t('insAgrCollectionByLabel'),
      value:
        v.premiumCollectionBy === null
          ? unset
          : t(COLLECTION_BY_LABEL_KEY[v.premiumCollectionBy]),
    },
    { term: t('insAgrRemittanceDaysLabel'), value: days(v.remittanceDays) },
    {
      term: t('insAgrRemittanceBasisLabel'),
      value:
        v.remittanceBasis === null
          ? unset
          : t(REMITTANCE_BASIS_LABEL_KEY[v.remittanceBasis]),
    },
    { term: t('insAgrMaxCreditLabel'), value: days(v.maxClientCreditDays) },
    {
      term: t('insAgrQuoteResponseLabel'),
      value: days(v.quoteResponseDays, 'insAgrWorkingDays'),
    },
    {
      term: t('m10AgrClaimResponseLabel'),
      value: days(v.claimResponseDays ?? null, 'insAgrWorkingDays'),
    },
    {
      term: t('insAgrCommissionPaymentLabel'),
      value: days(v.commissionPaymentDays),
    },
    {
      term: t('insAgrSettlementCycleLabel'),
      value:
        v.commissionSettlementCycle === null
          ? unset
          : t(SETTLEMENT_CYCLE_LABEL_KEY[v.commissionSettlementCycle]),
    },
    {
      term: t('m9cEarnLabel'),
      value: v.commissionEarning
        ? t(COMMISSION_EARNING_LABEL_KEY[v.commissionEarning])
        : unset,
    },
  ];

  const set =
    <K extends keyof Draft>(key: K) =>
    (value: string) =>
      setDraft((prev) => ({ ...prev, [key]: value }));

  function submit() {
    setSaving(true);
    setSaveError(null);
    void (async () => {
      try {
        setRecord(await recordInsurerAgreement(insurerId, payloadFrom(draft)));
        setOpen(false);
      } catch (err) {
        setSaveError(actionErrorText(err, t, 'insAgrSaveError'));
      } finally {
        setSaving(false);
      }
    })();
  }

  function submitSuspension() {
    const act = suspensionPanel;
    if (act === null) return;
    setSuspensionBusy(true);
    setSuspensionError(null);
    void (async () => {
      try {
        setRecord(
          act === 'suspend'
            ? await suspendInsurerAgreement(insurerId, suspensionReason.trim())
            : await liftInsurerAgreementSuspension(
                insurerId,
                suspensionReason.trim(),
              ),
        );
        setSuspensionPanel(null);
      } catch (err) {
        /* INSIDE the panel: an error at page level is drawn behind the panel's scrim. */
        setSuspensionError(
          actionErrorText(
            err,
            t,
            act === 'suspend' ? 'insAgrSuspendError' : 'insAgrLiftError',
          ),
        );
      } finally {
        setSuspensionBusy(false);
      }
    })();
  }
  function uploadSignedCopy(file: File | null) {
    if (file === null) return;
    setCopyError(null);
    if (file.size > SIGNED_COPY_MAX_BYTES) {
      setCopyError(t('drSignedCopyFileTooLarge'));
      if (copyInputRef.current) copyInputRef.current.value = '';
      return;
    }
    setCopyBusy(true);
    void (async () => {
      try {
        setRecord(await attachAgreementSignedCopy(insurerId, file));
      } catch (err) {
        setCopyError(actionErrorText(err, t, 'insAgrSignedCopyUploadError'));
      } finally {
        setCopyBusy(false);
        if (copyInputRef.current) copyInputRef.current.value = '';
      }
    })();
  }
  function downloadSignedCopy(v: InsurerAgreementVersion) {
    const copy = v.signedCopy ?? null;
    if (copy === null) return;
    const name = copy.fileName;
    setCopyError(null);
    void (async () => {
      try {
        saveBlob(await downloadAgreementSignedCopy(insurerId, v.id), name);
      } catch (err) {
        setCopyError(actionErrorText(err, t, 'insAgrSignedCopyDownloadError'));
      }
    })();
  }
  function registerVendor() {
    setVendorBusy(true);
    setVendorError(null);
    void (async () => {
      try {
        await createVendor({
          name: insurerName,
          vendorType: 'insurer',
          insurerId,
        });
        await load();
      } catch (err) {
        setVendorError(actionErrorText(err, t, 'insAgrDpaRegisterError'));
      } finally {
        setVendorBusy(false);
      }
    })();
  }

  const textBox = (
    key: keyof Draft,
    labelKey: TranslationKey,
    hint?: string,
  ) => (
    <Field label={t(labelKey)} name={key} hint={hint}>
      {(props) => (
        <TextInput
          {...props}
          name={key}
          value={draft[key]}
          onChange={(e) => set(key)(e.target.value)}
        />
      )}
    </Field>
  );
  /* ⛔ DAYS ONLY (answer 3) — a whole number of at least one, and nothing else is offered. */
  const dayBox = (
    key: keyof Draft,
    labelKey: TranslationKey,
    hint?: string,
  ) => (
    <Field label={t(labelKey)} name={key} hint={hint}>
      {(props) => (
        <TextInput
          {...props}
          name={key}
          type="number"
          min={1}
          step={1}
          inputMode="numeric"
          value={draft[key]}
          onChange={(e) => set(key)(e.target.value)}
        />
      )}
    </Field>
  );
  const dateBox = (key: keyof Draft, labelKey: TranslationKey) => (
    <Field label={t(labelKey)} name={key}>
      {(props) => (
        <DateInput
          {...props}
          name={key}
          value={draft[key]}
          onChange={(e) => set(key)(e.target.value)}
        />
      )}
    </Field>
  );

  return (
    <div style={agreementStackStyle} data-insurer-agreement="">
      <section>
        <div style={agreementHeadRowStyle}>
          <p style={quietLineStyle}>{t('insAgrIntro')}</p>
          {canManage ? (
            <Button
              type="button"
              variant="primary"
              data-agreement-open=""
              onClick={() => {
                setDraft(draftFrom(inForce));
                setSaveError(null);
                setOpen(true);
              }}
            >
              {inForce === null
                ? t('insAgrRecordButton')
                : t('insAgrChangeButton')}
            </Button>
          ) : null}
        </div>
        {inForce === null ? (
          <p data-agreement-none="">{t('insAgrNone')}</p>
        ) : (
          <>
            <p style={quietLineStyle} data-agreement-since="">
              {t('insAgrRecordedSince', {
                from: formatDate(inForce.effectiveFrom, language),
              })}
            </p>
            {/*
              OWNER DECISION 217 — the mark, its reason, and the one button that fits the state.
              The mark is HERE, above the terms, because it is the first thing somebody opening
              this tab needs to know about the agreement.
            */}
            <div
              style={agreementSuspensionRowStyle}
              data-agreement-suspension=""
            >
              {inForce.suspended ? (
                <Badge tone="warning" data-agreement-suspended="">
                  {t('insAgrSuspended')}
                </Badge>
              ) : null}
              {canManage ? (
                <Button
                  type="button"
                  variant="secondary"
                  data-agreement-suspension-open={
                    inForce.suspended ? 'lift' : 'suspend'
                  }
                  onClick={() => {
                    setSuspensionReason('');
                    setSuspensionError(null);
                    setSuspensionPanel(inForce.suspended ? 'lift' : 'suspend');
                  }}
                >
                  {inForce.suspended
                    ? t('insAgrLiftButton')
                    : t('insAgrSuspendButton')}
                </Button>
              ) : null}
            </div>
            {inForce.suspended ? (
              <Note
                tone="warning"
                role="status"
                data-agreement-suspended-note=""
              >
                {t('insAgrSuspendedWarning')}
                {inForce.suspensionNote !== null ? (
                  <>
                    {' '}
                    {t('insAgrSuspensionReason')}:{' '}
                    <bdi>{inForce.suspensionNote}</bdi>
                  </>
                ) : null}
              </Note>
            ) : null}
            <KeyValue rows={termRows(inForce)} data-agreement-in-force="" />
            {canManage ? (
              <div data-agreement-copy="">
                <input
                  ref={copyInputRef}
                  type="file"
                  accept="application/pdf,image/png,image/jpeg"
                  onChange={(e) =>
                    uploadSignedCopy(e.target.files?.[0] ?? null)
                  }
                  data-agreement-copy-file=""
                  style={visuallyHiddenFileInput}
                  aria-label={t('insAgrSignedCopyFileAria')}
                  tabIndex={-1}
                />
                <Button
                  type="button"
                  variant="secondary"
                  disabled={copyBusy}
                  data-agreement-copy-upload=""
                  onClick={() => copyInputRef.current?.click()}
                >
                  {copyBusy
                    ? t('commonWorking')
                    : !inForce.signedCopy
                      ? t('insAgrSignedCopyUpload')
                      : t('insAgrSignedCopyReplace')}
                </Button>
                <p style={quietLineStyle}>{t('insAgrSignedCopyHint')}</p>
              </div>
            ) : null}
            {copyError !== null ? (
              <ErrorState title={copyError} data-agreement-copy-error="" />
            ) : null}
          </>
        )}
      </section>

      <section data-agreement-dpa={dpa.state}>
        <h2 style={agreementHeadingStyle}>{t('insAgrDpaHeading')}</h2>
        {dpa.state === 'IN_FORCE' && dpa.signedAt !== null ? (
          <p>
            {dpa.expiresAt === null
              ? t('insAgrDpaInForce', {
                  signed: formatDate(dpa.signedAt, language),
                })
              : t('insAgrDpaInForceUntil', {
                  signed: formatDate(dpa.signedAt, language),
                  expires: formatDate(dpa.expiresAt, language),
                })}
          </p>
        ) : (
          <Note tone="warning" role="status" data-agreement-dpa-warning="">
            {dpa.state === 'NO_VENDOR'
              ? t('insAgrDpaNoVendor')
              : t('insAgrDpaNotInForce')}
          </Note>
        )}
        {dpa.vendorId !== null && canOpenVendor ? (
          <p>
            <Link
              href={`/vendors/${dpa.vendorId}`}
              data-agreement-vendor-link=""
            >
              {t('insAgrDpaOpenVendor')}
            </Link>
          </p>
        ) : null}
        {dpa.state === 'NO_VENDOR' && canRegisterVendor ? (
          <p>
            <Button
              type="button"
              disabled={vendorBusy}
              data-agreement-register-vendor=""
              onClick={registerVendor}
            >
              {vendorBusy ? t('commonWorking') : t('insAgrDpaRegisterVendor')}
            </Button>
          </p>
        ) : null}
        {vendorError !== null ? <ErrorState title={vendorError} /> : null}
      </section>

      {canReadRates && rates !== null ? (
        <section data-agreement-rates="">
          <h2 style={agreementHeadingStyle}>{t('crateHeading')}</h2>
          <p style={quietLineStyle}>{t('insAgrRatesNote')}</p>
          {rates.length === 0 ? (
            <p>{t('crateNone')}</p>
          ) : (
            <Table>
              <thead>
                <Tr>
                  <Th>{t('crateLineLabel')}</Th>
                  <Th numeric>{t('crateColRate')}</Th>
                  <Th numeric>{t('crateColVat')}</Th>
                  <Th>{t('crateEffectiveFromLabel')}</Th>
                  <Th>{t('crateColEffectiveTo')}</Th>
                </Tr>
              </thead>
              <tbody>
                {rates.map((r) => (
                  <Tr key={r.id}>
                    <Td>
                      <bdi>{lineDisplayName(r, language)}</bdi>
                    </Td>
                    <Td numeric>{pct(r.ratePercent)}</Td>
                    <Td numeric>{pct(r.vatRatePercent)}</Td>
                    <Td>{formatDate(r.effectiveFrom, language)}</Td>
                    <Td>
                      {r.effectiveTo
                        ? formatDate(r.effectiveTo, language)
                        : t('commonEmptyField')}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </section>
      ) : null}

      <section data-agreement-history="">
        <h2 style={agreementHeadingStyle}>{t('insAgrHistoryHeading')}</h2>
        {record.history.length === 0 ? (
          <p style={quietLineStyle}>{t('insAgrHistoryNone')}</p>
        ) : (
          record.history.map((v) => (
            <div
              key={v.id}
              style={agreementHistoryRowStyle}
              data-agreement-version=""
            >
              <strong>
                {t('insAgrHistoryRange', {
                  from: formatDate(v.effectiveFrom, language),
                  to:
                    v.effectiveTo === null
                      ? unset
                      : formatDate(v.effectiveTo, language),
                })}
              </strong>
              {v.changeNote !== null ? (
                <p style={quietLineStyle}>
                  {t('insAgrChangeNoteLabel')}: <bdi>{v.changeNote}</bdi>
                </p>
              ) : null}
              {/* The row that DID the act says so, with its reason — the dated record of it. */}
              {v.suspensionAct !== null ? (
                <p data-agreement-version-act={v.suspensionAct}>
                  {t(
                    v.suspensionAct === 'SUSPENDED'
                      ? 'insAgrHistorySuspended'
                      : 'insAgrHistoryLifted',
                  )}{' '}
                  <bdi>{v.suspensionNote}</bdi>
                </p>
              ) : null}
              <KeyValue rows={termRows(v)} />
            </div>
          ))
        )}
      </section>

      {suspensionPanel !== null ? (
        <SidePanel
          open
          heading={
            suspensionPanel === 'suspend'
              ? t('insAgrSuspendButton')
              : t('insAgrLiftButton')
          }
          closeLabel={t('commonClose')}
          testId="insurer-agreement-suspension-panel"
          onClose={() => setSuspensionPanel(null)}
        >
          <Form
            labels={{
              reason:
                suspensionPanel === 'suspend'
                  ? t('insAgrSuspendReasonLabel')
                  : t('insAgrLiftReasonLabel'),
            }}
            onValidSubmit={(event) => {
              event.preventDefault();
              submitSuspension();
            }}
            style={agreementFormStyle}
          >
            <p style={quietLineStyle}>
              {suspensionPanel === 'suspend'
                ? t('insAgrSuspendPanelNote')
                : t('insAgrLiftPanelNote')}
            </p>
            <Field
              label={
                suspensionPanel === 'suspend'
                  ? t('insAgrSuspendReasonLabel')
                  : t('insAgrLiftReasonLabel')
              }
              name="reason"
              required
            >
              {(props) => (
                <TextInput
                  {...props}
                  name="reason"
                  required
                  minLength={3}
                  maxLength={1000}
                  value={suspensionReason}
                  onChange={(e) => setSuspensionReason(e.target.value)}
                />
              )}
            </Field>
            {suspensionError !== null ? (
              <ErrorState
                title={suspensionError}
                data-agreement-suspension-error=""
              />
            ) : null}
            <Button
              type="submit"
              variant="primary"
              disabled={suspensionBusy}
              data-agreement-suspension-submit=""
            >
              {suspensionBusy
                ? t('commonWorking')
                : suspensionPanel === 'suspend'
                  ? t('insAgrSuspendButton')
                  : t('insAgrLiftButton')}
            </Button>
          </Form>
        </SidePanel>
      ) : null}
      {open ? (
        <SidePanel
          open
          heading={t('insAgrPanelHeading')}
          closeLabel={t('commonClose')}
          testId="insurer-agreement-panel"
          onClose={() => setOpen(false)}
        >
          <Form
            labels={{
              agreementReference: t('insAgrReferenceLabel'),
              startsOn: t('insAgrStartsLabel'),
              endsOn: t('insAgrEndsLabel'),
              signedFileRef: t('insAgrSignedFileLabel'),
              premiumCollectionBy: t('insAgrCollectionByLabel'),
              remittanceDays: t('insAgrRemittanceDaysLabel'),
              remittanceBasis: t('insAgrRemittanceBasisLabel'),
              maxClientCreditDays: t('insAgrMaxCreditLabel'),
              quoteResponseDays: t('insAgrQuoteResponseLabel'),
              claimResponseDays: t('m10AgrClaimResponseLabel'),
              commissionPaymentDays: t('insAgrCommissionPaymentLabel'),
              commissionSettlementCycle: t('insAgrSettlementCycleLabel'),
              commissionEarning: t('m9cEarnLabel'),
              changeNote: t('insAgrChangeNoteLabel'),
            }}
            style={agreementFormStyle}
            data-agreement-form=""
            onValidSubmit={submit}
          >
            <p style={quietLineStyle}>{t('insAgrPanelNote')}</p>
            {textBox('agreementReference', 'insAgrReferenceLabel')}
            {dateBox('startsOn', 'insAgrStartsLabel')}
            {dateBox('endsOn', 'insAgrEndsLabel')}
            {textBox(
              'signedFileRef',
              'insAgrSignedFileLabel',
              t('insAgrSignedFileHint'),
            )}
            <Field
              label={t('insAgrCollectionByLabel')}
              name="premiumCollectionBy"
            >
              {(props) => (
                <Select
                  {...props}
                  name="premiumCollectionBy"
                  value={draft.premiumCollectionBy}
                  onChange={(e) => set('premiumCollectionBy')(e.target.value)}
                >
                  <option value="">{unset}</option>
                  <option value="BROKER">{t('insAgrCollectionBroker')}</option>
                  <option value="INSURER">
                    {t('insAgrCollectionInsurer')}
                  </option>
                </Select>
              )}
            </Field>
            {dayBox('remittanceDays', 'insAgrRemittanceDaysLabel')}
            <Field
              label={t('insAgrRemittanceBasisLabel')}
              name="remittanceBasis"
            >
              {(props) => (
                <Select
                  {...props}
                  name="remittanceBasis"
                  value={draft.remittanceBasis}
                  onChange={(e) => set('remittanceBasis')(e.target.value)}
                >
                  <option value="">{unset}</option>
                  <option value="FROM_COLLECTION_DATE">
                    {t('insAgrBasisCollection')}
                  </option>
                  <option value="FROM_MONTH_END">
                    {t('insAgrBasisMonthEnd')}
                  </option>
                </Select>
              )}
            </Field>
            {dayBox('maxClientCreditDays', 'insAgrMaxCreditLabel')}
            {dayBox(
              'quoteResponseDays',
              'insAgrQuoteResponseLabel',
              t('insAgrQuoteResponseHint'),
            )}
            {dayBox(
              'claimResponseDays',
              'm10AgrClaimResponseLabel',
              t('m10AgrClaimResponseHint'),
            )}
            {dayBox('commissionPaymentDays', 'insAgrCommissionPaymentLabel')}
            <Field
              label={t('insAgrSettlementCycleLabel')}
              name="commissionSettlementCycle"
            >
              {(props) => (
                <Select
                  {...props}
                  name="commissionSettlementCycle"
                  value={draft.commissionSettlementCycle}
                  onChange={(e) =>
                    set('commissionSettlementCycle')(e.target.value)
                  }
                >
                  <option value="">{unset}</option>
                  {SETTLEMENT_CYCLES.map((cycle) => (
                    <option key={cycle} value={cycle}>
                      {t(SETTLEMENT_CYCLE_LABEL_KEY[cycle])}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field
              label={t('m9cEarnLabel')}
              name="commissionEarning"
              hint={t('m9cEarnHint')}
            >
              {(props) => (
                <Select
                  {...props}
                  name="commissionEarning"
                  value={draft.commissionEarning}
                  onChange={(e) => set('commissionEarning')(e.target.value)}
                >
                  <option value="">{unset}</option>
                  {COMMISSION_EARNINGS.map((way) => (
                    <option key={way} value={way}>
                      {t(COMMISSION_EARNING_LABEL_KEY[way])}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {textBox(
              'changeNote',
              'insAgrChangeNoteLabel',
              t('insAgrChangeNoteHint'),
            )}
            {saveError !== null ? (
              <p role="alert" data-agreement-save-error="">
                {saveError}
              </p>
            ) : null}
            <div>
              <Button
                type="submit"
                variant="primary"
                disabled={saving}
                data-agreement-save=""
              >
                {saving ? t('insNewSavingButton') : t('commonSave')}
              </Button>
            </div>
          </Form>
        </SidePanel>
      ) : null}
    </div>
  );
}
