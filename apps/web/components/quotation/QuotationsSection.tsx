'use client';

import { MandateReasonField } from '../mandate/MandateReasonField';
import {
  coverageDraftFrom,
  coverageInput,
  EMPTY_COVERAGE,
  QuotationCoverageFields,
  QuotationCoverageSummary,
  type CoverageDraft,
} from '../module6/QuotationCoverageFields';
import {
  getCoverageTerms,
  type CoverageTermLists,
} from '../../lib/rfq/module-6-api';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  captureQuotation,
  listQuotationsForRfq,
  reviseQuotation,
  type QuotationChain,
  type QuotationTermsInput,
  type QuotationVersion,
} from '../../lib/quotation/quotation-api';
/*
 * ⛔ `ApiError` IS NO LONGER IMPORTED, AND THAT IS THE POINT — OWNER DECISION 172.
 *
 * Every catch in this file used to hold `err instanceof ApiError ? err.message : t('…')`, which is
 * the idiom that puts the server's English on an Arabic screen. `fieldErrors` and `refusalSentence`
 * discriminate the error themselves, by CODE — so a screen that cannot name the type cannot render
 * its message by accident.
 */
import { useLanguage } from '../../lib/i18n/language-context';
import {
  fieldErrors,
  fieldSummaryLine,
  refusalSentence,
} from '../../lib/i18n/field-error';
import { useFocusFirstFieldError } from '../../lib/i18n/use-field-errors';
import { FieldError, Hint } from '../ui/Field';
import { ActForm } from '../ui/ActForm';
import { PickList } from '../ui/PickList';
import { Note, Table } from '../ui';
import {
  listCurrencies,
  type BankRow,
} from '../../lib/provider/office-registration-api';
import { formatDateTime, formatMoney } from '../../lib/i18n/format';
import type { RfqInsurerSubmission } from '../../lib/rfq/rfq-api';
import { buttonStyle, errorStyle } from '../auth/auth-form.styles';
import {
  rfqBadgeStyle,
  rfqCellStyle,
  rfqTableBoxStyle,
  paneIntroStyle,
} from '../rfq/rfq.styles';
import {
  quoteChainCardStyle,
  quoteFieldStyle,
  quoteFormGridStyle,
  quoteHistoryPreStyle,
  quoteTermGridStyle,
  quoteTermLabelStyle,
  quoteTermValueStyle,
} from './quotation.styles';
import { DeactivatedInsurerBadge } from '../insurer/DeactivatedInsurerBadge';
import { insurerDisplayName } from '../../lib/i18n/names';
import { Select } from '../ui/Select';

interface Props {
  rfqId: string;
  /**
   * TWO PROPS, NOT ONE, BECAUSE TWO DIFFERENT ENDPOINTS GUARD THESE TWO CONTROLS.
   * Split 2026-11-06 (module 0-c batch 6b), row 12.
   *
   * This was a single `isPlacement`, bound on `/rfqs/[id]` to **`rfq.insurer.update`** — a code
   * NEITHER control's route enforces. This component calls exactly two writing routes:
   * `captureQuotation` → `POST /quotations` → **`quotation.capture`**, and `reviseQuotation` →
   * `POST /quotations/:id/revise` → **`quotation.negotiate`**.
   *
   * It is the defect `RecommendationSection`'s own `isManager` comment records, in the component
   * next door and left behind by that fix: **one boolean cannot carry two permissions**, and here
   * it was carrying a third that belongs to neither. `register entry`-wise this is one of the
   * "17 latent sites of that shape" batch 1 deliberately did not sweep, named at the time as "the
   * negotiate control on `/rfqs/[id]`, gated there by `rfq.insurer.update`".
   *
   * LATENT UNDER THE SEED: measured 2026-11-06, `rfq.insurer.update`, `quotation.capture` and
   * `quotation.negotiate` are all granted to `[PLACEMENT]` alone, so no seeded role can tell them
   * apart. An office that defines a role holding `quotation.capture` without `rfq.insurer.update`
   * gets a capture form it cannot see.
   *
   * `isPlacement` STAYS on `/rfqs/[id]` for that page's OWN controls — the per-insurer status
   * controls really do enforce `rfq.insurer.update`. It was correct there and wrong only where it
   * was passed down.
   */
  canCaptureQuotation: boolean;
  canNegotiateQuotation: boolean;
  submissions: RfqInsurerSubmission[];
}

/** The quote terms form model — every field a string so the inputs are
 * controlled; empty strings are dropped before the request. */
interface FormState {
  premium: string;
  currency: string;
  deductible: string;
  biPeriodMonths: string;
  liabilityLimit: string;
  commissionRatePercent: string;
  exclusions: string;
  conditions: string;
  /** Only used on a revise — the broker's rationale for this round. */
  negotiationNotes: string;
}

