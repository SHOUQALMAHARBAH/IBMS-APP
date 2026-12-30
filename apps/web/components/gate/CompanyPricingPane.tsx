'use client';

import { Ltr } from '../ui/Ltr';
import { useState } from 'react';
import { formatDate, formatDateTime, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  companyApproveDraft,
  companyCreateDraft,
  companyExtend,
  companyReturnDraft,
  companySubmitDraft,
  companyUpdateDraft,
  type CompanyDraft,
  type CompanyGateDetail,
  type DraftQuotationInput,
  type GateQuotation,
  type GateQuotationKind,
} from '../../lib/gate/gate-api';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Form,
  KeyValue,
  Note,
  SidePanel,
  Table,
  Td,
  TextArea,
  Th,
  Tr,
} from '../ui';
import { DateField } from '../ui/DateField';
import { todayForDateInput } from '../ui/Field';
import {
  CompanyPriceForm,
  EMPTY_PRICE,
  type PriceFormSeed,
} from './CompanyPriceForm';
import {
  cgCardStyle,
  cgHeadingStyle,
  cgPanelFormStyle,
  cgQuietStyle,
  cgRowStyle,
  cgStackStyle,
} from './company-gate.styles';
import { CoverFacts } from './CoverFacts';
import { coverFigures, fils, limitsByName } from './company-words';
import { GATE_REASON_MIN_LENGTH, useGateAct } from './use-gate-act';

const KIND_KEY: Record<GateQuotationKind, TranslationKey> = {
  ORIGINAL: 'm19CoKindOriginal',
  REVISION: 'm19CoKindRevision',
  EXTENSION: 'm19CoKindExtension',
  AMENDMENT: 'm19CoKindAmendment',
};
const STATUS_KEY: Record<
  Exclude<CompanyDraft['status'], 'APPROVED'>,
  TranslationKey
> = {
  DRAFT: 'm19CoPrStatusDraft',
  AWAITING_APPROVAL: 'm19CoPrStatusAwaiting',
  RETURNED: 'm19CoPrStatusReturned',
};

/** The api's `CAN_PREPARE_ORIGINAL`, mirrored: states in which a FIRST price may be prepared. */
const CAN_PREPARE_ORIGINAL: readonly string[] = [
  'NEW',
  'UNDER_REVIEW',
  'UNDERWRITING',
  'QUOTATION_PREPARED',
];

type Panel = 'price' | 'extend' | 'return' | null;

function seedFrom(source: CompanyDraft | GateQuotation): PriceFormSeed {
  return {
    quotationNumber: source.quotationNumber ?? '',
    premium: source.premium ?? '',
    fees: source.fees ?? '',
    taxes: source.taxes ?? '',
    sumsInsured: (source.sumsInsured ?? []).map((sum) => ({
      code: sum.code,
      amount: String(sum.amount ?? ''),
    })),
    namedPerils: [...(source.namedPerils ?? [])],
    extensions: [...(source.extensions ?? [])],
    limits: coverFigures(source.limits),
    deductible: source.deductible ?? '',
    exclusions: source.exclusions ?? '',
    conditions: source.conditions ?? '',
    validUntil: (source.validUntil ?? '').split('T')[0],
    amendmentReason: source.amendmentReason ?? '',
    periodStart: (source.periodStart ?? '').split('T')[0],
    periodEnd: (source.periodEnd ?? '').split('T')[0],
  };
}

/**
 * 🔴 MODULE 19 ITEMS 13, 14 AND 15 — THE PRICE, ITS APPROVAL, AND WHAT HAPPENS AFTER IT IS SENT.
 *
 * «The office sees nothing until the price is approved.» A price being prepared lives in a table
 * whose policy admits the company alone; approving it is what writes the version both sides read.
 * So this pane has two halves that never mix: the ONE open price (prepare · edit · submit ·
 * approve · return) and the versions already sent, which only ever grow — «after sending, a
 * change is a new version and the old one stays».
 *
 * ⚠️ WHICH ACT THE BUTTON NAMES IS DECIDED BY THE REQUEST'S STATE, the api's own rule mirrored:
 *   no version yet, request still open ........ «إعداد سعر العرض»
 *   sent, or its validity passed .............. «إعادة تسعير العرض» and «تمديد صلاحية العرض»
 *   the customer selected it, until issued .... «تعديل العرض بعد الاختيار», with a written reason,
 *                                               and «تمديد صلاحية العرض»
 *
 * ⛔ AND THE APPROVE BUTTON DOES NOT EXIST FOR THE PREPARER WHEN THE COMPANY SEPARATES THE TWO
 * (owner decision 221 answer 4). The api refuses it regardless — `GATE_APPROVER_IS_THE_PREPARER`
 * — and that refusal is still shown in Arabic if it ever comes, because a mode can change between
 * the page's read and the click.
 */