const EMPTY_FORM: FormState = {
  premium: '',
  currency: 'JOD',
  deductible: '',
  biPeriodMonths: '',
  liabilityLimit: '',
  commissionRatePercent: '',
  exclusions: '',
  conditions: '',
  negotiationNotes: '',
};

function formFor(version: QuotationVersion): FormState {
  return {
    premium: version.premium,
    currency: version.currency,
    deductible: version.deductible ?? '',
    biPeriodMonths:
      version.biPeriodMonths === null ? '' : String(version.biPeriodMonths),
    liabilityLimit: version.liabilityLimit ?? '',
    commissionRatePercent: version.commissionRatePercent ?? '',
    exclusions: version.exclusions ?? '',
    conditions: version.conditions ?? '',
    // A fresh round's rationale — never carried forward from the prior version.
    negotiationNotes: '',
  };
}

function toTermsInput(form: FormState): QuotationTermsInput {
  const trimmed = (v: string) => (v.trim().length > 0 ? v.trim() : undefined);
  const bi = trimmed(form.biPeriodMonths);
  return {
    premium: form.premium.trim(),
    currency: trimmed(form.currency),
    deductible: trimmed(form.deductible),
    liabilityLimit: trimmed(form.liabilityLimit),
    commissionRatePercent: trimmed(form.commissionRatePercent),
    exclusions: trimmed(form.exclusions),
    conditions: trimmed(form.conditions),
    biPeriodMonths: bi === undefined ? undefined : Number(bi),
  };
}

/** '+' for a strictly-positive money-delta string, '' otherwise (a negative
 * one already carries its own '-', zero needs no sign). String inspection —
 * no float round-trip. */
function deltaSign(delta: string): string {
  const trimmed = delta.trim();
  if (trimmed.startsWith('-')) return '';
  return /[1-9]/.test(trimmed) ? '+' : '';
}

export function QuotationsSection({
  rfqId,
  canCaptureQuotation,
  canNegotiateQuotation,
  submissions,
}: Props) {
  const { language, t } = useLanguage();
  const [chains, setChains] = useState<QuotationChain[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  /**
   * MESSAGE 74 ROW 7e — the currencies a premium may be quoted in. `null` is «not asked yet».
   *
   * ⚠️ A FAILED READ FALLS BACK TO THE TYPED BOX RATHER THAN SURFACING. This list is one field in
   * a capture form whose subject is a quotation; a page-level error over «the currency register
   * did not answer» would hide the form a reader came to fill, and the box they had before still
   * works. The api remains the thing that refuses a currency it does not accept.
   */
  const [currencies, setCurrencies] = useState<BankRow[] | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setCurrencies(await listCurrencies());
      } catch {
        setCurrencies([]);
      }
    })();
  }, []);

  // null = the capture form (a new insurer); a quotation id = revise that chain.
  const [mode, setMode] = useState<'capture' | { reviseId: string }>('capture');
  const [captureInsurerId, setCaptureInsurerId] = useState<string>('');
  // Module 4 item 5 — asked only when no mandate covers this request's line.
  const [mandateReason, setMandateReason] = useState('');
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  /*
   * OWNER DECISION 172, her answer «أ» to question 1: the error goes UNDER THE FIELD that is wrong.
   *
   * Separate state from `formError` because the two are different facts and show in different
   * places: `formError` is "this action was refused" and belongs where the button is, and this is
   * "that box is wrong" and belongs under the box. Keyed by the DTO property name the server sends.
   */
  const [fieldErrorsByName, setFieldErrorsByName] = useState<
    Record<string, string>
  >({});
  /* OWNER DECISION 176 RULING 2 — focus moves to the first wrong field after a refusal. */
  useFocusFirstFieldError(fieldErrorsByName, (left) => {
    setFieldErrorsByName(left);
    setFormError(fieldSummaryLine(left, t));
  });
  const [busy, setBusy] = useState(false);
  /*
   * 🔴 MODULE 6 ITEM 8 (owner decision 175) — the coverage picks, kept BESIDE the term form
   * rather than inside `FormState`: they are lists and a date, not the strings that form holds.
   */
  const [coverage, setCoverage] = useState<CoverageDraft>(EMPTY_COVERAGE);
  const [coverageTerms, setCoverageTerms] = useState<CoverageTermLists | null>(
    null,
  );
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const lists = await getCoverageTerms(rfqId);
        /*
         * Read field by field: a body that is not this route's (a fixture that answers every
         * unknown path with one payload) is «no lists», not `undefined.map` taking the request
         * page down — the class PR 119 met on `updatedAt`.
         */
        if (!cancelled)
          setCoverageTerms({
            family: lists?.family ?? null,
            sumInsuredKinds: lists?.sumInsuredKinds ?? [],
            namedPerils: lists?.namedPerils ?? [],
            extensions: lists?.extensions ?? [],
          });
      } catch {
        // No lists → the form shows «no coverage lists for this line» and saves without picks.
        if (!cancelled) setCoverageTerms(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [rfqId]);

  /*
   * «{الخانة}» IS THIS SCREEN'S OWN WORD FOR THE FIELD — her ruling in as many words.
   *
   * ⛔ Not a central glossary and ⛔ not the DTO property name humanised. Every entry here is the
   * key this form already prints over that input, so a reader is told about the box they are
   * looking at in the word they are looking at. A property with no entry falls to a sentence that
   * names no field, which `field-error.ts` handles — so this map is allowed to be incomplete and
   * can never produce an English column name.
   */
  const fieldLabels = useMemo(
    () => ({
      premium: t('quotePremiumLabel'),
      currency: t('quoteCurrencyLabel'),
      deductible: t('quoteDeductibleLabel'),
      liabilityLimit: t('quoteLiabilityLimitLabel'),
      biPeriodMonths: t('quoteBiPeriodLabel'),
      commissionRatePercent: t('quoteCommissionRateLabel'),
      exclusions: t('quoteExclusionsLabel'),
      conditions: t('quoteConditionsLabel'),
      negotiationNotes: t('quoteNegotiationNotesLabel'),
      mandateReason: t('m4ReasonLabel'),
    }),
    [t],
  );

  const load = useCallback(async () => {
    try {
      setChains(await listQuotationsForRfq(rfqId));
      setLoadError(null);
    } catch (err) {
      /*
       * OWNER DECISION 172 — ⛔ NO SCREEN IS LEFT HALF-MAPPED, which message 61 §2 states outright:
       * a screen with some of her sentences and some of the server's English is worse than one with
       * none, because a reader cannot tell which to trust. This is a LOAD failure rather than a
       * field one, so it takes `refusalSentence` (#28 to #34) and keeps the screen's own fallback
       * for anything that is not an `ApiError` at all.
       */
      setLoadError(refusalSentence(err, t) ?? t('quoteLoadError'));
    }
  }, [rfqId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  function set<K extends keyof FormState>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function startCapture() {
    setMode('capture');
    setForm(EMPTY_FORM);
    setCoverage(EMPTY_COVERAGE);
    setCaptureInsurerId('');
    setFormError(null);
    setFieldErrorsByName({});
  }

  function startRevise(chain: QuotationChain) {
    setMode({ reviseId: chain.current.id });
    setForm(formFor(chain.current));
    setCoverage(coverageDraftFrom(chain.current));
    setFormError(null);
    setFieldErrorsByName({});
  }

  async function submit() {
    if (form.premium.trim().length === 0) {
      setFormError(t('quotePremiumRequiredError'));
      return;
    }
    setBusy(true);
    setFormError(null);
    setFieldErrorsByName({});
    try {
      if (mode === 'capture') {
        if (!captureInsurerId) {
          setFormError(t('quotePickInsurerError'));
          setBusy(false);
          return;
        }
        await captureQuotation({
          rfqId,
          insurerId: captureInsurerId,
          mandateReason: mandateReason.trim() || undefined,
          ...toTermsInput(form),
          ...coverageInput(coverage),
        });
      } else {
        const notes = form.negotiationNotes.trim();
        await reviseQuotation(mode.reviseId, {
          ...toTermsInput(form),
          ...coverageInput(coverage),
          negotiationNotes: notes.length > 0 ? notes : undefined,
        });
      }
      startCapture();
      await load();
    } catch (err) {
      /*
       * OWNER DECISION 172 — her sentences, under the fields, and never the server's English.
       *
       * This read `err instanceof ApiError ? err.message : t('quoteSaveError')`, so a mistyped
       * premium put `premium must be a decimal string with at most 3 decimal places (fils
       * precision), e.g. "125000.500"` on an Arabic screen. That is the owner's own worked example
       * of what this decision removes.
       *
       * The two halves are answered separately: `fieldErrors` returns her sentence per wrong box,
       * and `refusalSentence` answers the ones that are not about a box at all (#28 to #34). ⛔ And
       * `err.message` is not reachable from either — the map keys on a rule CODE, so no reworded
       * English can change which sentence a reader sees.
       */
      const perField = fieldErrors(err, t, fieldLabels);
      setFieldErrorsByName(perField);
      setFormError(
        Object.keys(perField).length > 0
          ? /*
             * OWNER DECISION 176 RULING 2 — «بعض الخانات تحتاج تصحيحاً.», above the form, and ONLY
             * when two or more fields are wrong. With one wrong field the sentence under it already
             * names it, and a summary saying «some fields» over a single marked box is vaguer than
             * the sentence beneath it.
             *
             * ⚠️ THIS WAS A REPORTED EMPTY CELL, AND REFUSING TO COMPOSE IT WAS RIGHT. Message 61
             * declined «في خانات تحتاج تصحيح» — the phrase from her QUESTION rather than from the
             * ratified table — and her sentence differs from it three times over: it opens with
             * «بعض», it carries the tanween on «تصحيحاً», and it ends with a full stop.
             */
            fieldSummaryLine(perField, t)
          : (refusalSentence(err, t) ?? t('quoteSaveError')),
      );
    } finally {
      setBusy(false);
    }
  }

  const chainInsurerIds = new Set((chains ?? []).map((c) => c.insurerId));
  // A quote can only come from a shortlisted insurer that has not declined
  // and does not already have a chain (revise that one instead).
  const capturable = submissions.filter(
    (s) => s.status !== 'DECLINED' && !chainInsurerIds.has(s.insurerId),
  );

  return (
    <section>
      {/*
        ⛔ THE `<h2>` IS GONE: `/rfqs/[id]` is this component's ONLY caller (measured), and
        that screen now carries this section's name on its tab strip — a panel heading
        repeating its own tab label is decision 153 ruling 1's two copies in one viewport.

        ⚠️ THE INTRO STAYS AND LOSES ITS FADE. It says what this section IS rather than
        naming it, and `opacity: 0.7` on an explanatory line is the defect
        `check:opacity-muting` ratchets — the same repair three performance dashboards took.
      */}
      <p style={paneIntroStyle}>{t('quoteSectionIntro')}</p>

      {loadError ? (
        <p role="alert" style={errorStyle}>
          {loadError}
        </p>
      ) : null}

      {chains === null ? (
        <p>{t('commonLoading')}</p>
      ) : chains.length === 0 ? (
        <p style={{ color: 'var(--ink-secondary)' }}>{t('quoteNoneYet')}</p>
      ) : (
        chains.map((chain) => {
          const c = chain.current;
          const isOpen = expanded.has(chain.insurerId);
          return (
            <div key={chain.insurerId} style={quoteChainCardStyle}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '1rem',
                  flexWrap: 'wrap',
                }}
              >
                <strong>{insurerDisplayName(chain.insurer, language)}</strong>
                <DeactivatedInsurerBadge isActive={chain.insurer.isActive} />
                <span style={rfqBadgeStyle}>
                  {t(
                    chain.versions.length === 1
                      ? 'quoteVersionCountOne'
                      : 'quoteVersionCountOther',
                    { version: c.versionNumber, count: chain.versions.length },
                  )}
                </span>
              </div>

              <div style={quoteTermGridStyle}>
                <div>
                  <span style={quoteTermLabelStyle}>
                    {t('quoteTermPremium')}
                  </span>
                  <span style={quoteTermValueStyle}>
                    {formatMoney(c.premium, language, c.currency)}
                  </span>
                </div>
                <div>
                  <span style={quoteTermLabelStyle}>
                    {t('quoteTermDeductible')}
                  </span>
                  <span style={quoteTermValueStyle}>
                    {formatMoney(c.deductible, language, c.currency)}
                  </span>
                </div>
                <div>
                  <span style={quoteTermLabelStyle}>
                    {t('quoteTermLiabilityLimit')}
                  </span>
                  <span style={quoteTermValueStyle}>
                    {formatMoney(c.liabilityLimit, language, c.currency)}
                  </span>
                </div>
                <div>
                  <span style={quoteTermLabelStyle}>
                    {t('quoteTermBiPeriod')}
                  </span>
                  <span style={quoteTermValueStyle}>
                    {c.biPeriodMonths === null
                      ? '—'
                      : t(
                          c.biPeriodMonths === 1
                            ? 'quoteBiPeriodMonthsOne'
                            : 'quoteBiPeriodMonthsOther',
                          {
                            months: c.biPeriodMonths,
                          },
                        )}
                  </span>
                </div>
                <div>
                  <span style={quoteTermLabelStyle}>
                    {t('quoteTermCommissionRate')}
                  </span>
                  <span style={quoteTermValueStyle}>
                    {c.commissionRatePercent === null
                      ? '—'
                      : `${c.commissionRatePercent}%`}
                  </span>
                </div>
              </div>

              {/*
                MODULE 19 ITEM 13 — a price the COMPANY sent through its portal says so, with the
                fees, taxes and total the company stated, and is offered no «revise»: the api
                refuses that edit (`QUOTATION_FROM_PORTAL_NOT_EDITABLE`), so a button would be a
                control that only ever answers a refusal.
              */}
              {c?.source === 'INSURER_PORTAL' ? (
                <Note tone="info" data-testid={`quote-from-portal-${c.id}`}>
                  {t('m19OfFromPortal')}{' '}
                  <bdi>
                    {t('m19OfFromPortalTotals', {
                      الرسوم: formatMoney(c?.fees ?? '0', language, c.currency),
                      الضرائب: formatMoney(
                        c?.taxes ?? '0',
                        language,
                        c.currency,
                      ),
                      الإجمالي: formatMoney(
                        c?.totalPremium ?? c.premium,
                        language,
                        c.currency,
                      ),
                    })}
                  </bdi>
                </Note>
              ) : null}
              <QuotationCoverageSummary terms={coverageTerms} version={c} />
              {c.exclusions ? (
                <p style={quoteHistoryPreStyle}>
                  <span style={quoteTermLabelStyle}>
                    {t('quoteTermExclusions')}
                  </span>
                  {c.exclusions}
                </p>
              ) : null}
              {c.conditions ? (
                <p style={quoteHistoryPreStyle}>
                  <span style={quoteTermLabelStyle}>
                    {t('quoteTermConditions')}
                  </span>
                  {c.conditions}
                </p>
              ) : null}

              <div
                style={{
                  display: 'flex',
                  gap: '0.75rem',
                  marginTop: '0.75rem',
                  flexWrap: 'wrap',
                }}
              >
                {chain.versions.length > 1 ? (
                  <button
                    type="button"
                    style={{ ...buttonStyle, width: 'auto' }}
                    onClick={() =>
                      setExpanded((prev) => {
                        const next = new Set(prev);
                        if (next.has(chain.insurerId))
                          next.delete(chain.insurerId);
                        else next.add(chain.insurerId);
                        return next;
                      })
                    }
                  >
                    {isOpen
                      ? t('quoteHideHistoryButton')
                      : t('quoteVersionHistoryButton')}
                  </button>
                ) : null}
                {/* REVISE — `POST /quotations/:id/revise`, `quotation.negotiate`. */}
                {canNegotiateQuotation && c?.source !== 'INSURER_PORTAL' ? (
                  <button
                    type="button"
                    style={{ ...buttonStyle, width: 'auto' }}
                    onClick={() => startRevise(chain)}
                  >
                    {t('quoteReviseButton')}
                  </button>
                ) : null}
              </div>

              {isOpen ? (
                <Table style={rfqTableBoxStyle}>
                  <thead>
                    <tr>
                      <th style={rfqCellStyle}>{t('quoteColumnRound')}</th>
                      <th style={rfqCellStyle}>{t('quoteTermPremium')}</th>
                      <th style={rfqCellStyle}>
                        {t('quoteColumnDeltaPremium')}
                      </th>
                      <th style={rfqCellStyle}>
                        {t('quoteColumnTermsChanged')}
                      </th>
                      <th style={rfqCellStyle}>{t('quoteColumnCaptured')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chain.versions.map((v) => {
                      const round = chain.history.find(
                        (r) => r.versionNumber === v.versionNumber,
                      );
                      return (
                        <tr key={v.id}>
                          <td style={rfqCellStyle}>
                            {round && round.round > 0
                              ? t('quoteRoundLabel', { round: round.round })
                              : t('quoteOpeningQuote')}{' '}
                            <span style={{ color: 'var(--ink-secondary)' }}>
                              {t('c1VersionN', { n: String(v.versionNumber) })}
                            </span>
                            {v.isCurrentVersion ? (
                              <span
                                style={{
                                  ...rfqBadgeStyle,
                                  marginInlineStart: '0.4rem',
                                }}
                              >
                                {t('quoteCurrentBadge')}
                              </span>
                            ) : null}
                            {v.negotiationNotes ? (
                              <span
                                style={{
                                  display: 'block',
                                  opacity: 0.75,
                                  fontSize: '0.85rem',
                                  marginTop: '0.2rem',
                                }}
                              >
                                “{v.negotiationNotes}”
                              </span>
                            ) : null}
                          </td>
                          <td style={rfqCellStyle}>
                            {formatMoney(v.premium, language, v.currency)}
                          </td>
                          <td style={rfqCellStyle}>
                            {round?.premiumDeltaFromPrevious == null
                              ? '—'
                              : `${deltaSign(round.premiumDeltaFromPrevious)}${formatMoney(round.premiumDeltaFromPrevious, language, v.currency)}`}
                          </td>
                          <td style={rfqCellStyle}>
                            {round && round.changedTermFields.length > 0
                              ? round.changedTermFields.join(', ')
                              : round && round.round > 0
                                ? t('quoteNoTermChange')
                                : '—'}
                          </td>
                          <td style={rfqCellStyle}>
                            {formatDateTime(v.receivedAt, language)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
              ) : null}
            </div>
          );
        })
      )}

      {/* THE FORM IS BOTH ENDPOINTS, so its gate follows its own mode rather than picking one:
           `capture` posts a new quotation (`quotation.capture`), `revise` posts a new version
           (`quotation.negotiate`). Gating it on either code alone would hide one of the two jobs
           from somebody entitled to do it. */}
      {(mode === 'capture' ? canCaptureQuotation : canNegotiateQuotation) ? (
        <ActForm
          /*
           * ⚠️ NO `serverError` HERE, AND THAT IS NOT AN OMISSION. This screen renders the
           * 422's sentences itself, under each box, from `fieldErrorsByName` — and `serverError`
           * is read only by `useFieldError`, which only a `Field` child calls. Passing it would be
           * a dead prop, and wiring it would put the same sentence on the screen twice (153/1).
           */
          labels={fieldLabels}
          onValidSubmit={() => void submit()}
          submitLabel={
            mode === 'capture'
              ? t('quoteCaptureQuoteButton')
              : t('quoteSaveNewVersionButton')
          }
          busyLabel={t('quoteSavingButton')}
          busy={busy}
          style={{ marginTop: '1.5rem', maxWidth: '40rem' }}
          submitTestId="quotation-save"
        >
          <strong>
            {mode === 'capture'
              ? t('quoteCaptureHeading')
              : t('quoteReviseHeading')}
          </strong>
          {formError ? (
            <p role="alert" style={errorStyle}>
              {formError}
            </p>
          ) : null}

          {mode === 'capture' ? (
            <div style={quoteFieldStyle}>
              <label htmlFor="quote-insurer">{t('quoteInsurerLabel')}</label>
              <Select
                id="quote-insurer"
                value={captureInsurerId}
                onChange={(e) => setCaptureInsurerId(e.target.value)}
              >
                <option value="">{t('quoteSelectInsurerOption')}</option>
                {capturable.map((s) => (
                  <option key={s.insurerId} value={s.insurerId}>
                    {insurerDisplayName(s.insurer, language)}
                  </option>
                ))}
              </Select>
              {capturable.length === 0 ? (
                <span
                  style={{ color: 'var(--ink-secondary)', fontSize: '0.85rem' }}
                >
                  {t('quoteAllShortlistedHaveQuote')}
                </span>
              ) : null}
            </div>
          ) : (
            <p style={{ opacity: 0.7, margin: '0.5rem 0' }}>
              {t('quoteRevisingHint')}{' '}
              <button
                type="button"
                style={{
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  font: 'inherit',
                  color: 'inherit',
                }}
                onClick={startCapture}
              >
                {t('commonCancel')}
              </button>
            </p>
          )}

          <div style={quoteFormGridStyle}>
            <div style={quoteFieldStyle}>
              <label htmlFor="quote-premium">{t('quotePremiumLabel')}</label>
              <input
                id="quote-premium"
                name="premium"
                required
                value={form.premium}
                inputMode="decimal"
                /* ⛔ NO NUMERIC PLACEHOLDER — walk pattern ن٥. Grey text in the box reads as the VALUE, not as a hint: the coordinator read Â«193712.000Â» as a filled figure and compared an issued policy against it. `check:numeric-placeholders` holds this at zero. */
                onChange={(e) => set('premium', e.target.value)}
                aria-describedby={
                  fieldErrorsByName.premium ? 'quote-premium-error' : undefined
                }
                aria-invalid={Boolean(fieldErrorsByName.premium)}
              />
              {fieldErrorsByName.premium ? (
                <FieldError id="quote-premium-error">
                  {fieldErrorsByName.premium}
                </FieldError>
              ) : null}
            </div>
            <div style={quoteFieldStyle}>
              {/*
                MESSAGE 74 ROW 7e — ISO 4217, from the office's own register.

                This was a three-letter box that upper-cased whatever was typed, so a quote could
                carry a currency the invoice cannot read back: the api's `^[A-Za-z]{3}$` accepts
                «ZZZ» and «QQQ» as readily as «JOD».

                ⚠️ AND THE VALUE IS THE CODE, which is why each option shows BOTH halves. A
                picker offering «JOD» alone is the typed box with fewer keystrokes; one offering
                «دينار أردني» alone could not fill a field the api matches three letters against.
                ⛔ And it falls back to the typed box on an empty register — the `bankName` call:
                a closed list over a register nobody populated is a field a reader cannot fill at
                all.
              */}
              {/*
                🔴 AND THE PICKER NEEDS ITS OWN VISIBLE LABEL, which the SCREENSHOT is what
                caught. `PickList`'s `label` prop is an `aria-label` on the option group and a
                VISUALLY-HIDDEN label on its search box — it draws nothing a sighted reader can
                see. The first capture of this row showed the three currencies sitting between
                «القسط» and «التحمُّل» with no word saying what they were.

                ⚠️ A `<span>` RATHER THAN A `<label>`: the picker's control is the search box,
                which already carries a label of its own, and a second `<label>` pointing at the
                same place is the «اختر العميل» twice defect. The FALLBACK branch is a real
                `<input>`, so there the `<label htmlFor>` this field has always had is correct.
              */}
              {currencies !== null && currencies.length > 0 ? (
                <span id="quote-currency">{t('quoteCurrencyLabel')}</span>
              ) : null}
              {currencies !== null && currencies.length > 0 ? (
                <PickList
                  label={t('quoteCurrencyLabel')}
                  searchLabel={t('commonSearch')}
                  noMatchesLabel={t('commonNoMatches')}
                  options={currencies.map((c) => ({
                    value: c.code,
                    label: `${c.code} — ${language === 'AR' ? c.nameAr : c.nameEn}`,
                  }))}
                  selected={form.currency ? [form.currency] : []}
                  onChange={(next) => set('currency', next[0] ?? '')}
                  testId="quote-currency-picker"
                />
              ) : (
                <>
                  <label htmlFor="quote-currency-text">
                    {t('quoteCurrencyLabel')}
                  </label>
                  <input
                    id="quote-currency-text"
                    value={form.currency}
                    maxLength={3}
                    onChange={(e) =>
                      set('currency', e.target.value.toUpperCase())
                    }
                    aria-describedby={
                      fieldErrorsByName.currency
                        ? 'quote-currency-error'
                        : undefined
                    }
                    aria-invalid={Boolean(fieldErrorsByName.currency)}
                  />
                </>
              )}
              {fieldErrorsByName.currency ? (
                <FieldError id="quote-currency-error">
                  {fieldErrorsByName.currency}
                </FieldError>
              ) : null}
            </div>
            <div style={quoteFieldStyle}>
              <label htmlFor="quote-deductible">
                {t('quoteDeductibleLabel')}
              </label>
              <input
                id="quote-deductible"
                value={form.deductible}
                inputMode="decimal"
                onChange={(e) => set('deductible', e.target.value)}
                aria-describedby={
                  fieldErrorsByName.deductible
                    ? 'quote-deductible-error'
                    : undefined
                }
                aria-invalid={Boolean(fieldErrorsByName.deductible)}
              />
              {fieldErrorsByName.deductible ? (
                <FieldError id="quote-deductible-error">
                  {fieldErrorsByName.deductible}
                </FieldError>
              ) : null}
            </div>
            <div style={quoteFieldStyle}>
              <label htmlFor="quote-liability">
                {t('quoteLiabilityLimitLabel')}
              </label>
              <input
                id="quote-liability"
                value={form.liabilityLimit}
                inputMode="decimal"
                onChange={(e) => set('liabilityLimit', e.target.value)}
                aria-describedby={
                  fieldErrorsByName.liabilityLimit
                    ? 'quote-liability-error'
                    : undefined
                }
                aria-invalid={Boolean(fieldErrorsByName.liabilityLimit)}
              />
              {fieldErrorsByName.liabilityLimit ? (
                <FieldError id="quote-liability-error">
                  {fieldErrorsByName.liabilityLimit}
                </FieldError>
              ) : null}
            </div>
            <div style={quoteFieldStyle}>
              <label htmlFor="quote-bi">{t('quoteBiPeriodLabel')}</label>
              <input
                id="quote-bi"
                value={form.biPeriodMonths}
                inputMode="numeric"
                onChange={(e) => set('biPeriodMonths', e.target.value)}
                aria-describedby={
                  fieldErrorsByName.biPeriodMonths
                    ? 'quote-bi-error'
                    : undefined
                }
                aria-invalid={Boolean(fieldErrorsByName.biPeriodMonths)}
              />
              {fieldErrorsByName.biPeriodMonths ? (
                <FieldError id="quote-bi-error">
                  {fieldErrorsByName.biPeriodMonths}
                </FieldError>
              ) : null}
            </div>
            <div style={quoteFieldStyle}>
              <label htmlFor="quote-commission">
                {t('quoteCommissionRateLabel')}
              </label>
              <input
                id="quote-commission"
                value={form.commissionRatePercent}
                inputMode="decimal"
                aria-describedby={`quote-commission-hint${fieldErrorsByName.commissionRatePercent ? ' quote-commission-error' : ''}`}
                onChange={(e) => set('commissionRatePercent', e.target.value)}
                aria-invalid={Boolean(fieldErrorsByName.commissionRatePercent)}
              />
              {fieldErrorsByName.commissionRatePercent ? (
                <FieldError id="quote-commission-error">
                  {fieldErrorsByName.commissionRatePercent}
                </FieldError>
              ) : null}
              {/*
                THE FIELD STAYS OPTIONAL AND THE WARNING IS WHY — owner decision, 2026-11-04.

                An empty rate is a GATE WITH NO EXIT: it disables the conflict-of-interest check
                (`recommendation.config.ts` returns not-flagged with no rate), makes a later
                cancellation or negative endorsement impossible to compute
                (`endorsement.service.ts`: "a commission reversal cannot be auto-computed"), and a
                quotation is not editable after placement. Nothing said so at the point of entry.

                NOT MADE REQUIRED, and the reason is the owner's: `null` is a LEGITIMATE value —
                a standing `CommissionAgreement` may govern the rate instead — so demanding a
                number would make an officer FABRICATE the input to a conflict-of-interest check,
                and a fabricated rate is indistinguishable from a real one where a blank is
                visibly blank.

                Through `Hint` with `aria-describedby`, never a hand-rolled `<p>`: one appearance
                for what a hint looks like, one wiring for how it is announced. The label here is
                a SIBLING of the input rather than wrapping it, so the hint is a description and
                not part of the accessible name.
              */}
              <Hint id="quote-commission-hint">
                {t('quoteCommissionRateHint')}
              </Hint>
            </div>
          </div>
          <QuotationCoverageFields
            terms={coverageTerms}
            value={coverage}
            onChange={setCoverage}
          />
          <div style={quoteFieldStyle}>
            <label htmlFor="quote-exclusions">
              {t('quoteExclusionsLabel')}
            </label>
            <textarea
              id="quote-exclusions"
              value={form.exclusions}
              rows={2}
              maxLength={4000}
              onChange={(e) => set('exclusions', e.target.value)}
              aria-describedby={
                fieldErrorsByName.exclusions
                  ? 'quote-exclusions-error'
                  : undefined
              }
              aria-invalid={Boolean(fieldErrorsByName.exclusions)}
            />
            {fieldErrorsByName.exclusions ? (
              <FieldError id="quote-exclusions-error">
                {fieldErrorsByName.exclusions}
              </FieldError>
            ) : null}
          </div>
          <div style={quoteFieldStyle}>
            <label htmlFor="quote-conditions">
              {t('quoteConditionsLabel')}
            </label>
            <textarea
              id="quote-conditions"
              value={form.conditions}
              rows={2}
              maxLength={4000}
              onChange={(e) => set('conditions', e.target.value)}
              aria-describedby={
                fieldErrorsByName.conditions
                  ? 'quote-conditions-error'
                  : undefined
              }
              aria-invalid={Boolean(fieldErrorsByName.conditions)}
            />
            {fieldErrorsByName.conditions ? (
              <FieldError id="quote-conditions-error">
                {fieldErrorsByName.conditions}
              </FieldError>
            ) : null}
          </div>
          {mode === 'capture' ? null : (
            <div style={quoteFieldStyle}>
              <label htmlFor="quote-negotiation-notes">
                {t('quoteNegotiationNotesLabel')}
              </label>
              <textarea
                id="quote-negotiation-notes"
                value={form.negotiationNotes}
                rows={2}
                maxLength={4000}
                placeholder={t('rfqNegotiationNotesPlaceholder')}
                onChange={(e) => set('negotiationNotes', e.target.value)}
                aria-describedby={
                  fieldErrorsByName.negotiationNotes
                    ? 'quote-negotiation-notes-error'
                    : undefined
                }
                aria-invalid={Boolean(fieldErrorsByName.negotiationNotes)}
              />
              {fieldErrorsByName.negotiationNotes ? (
                <FieldError id="quote-negotiation-notes-error">
                  {fieldErrorsByName.negotiationNotes}
                </FieldError>
              ) : null}
            </div>
          )}

          {mode === 'capture' ? (
            <MandateReasonField
              operation="RECORD_QUOTATION"
              subjectId={rfqId}
              value={mandateReason}
              onChange={setMandateReason}
              error={fieldErrorsByName.mandateReason}
            />
          ) : null}
        </ActForm>
      ) : null}
    </section>
  );
}