export function CompanyPricingPane({
  detail,
  canPrepare,
  canApprove,
  onChanged,
}: {
  detail: CompanyGateDetail;
  canPrepare: boolean;
  canApprove: boolean;
  onChanged: (next: CompanyGateDetail) => void;
}) {
  const { t, language } = useLanguage();
  const act = useGateAct(onChanged);
  const [panel, setPanel] = useState<Panel>(null);
  const [until, setUntil] = useState('');
  const [reason, setReason] = useState('');
  // Remounts the price form on each opening, so a half-typed price is never carried into another.
  const [formKey, setFormKey] = useState(0);

  const drafts = detail?.drafts ?? [];
  const quotations = detail?.quotations ?? [];
  const draft = drafts.find((d) => d.status !== 'APPROVED') ?? null;
  const latest =
    quotations.length === 0
      ? null
      : [...quotations].sort((a, b) => b.versionNumber - a.versionNumber)[0];
  const segregated =
    (detail?.pricingApprovalMode ?? 'SEGREGATED') === 'SEGREGATED';
  const state = detail.state;

  const afterSend = state === 'QUOTATION_SENT' || state === 'EXPIRED';
  /** The customer chose it: a change is an amendment, until the policy is issued. */
  const chosen = state === 'SELECTED' || state === 'ISSUANCE_PENDING';
  const createKey: TranslationKey | null =
    draft !== null || !canPrepare
      ? null
      : latest === null
        ? CAN_PREPARE_ORIGINAL.includes(state)
          ? 'm19CoPrPrepare'
          : null
        : chosen
          ? 'm19CoPrAmend'
          : afterSend
            ? 'm19CoPrReprice'
            : null;
  const mayExtend =
    draft === null && canPrepare && latest !== null && (afterSend || chosen);
  const draftEditable =
    draft !== null &&
    canPrepare &&
    (draft.status === 'DRAFT' || draft.status === 'RETURNED');
  const draftDecidable =
    draft !== null &&
    canApprove &&
    draft.status === 'AWAITING_APPROVAL' &&
    !(segregated && draft.preparedByMe);

  function open(next: Exclude<Panel, null>) {
    act.clearError();
    setReason('');
    setUntil(
      next === 'extend' && draft !== null ? draft.validUntil.split('T')[0] : '',
    );
    setFormKey((k) => k + 1);
    setPanel(next);
  }

  async function savePrice(input: DraftQuotationInput) {
    const ok = await act.run('m19CoPrSaveError', () =>
      draft !== null
        ? companyUpdateDraft(draft.id, input)
        : companyCreateDraft(detail.id, input),
    );
    if (ok) setPanel(null);
  }
  async function saveExtension() {
    const ok = await act.run('m19CoPrSaveError', () =>
      draft !== null
        ? // A returned extension is corrected the way it was made: the date alone moves.
          companyUpdateDraft(draft.id, {
            ...seedToInput(seedFrom(draft)),
            validUntil: until,
          })
        : companyExtend(detail.id, until),
    );
    if (ok) setPanel(null);
  }
  async function sendBack() {
    if (draft === null) return;
    const ok = await act.run('m19CoPrActError', () =>
      companyReturnDraft(draft.id, reason.trim()),
    );
    if (ok) setPanel(null);
  }

  const money = (value: string | null | undefined): string =>
    formatMoney(value ?? null, language);
  const priceSeed: PriceFormSeed =
    draft !== null
      ? seedFrom(draft)
      : latest !== null
        ? seedFrom(latest)
        : EMPTY_PRICE;
  const priceHeading: TranslationKey =
    draft !== null ? 'm19CoPrEdit' : (createKey ?? 'm19CoPrPrepare');
  const needsAmendmentReason =
    draft !== null ? draft.kind === 'AMENDMENT' : chosen;

  return (
    <section style={cgStackStyle} data-testid="company-gate-pricing">
      {createKey !== null || mayExtend ? (
        <div style={cgRowStyle}>
          {createKey !== null ? (
            <Button
              variant="primary"
              onClick={() => open('price')}
              data-testid="company-gate-price-new"
            >
              {t(createKey)}
            </Button>
          ) : null}
          {mayExtend ? (
            <Button
              variant="secondary"
              onClick={() => open('extend')}
              data-testid="company-gate-price-extend"
            >
              {t('m19CoPrExtend')}
            </Button>
          ) : null}
        </div>
      ) : null}

      {panel === null && act.error ? (
        <Note tone="warning" role="alert">
          {act.error}
        </Note>
      ) : null}

      {draft === null ? (
        <p style={cgQuietStyle} data-testid="company-gate-no-draft">
          {t('m19CoPrNoDraft')}
        </p>
      ) : (
        <article
          style={cgCardStyle}
          data-testid="company-gate-draft"
          data-draft-status={draft.status}
          data-draft-kind={draft.kind}
        >
          <div style={cgRowStyle}>
            <h2 style={cgHeadingStyle}>{t('m19CoPrDraftHeading')}</h2>
            <Badge tone={draft.status === 'RETURNED' ? 'warning' : 'info'}>
              {t(
                STATUS_KEY[
                  draft.status as Exclude<CompanyDraft['status'], 'APPROVED'>
                ],
              )}
            </Badge>
            <Badge>{t(KIND_KEY[draft.kind])}</Badge>
          </div>
          <KeyValue
            rows={[
              {
                term: t('m19CoPrNumber'),
                value: <Ltr>{draft.quotationNumber}</Ltr>,
              },
              { term: t('m19CoPrPremium'), value: money(draft.premium) },
              { term: t('m19CoPrFees'), value: money(draft.fees) },
              { term: t('m19CoPrTaxes'), value: money(draft.taxes) },
              {
                term: t('m19CoPrTotal'),
                value: (
                  <strong>
                    {money(
                      (
                        (fils(draft.premium) +
                          fils(draft.fees) +
                          fils(draft.taxes)) /
                        1000
                      ).toFixed(3),
                    )}
                  </strong>
                ),
              },
              {
                term: t('m19CoPrValidUntil'),
                value: formatDate(draft.validUntil, language),
              },
              {
                term: t('m19CoPrPreparedBy'),
                value: (
                  <bdi>{draft.preparedByName ?? t('commonEmptyField')}</bdi>
                ),
              },
            ]}
          />
          {/* Whoever approves reads what the price covers, not the money alone. */}
          <CoverFacts cover={draft} lists={detail.coverage} />
          {draft.status === 'RETURNED' &&
          (draft.returnReason ?? null) !== null ? (
            <Note tone="warning" data-draft-returned="">
              {t('m19CoPrReturnedBecause', { السبب: draft.returnReason ?? '' })}
            </Note>
          ) : null}
          {draft.kind === 'AMENDMENT' &&
          (draft.amendmentReason ?? null) !== null ? (
            <p style={cgQuietStyle}>
              <bdi>
                {t('m19CoHiReason', { السبب: draft.amendmentReason ?? '' })}
              </bdi>
            </p>
          ) : null}
          <p style={cgQuietStyle}>{t('m19CoPrOfficeSeesNothing')}</p>
          {draft.status === 'AWAITING_APPROVAL' &&
          segregated &&
          draft.preparedByMe ? (
            <p style={cgQuietStyle} data-draft-segregated="">
              {t('m19CoPrSegregatedNote')}
            </p>
          ) : null}
          {draftEditable || draftDecidable ? (
            <div style={cgRowStyle}>
              {draftEditable ? (
                <>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      open(draft.kind === 'EXTENSION' ? 'extend' : 'price')
                    }
                    data-testid="company-gate-draft-edit"
                  >
                    {t(
                      draft.kind === 'EXTENSION'
                        ? 'm19CoPrExtend'
                        : 'm19CoPrEdit',
                    )}
                  </Button>
                  <Button
                    variant="primary"
                    disabled={act.busy}
                    onClick={() =>
                      void act.run('m19CoPrActError', () =>
                        companySubmitDraft(draft.id),
                      )
                    }
                    data-testid="company-gate-draft-submit"
                  >
                    {t('m19CoPrSubmit')}
                  </Button>
                </>
              ) : null}
              {draftDecidable ? (
                <>
                  <Button
                    variant="primary"
                    disabled={act.busy}
                    onClick={() =>
                      void act.run('m19CoPrActError', () =>
                        companyApproveDraft(draft.id),
                      )
                    }
                    data-testid="company-gate-draft-approve"
                  >
                    {t('m19CoPrApprove')}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => open('return')}
                    data-testid="company-gate-draft-return"
                  >
                    {t('m19CoPrReturn')}
                  </Button>
                </>
              ) : null}
            </div>
          ) : null}
        </article>
      )}

      <h2 style={cgHeadingStyle}>{t('m19CoPrVersions')}</h2>
      {quotations.length === 0 ? (
        <EmptyState title={t('m19CoPrNoVersions')} />
      ) : (
        <Table data-testid="company-gate-versions">
          <thead>
            <tr>
              <Th>{t('m19CoPrColVersion')}</Th>
              <Th>{t('m19CoPrColKind')}</Th>
              <Th>{t('m19CoPrNumber')}</Th>
              <Th numeric>{t('m19CoPrTotal')}</Th>
              <Th>{t('m19CoPrColValid')}</Th>
              <Th>{t('m19CoPrColApproved')}</Th>
            </tr>
          </thead>
          <tbody>
            {[...quotations]
              .sort((a, b) => b.versionNumber - a.versionNumber)
              .map((version) => (
                <Tr
                  key={version.id}
                  data-gate-version={String(version.versionNumber)}
                >
                  <Td>{String(version.versionNumber)}</Td>
                  <Td>
                    {t(KIND_KEY[version.kind] ?? 'm19CoKindOriginal')}
                    {version.kind === 'AMENDMENT' ? (
                      <p
                        style={cgQuietStyle}
                        data-amendment-agreed={
                          version.customerAgreedAt ? 'true' : 'false'
                        }
                      >
                        {version.customerAgreedAt
                          ? t('m19CiAgreedAt', {
                              الوقت: formatDateTime(
                                version.customerAgreedAt,
                                language,
                              ),
                            })
                          : t('m19CiNotAgreed')}
                      </p>
                    ) : null}
                  </Td>
                  <Td>
                    <Ltr>{version.quotationNumber}</Ltr>
                  </Td>
                  <Td numeric>{money(version.total)}</Td>
                  <Td>{formatDate(version.validUntil, language)}</Td>
                  <Td>
                    <bdi>
                      {t('m19CoPrApprovedLine', {
                        الاسم: version.approvedByName ?? t('commonEmptyField'),
                        الوقت: formatDateTime(version.approvedAt, language),
                      })}
                    </bdi>
                  </Td>
                </Tr>
              ))}
          </tbody>
        </Table>
      )}

      <SidePanel
        open={panel === 'price'}
        heading={t(priceHeading)}
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        testId="company-gate-price-panel"
      >
        {panel === 'price' ? (
          <CompanyPriceForm
            key={formKey}
            seed={priceSeed}
            coverage={detail?.coverage}
            needsAmendmentReason={needsAmendmentReason}
            busy={act.busy}
            error={act.error}
            onSubmit={(input) => void savePrice(input)}
          />
        ) : null}
      </SidePanel>

      <SidePanel
        open={panel === 'extend'}
        heading={t('m19CoPrExtend')}
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        testId="company-gate-extend-panel"
      >
        <Form
          labels={{ validUntil: t('m19CoPrValidUntil') }}
          onValidSubmit={() => void saveExtension()}
          style={cgPanelFormStyle}
          data-testid="company-gate-extend-form"
        >
          <p style={cgQuietStyle}>{t('m19CoPrExtendIntro')}</p>
          <DateField
            label={t('m19CoPrValidUntil')}
            name="validUntil"
            value={until}
            onChange={setUntil}
            min={todayForDateInput()}
            required
            testId="company-gate-extend-until"
          />
          {act.error ? (
            <Note tone="warning" role="alert">
              {act.error}
            </Note>
          ) : null}
          <div>
            <Button type="submit" variant="primary" disabled={act.busy}>
              {t('m19CoPrExtendConfirm')}
            </Button>
          </div>
        </Form>
      </SidePanel>

      <SidePanel
        open={panel === 'return'}
        heading={t('m19CoPrReturn')}
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        testId="company-gate-return-panel"
      >
        <Form
          labels={{ returnReason: t('m19CoPrReturnReason') }}
          onValidSubmit={() => void sendBack()}
          style={cgPanelFormStyle}
          data-testid="company-gate-return-form"
        >
          <Field
            label={t('m19CoPrReturnReason')}
            name="returnReason"
            hint={t('m19CoPrReturnHint')}
            required
          >
            {(fp) => (
              <TextArea
                {...fp}
                name="returnReason"
                rows={3}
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
              {t('m19CoPrReturnConfirm')}
            </Button>
          </div>
        </Form>
      </SidePanel>
    </section>
  );
}

function seedToInput(seed: PriceFormSeed): DraftQuotationInput {
  return {
    quotationNumber: seed.quotationNumber,
    premium: seed.premium,
    fees: seed.fees || undefined,
    taxes: seed.taxes || undefined,
    sumsInsured: seed.sumsInsured,
    namedPerils: seed.namedPerils,
    extensions: seed.extensions,
    limits: limitsByName(seed.limits),
    deductible: seed.deductible || undefined,
    exclusions: seed.exclusions || undefined,
    conditions: seed.conditions || undefined,
    validUntil: seed.validUntil,
    periodStart: seed.periodStart || undefined,
    periodEnd: seed.periodEnd || undefined,
  };
}
