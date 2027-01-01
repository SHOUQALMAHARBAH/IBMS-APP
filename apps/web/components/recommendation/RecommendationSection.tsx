'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RATIONALE_FACTOR_FIELDS,
  approveRecommendation,
  discloseConflictOfInterest,
  downloadRecommendationDocument,
  draftRecommendation,
  listRecommendationsForOpportunity,
  sendRecommendation,
  type RationaleFactors,
  type RationaleReason,
  listRationaleReasons,
  type Recommendation,
  type RecommendationSendBlocker,
} from '../../lib/recommendation/recommendation-api';
import {
  listQuotationsForOpportunity,
  type QuotationChain,
} from '../../lib/quotation/quotation-api';
import {
  setTargetPremiumThreshold,
  type OpportunityWithContext,
} from '../../lib/opportunity/opportunity-api';
/*
 * ⛔ `ApiError` IS NO LONGER IMPORTED, AND THAT IS THE POINT — OWNER DECISION 172.
 *
 * Every catch in this file used to hold `err instanceof ApiError ? err.message : t('…')`, which is
 * the idiom that puts the server's English on an Arabic screen. `fieldErrors` and `refusalSentence`
 * discriminate the error themselves, by CODE — so a screen that cannot name the type cannot render
 * its message by accident.
 */
import { DiscardControl, DiscardedNotice } from '../ui/DiscardControl';
import { useAuth } from '../../lib/auth/auth-context';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';
import { useLanguage } from '../../lib/i18n/language-context';
import { PickList } from '../ui/PickList';
import {
  fieldErrors,
  fieldSummaryLine,
  refusalSentence,
} from '../../lib/i18n/field-error';
import { useFocusFirstFieldError } from '../../lib/i18n/use-field-errors';
import { FieldError } from '../ui/Field';
import { ActForm } from '../ui/ActForm';
import { Button } from '../ui/Button';
/*
 * ⚠️ A POLICY-CHECK STYLE IN A RECOMMENDATION COMPONENT, DELIBERATELY AND WITH A LIMIT.
 *
 * `checkBlockedReasonStyle` is this codebase's ONE appearance for "why this control is disabled",
 * and message 60 §1 item 3 is where it was written. A second copy here would be a second home for
 * one appearance, and an inline object would raise `check:inline-styles`' ratchet, which may only
 * fall. ⟶ Imported. The right move the day a THIRD site needs it is to promote it into
 * `components/ui/`, which is a change to three files rather than to this one.
 */
import { checkBlockedReasonStyle } from '../policy/policy-check.styles';
import { formatMoney } from '../../lib/i18n/format';
import type { TranslationKey } from '../../lib/i18n/translations';
import { paperFileName } from '../../lib/documents/paper-file-name';
import { buttonStyle, errorStyle } from '../auth/auth-form.styles';
import { rfqBadgeStyle } from '../rfq/rfq.styles';
import {
  quoteChainCardStyle,
  quoteFieldStyle,
} from '../quotation/quotation.styles';
import { DeactivatedInsurerBadge } from '../insurer/DeactivatedInsurerBadge';
import { insurerDisplayName, lineDisplayName } from '../../lib/i18n/names';
import { IssuedFromBranch } from '../compliance/IssuedFromBranch';
import { Select } from '../ui/Select';

const FACTOR_LABEL_KEY: Record<keyof RationaleFactors, TranslationKey> = {
  coverage: 'recFactorCoverage',
  price: 'recFactorPrice',
  financialStrength: 'recFactorFinancialStrength',
  claimsService: 'recFactorClaimsService',
  deductible: 'recFactorDeductible',
  policyConditions: 'recFactorPolicyConditions',
};

interface Props {
  opportunity: OpportunityWithContext;
  /**
   * THREE PROPS, NOT ONE — and `isPlacement` was gated on a FOURTH code that none of the three
   * controls uses. Split 2026-11-06 (module 0-c batch 6b), row 12.
   *
   * `isPlacement` arrived from `/opportunities/[id]` bound to **`quotation.capture`**, and gated
   * three controls whose routes enforce three different codes:
   *
   *   the DRAFT form   `POST /recommendations`           **`recommendation.draft`**
   *   the SEND button  `POST /recommendations/:id/send`  **`recommendation.send`**
   *   the CoI notice   the disclosure route              **`conflict-of-interest.disclose`**
   *
   * So a Placement Officer holding `quotation.capture` and not `recommendation.send` saw a Send
   * button and was refused by it, and a role holding `recommendation.draft` without
   * `quotation.capture` could not see the draft form at all.
   *
   * This is the SAME defect the `isManager` comment below records, in the SAME component, left
   * behind by that fix: the rule it states — *one permission per control, named after what the
   * endpoint behind that control actually enforces* — had been applied to two of the props and not
   * to this one. LATENT UNDER THE SEED, like the rest of row 12: all four codes are granted to
   * `[PLACEMENT]` alone, so no seeded role can tell them apart.
   *
   * The third control also needed no new prop: `canDiscloseCoi` IS what `isCompliance` already
   * carried, so the old `(isPlacement || isCompliance)` was offering the disclosure to a holder of
   * `quotation.capture` whom the route refuses. The `isPlacement ||` half was pure defect.
   */
  canDraft: boolean;
  canSend: boolean;
  /**
   * TWO PROPS, NOT ONE, BECAUSE TWO DIFFERENT ENDPOINTS GUARD THESE TWO CONTROLS.
   *
   * They were a single `isManager` bound to `quotation.negotiate`, and the grant table says what
   * that produced: `quotation.negotiate` is PLACEMENT's alone, while the two endpoints behind these
   * controls enforce `opportunity.set-target-threshold` (MANAGER, EXEC) and `recommendation.approve`
   * (MANAGER). So the placement officer saw both controls and was answered 403 by both, the manager
   * saw neither, and an over-threshold recommendation could be neither approved nor sent BY ANYBODY.
   *
   * `isManager` was also the wrong SHAPE as well as the wrong value: one boolean cannot carry two
   * permissions that are granted to different sets of roles — EXEC holds the threshold one and not
   * the approval — so widening the single flag could not have fixed this either.
   *
   * Named after the permission each endpoint actually enforces, which is this screen's own stated
   * rule ("one permission per control, named after what the endpoint behind that control actually
   * enforces") and the reason the role-name era was ended: a name like `isManager` invites the next
   * reader to bind it to whatever a manager happens to hold.
   */
  canSetThreshold: boolean;
  canApprove: boolean;
  /**
   * `conflict-of-interest.disclose`. Renamed from `isCompliance` 2026-11-06: the value was always
   * this code — `/opportunities/[id]` binds it as `canDiscloseCoi` — and a role-shaped name is
   * what the `isManager` note below says invites the next person to widen it.
   */
  canDiscloseCoi: boolean;
  /** `recommendation.discard` — its own code, not implied by the ability to draft one. */
  canDiscard: boolean;
  onOpportunityChanged: () => void;
}

/** Row 7k — one shared declaration rather than an inline copy; `check:inline-styles` is a
 *  ratchet that may only FALL. */
/** ⛔ A COLOUR TOKEN, NOT `opacity`. `check:opacity-muting` read 58 against a budget of 57 on
 *  the first draft of this line: opacity composites text into its BACKGROUND, so a muted
 *  note is a different contrast ratio on every surface it lands on. `--ink-secondary` is
 *  what the decline read-back one screen over uses for the same job. */
const factorNoteStyle = {
  display: 'block',
  color: 'var(--ink-secondary)',
} as const;

const EMPTY_FACTORS: RationaleFactors = {
  coverage: { code: '' },
  price: { code: '' },
  financialStrength: { code: '' },
  claimsService: { code: '' },
  deductible: { code: '' },
  policyConditions: { code: '' },
};

/**
 * OWNER DECISION 178/180 — one engineer-written Arabic sentence per send blocker.
 *
 * `Record<RecommendationSendBlocker, TranslationKey>` and NOT a partial map: the union is closed,
 * so a blocker added on the api without a sentence here fails to compile. Decision 148's rule — a
 * partial map over a closed union renders a BLANK bullet, which on a list of reasons something
 * cannot be sent reads as a reason nobody will ever satisfy.
 */
const RECOMMENDATION_BLOCKER_LABEL_KEY: Record<
  RecommendationSendBlocker,
  TranslationKey
> = {
  APPROVAL_REQUIRED: 'recBlockedApprovalRequired',
  COI_DISCLOSURE_REQUIRED: 'recBlockedCoiDisclosureRequired',
};

export function RecommendationSection({
  opportunity,
  canDraft,
  canSend,
  canSetThreshold,
  canApprove,
  canDiscard,
  canDiscloseCoi,
  onOpportunityChanged,
}: Props) {
  const { language, t } = useLanguage();
  const { user } = useAuth();
  const [rec, setRec] = useState<Recommendation | null | undefined>(undefined);
  // Part 4 — computed once here rather than inside the action row: `rec` is this component's own state, and
  // the condition is about the office and the viewer, neither of which changes per render branch.
  const needsDeclaration = needsCombinedDutyDeclaration({
    mode: user?.dutySegregationMode,
    makerUserId: rec?.draftedByUserId,
    currentUserId: user?.id ?? '',
    alreadyDecided: rec?.approvedByUserId != null,
  });
  const [chains, setChains] = useState<QuotationChain[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dutyReason, setDutyReason] = useState('');

  const [quotationId, setQuotationId] = useState('');
  const [rationale, setRationale] = useState('');
  /*
   * OWNER DECISION 172, her answer «أ» to question 1: the error goes UNDER THE FIELD that is wrong.
   * Keyed by the field path the server reports, DOTTED for the nested `rationaleFactors` group.
   */
  const [fieldErrorsByName, setFieldErrorsByName] = useState<
    Record<string, string>
  >({});
  /* OWNER DECISION 176 RULING 2 — focus moves to the first wrong field after a refusal. */
  useFocusFirstFieldError(fieldErrorsByName, (left) => {
    setFieldErrorsByName(left);
    setFormError(fieldSummaryLine(left, t));
  });
  const [factors, setFactors] = useState<RationaleFactors>(EMPTY_FACTORS);

  /** MESSAGE 74 ROW 7k — the six ready lists, keyed by factor. `null` is «not asked yet». */
  const [reasons, setReasons] = useState<Record<
    string,
    RationaleReason[]
  > | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setReasons(await listRationaleReasons());
      } catch {
        // ⛔ The note stays, which is why this is silent: a drafting form with no way to say
        // anything at all is worse than one that takes the broker's sentence.
        setReasons({});
      }
    })();
  }, []);

  /**
   * 🔴 THE REASON A STORED ANSWER READS AS — message 74 row 7k, resolving BOTH stored shapes.
   *
   * ⚠️ IT RESOLVES THROUGH THE SAME LISTS THE PICKER OFFERS, so a reason reworded after a
   * recommendation was drafted shows its CODE rather than nothing — a recommendation recorded
   * under a reason since dropped must not read as one with no reason for that factor.
   */
  function factorReasonText(key: string, stored: unknown): string {
    if (typeof stored === 'string') return stored;
    if (stored && typeof stored === 'object') {
      const code = (stored as { code?: unknown }).code;
      if (typeof code !== 'string') return '';
      const row = reasons?.[key]?.find((r) => r.code === code);
      if (!row) return code;
      return language === 'AR' ? row.ar : row.en;
    }
    return '';
  }

  function factorNoteText(stored: unknown): string {
    if (stored && typeof stored === 'object') {
      const note = (stored as { note?: unknown }).note;
      if (typeof note === 'string' && note.trim().length > 0) return note;
    }
    return '';
  }
  const [thresholdInput, setThresholdInput] = useState('');
  const [disclosureText, setDisclosureText] = useState('');

  const load = useCallback(async () => {
    try {
      const [recs, qs] = await Promise.all([
        listRecommendationsForOpportunity(opportunity.id),
        listQuotationsForOpportunity(opportunity.id).catch(() => []),
      ]);
      setRec(recs[0] ?? null);
      setChains(qs);
      setLoadError(null);
    } catch (err) {
      setRec(null);
      /*
       * OWNER DECISION 172 — ⛔ NO SCREEN IS LEFT HALF-MAPPED, which message 61 §2 states outright:
       * a screen with some of her sentences and some of the server"s English is worse than one with
       * none, because a reader cannot tell which to trust. This is a LOAD failure rather than a
       * field one, so it takes `refusalSentence` (#28 to #34) and keeps the screen"s own fallback
       * for anything that is not an `ApiError` at all.
       */
      setLoadError(refusalSentence(err, t) ?? t('recLoadError'));
    }
  }, [opportunity.id, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  // Part F item #7 — the customer's own languagePreference decides the
  // document's language server-side; no picker here for a first pass.
  // The button is only rendered once blockedFromSend is empty (see
  // below), so this call should never actually hit the api's own 422 —
  // the try/catch here is a safety net for a race (e.g. a threshold
  // changing between render and click), not the expected path.
  async function downloadDocument(id: string) {
    setFormError(null);
    try {
      const blob = await downloadRecommendationDocument(id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = paperFileName(t('m17FileRecommendation'));
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      // As the load above: her sentences or this screen's own fallback, never the server's words.
      setFormError(refusalSentence(err, t) ?? t('recDownloadError'));
    }
  }

  /*
   * «{الخانة}» IS THIS SCREEN'S OWN WORD FOR THE FIELD — OWNER DECISION 172.
   *
   * ⛔ Not a central glossary and ⛔ never the DTO property name humanised. The six factor keys are
   * built from the same `FACTOR_LABEL_KEY` map the labels render, so the sentence and the label
   * over the box can never disagree about what that box is called.
   */
  const fieldLabels = useMemo(
    () => ({
      recommendedQuotationId: t('recQuoteLabel'),
      rationale: t('recRationaleLabel'),
      targetPremiumThreshold: t('recThresholdLabel'),
      disclosureText: t('recCoiDisclosureLabel'),
      ...Object.fromEntries(
        RATIONALE_FACTOR_FIELDS.map(({ key }) => [
          `rationaleFactors.${key}`,
          t(FACTOR_LABEL_KEY[key]),
        ]),
      ),
    }),
    [t],
  );

  /*
   * THE GATE, NAMED ONCE — OWNER DECISION 172 sentence #36.
   *
   * It used to be written inline on the `disabled` attribute. Now that a SENTENCE depends on the
   * same condition, two copies of it would be two places to edit and one of them would be missed:
   * a button that is disabled while nothing says why, or a sentence shown beside a live control.
   *
   * ⚠️ The 10 is the api's own minimum (decision 129) and her sentence writes it out. A drift
   * between them would make the sentence a lie, which is why `decision-172.strings.test.ts` pins
   * the figure in her text and `recommendation.config.ts` holds the one the server enforces.
   */
  const draftBlocked = !quotationId || rationale.trim().length < 10;

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setFormError(null);
    setFieldErrorsByName({});
    try {
      await fn();
      await load();
    } catch (err) {
      /*
       * OWNER DECISION 172 — her sentences, under the fields, never the server's English.
       *
       * This read `err instanceof ApiError ? err.message : t('recActionError')`, so a rationale one
       * character short of the server's minimum printed `rationale must be longer than or equal to
       * 10 characters` on an Arabic screen.
       */
      const perField = fieldErrors(err, t, fieldLabels);
      setFieldErrorsByName(perField);
      setFormError(
        Object.keys(perField).length > 0
          ? /*
             * OWNER DECISION 176 RULING 2 — «بعض الخانات تحتاج تصحيحاً.», above the form, and ONLY
             * when two or more fields are wrong; with one, the sentence under it already names it.
             */
            fieldSummaryLine(perField, t)
          : (refusalSentence(err, t) ?? t('recActionError')),
      );
    } finally {
      setBusy(false);
    }
  }

  /*
   * 🔴 THE FULL WALK §A ITEM 6 — THE OPTION NAMED NO INSURER, AND THE CALL WAS ALWAYS RIGHT.
   *
   * The option below has called `insurerDisplayName(q.insurer, language)` since message 45 §2. What
   * was wrong was the WIRE: `GET /quotations` flattened the CHAIN's insurer and passed `current`
   * and `versions[]` through as the raw Prisma join, so `q.insurer.name` was `undefined` — and
   * `undefined` renders as NOTHING in React, so the option read «— JOD 1,100.000 · 15% عمولة»
   * rather than failing. Fixed in `quotation.service.ts`; nothing here needed to change for it.
   *
   * THE LINE IS PAIRED WITH THE CHAIN, not with the version, which is why this is a pair rather
   * than `chains.map((c) => c.current)` as before: an opportunity carries ONE RFQ PER LINE, so two
   * options can differ by nothing but the line, and `insuranceLine`/`insuranceLineAr` live on the
   * chain while the premium and the commission live on its current version.
   */
  const currentQuotes = chains.map((c) => ({ chain: c, quote: c.current }));

  return (
    <section>
      {/* ⛔ NO `<h2>`: this block is a PANE of `/opportunities/[id]` and the TAB carries this
          heading, so drawing it again is decision 153 ruling 1's two copies in one
          viewport (owner decision 197 ruling 1, message 71 item 4). */}
      <p style={{ opacity: 0.7, margin: '0.25rem 0 0' }}>
        {t('recSectionIntro')}
      </p>

      {loadError ? (
        <p role="alert" style={errorStyle}>
          {loadError}
        </p>
      ) : null}

      {canSetThreshold ? (
        /*
         * 🔴 WALK 2 ROW 14 — a raw silent submit. The CLEAR button beside it stays a
         * plain button on purpose: it is a different act that needs no figure, and making it a
         * second submit would have the browser refuse an empty box before clearing it.
         */
        <ActForm
          labels={{ targetPremiumThreshold: t('recThresholdLabel') }}
          onValidSubmit={() =>
            void run(async () => {
              await setTargetPremiumThreshold(
                opportunity.id,
                thresholdInput.trim(),
              );
              setThresholdInput('');
              onOpportunityChanged();
            })
          }
          submitLabel={t('recSetButton')}
          busy={busy}
          style={{ ...quoteFieldStyle, maxWidth: '22rem', marginTop: '1rem' }}
          submitTestId="rec-set-threshold"
          footer={
            <Button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await setTargetPremiumThreshold(opportunity.id, null);
                  onOpportunityChanged();
                })
              }
            >
              {t('recClearButton')}
            </Button>
          }
        >
          <label htmlFor="rec-threshold">
            {t('recThresholdLabel')}{' '}
            <span style={{ color: 'var(--ink-secondary)' }}>
              {t('recThresholdCurrent', {
                amount: formatMoney(
                  opportunity.targetPremiumThreshold,
                  language,
                ),
              })}
            </span>
          </label>
          <input
            id="rec-threshold"
            name="targetPremiumThreshold"
            required
            value={thresholdInput}
            inputMode="decimal"
            /* ⛔ NO NUMERIC PLACEHOLDER — walk pattern ن٥. Grey text in the box reads as the VALUE, not as a hint: the coordinator read Â«193712.000Â» as a filled figure and compared an issued policy against it. `check:numeric-placeholders` holds this at zero. */
            onChange={(e) => setThresholdInput(e.target.value)}
            aria-invalid={Boolean(fieldErrorsByName.targetPremiumThreshold)}
            aria-describedby={
              fieldErrorsByName.targetPremiumThreshold
                ? 'rec-threshold-error'
                : undefined
            }
          />
          {fieldErrorsByName.targetPremiumThreshold ? (
            <FieldError id="rec-threshold-error">
              {fieldErrorsByName.targetPremiumThreshold}
            </FieldError>
          ) : null}
        </ActForm>
      ) : null}

      {formError ? (
        <p role="alert" style={errorStyle}>
          {formError}
        </p>
      ) : null}

      {rec === undefined ? (
        /* `aria-busy` says the pane is still loading to a screen reader and to `settleLive`: a bare
           sentence did neither, so an act judged this pane before its record had arrived. */
        <p aria-busy="true" data-testid="recommendation-loading">
          {t('commonLoading')}
        </p>
      ) : rec === null ? (
        canDraft ? (
          <div style={{ marginTop: '1rem', maxWidth: '40rem' }}>
            <strong>{t('recDraftHeading')}</strong>
            <div style={quoteFieldStyle}>
              <label htmlFor="rec-quote">{t('recQuoteLabel')}</label>
              <Select
                id="rec-quote"
                value={quotationId}
                onChange={(e) => setQuotationId(e.target.value)}
                aria-invalid={Boolean(fieldErrorsByName.recommendedQuotationId)}
                aria-describedby={
                  fieldErrorsByName.recommendedQuotationId
                    ? 'rec-quote-error'
                    : undefined
                }
              >
                <option value="">{t('recSelectQuoteOption')}</option>
                {currentQuotes.map(({ chain, quote: q }) => (
                  <option key={q.id} value={q.id}>
                    {insurerDisplayName(q.insurer, language)}
                    {' — '}
                    {lineDisplayName(chain, language)}
                    {' — '}
                    {formatMoney(q.premium, language, q.currency)}
                    {q.commissionRatePercent
                      ? t('recCommissionSuffix', {
                          percent: q.commissionRatePercent,
                        })
                      : ''}
                  </option>
                ))}
              </Select>
              {fieldErrorsByName.recommendedQuotationId ? (
                <FieldError id="rec-quote-error">
                  {fieldErrorsByName.recommendedQuotationId}
                </FieldError>
              ) : null}
              {currentQuotes.length === 0 ? (
                <span
                  style={{ color: 'var(--ink-secondary)', fontSize: '0.85rem' }}
                >
                  {t('recNoCurrentQuotes')}
                </span>
              ) : null}
            </div>
            <div style={quoteFieldStyle}>
              <label htmlFor="rec-rationale">{t('recRationaleLabel')}</label>
              <textarea
                id="rec-rationale"
                value={rationale}
                rows={3}
                maxLength={8000}
                onChange={(e) => setRationale(e.target.value)}
                aria-invalid={Boolean(fieldErrorsByName.rationale)}
                aria-describedby={
                  fieldErrorsByName.rationale
                    ? 'rec-rationale-error'
                    : undefined
                }
              />
              {fieldErrorsByName.rationale ? (
                <FieldError id="rec-rationale-error">
                  {fieldErrorsByName.rationale}
                </FieldError>
              ) : null}
            </div>
            {RATIONALE_FACTOR_FIELDS.map(({ key }) => (
              <div key={key} style={quoteFieldStyle}>
                {/*
                  🔴 OWNER DECISION 167 RULING 12 — «قائمة جاهزة لكل عامل وملاحظة اختيارية».

                  This was a free textarea per factor, three characters minimum. The ruling does
                  not remove the obligation to address all six — Part 3.3's «never price alone»
                  control, which the api still enforces — it changes HOW each is answered.

                  ⚠️ AND THE PICKER NEEDS ITS OWN VISIBLE LABEL (row 7e): `PickList`'s `label`
                  prop is an `aria-label` on the option group, not a drawn one.
                */}
                <span id={`rec-f-${key}`}>{t(FACTOR_LABEL_KEY[key])}</span>
                {reasons !== null && (reasons[key]?.length ?? 0) > 0 ? (
                  <PickList
                    label={t(FACTOR_LABEL_KEY[key])}
                    searchLabel={t('commonSearch')}
                    noMatchesLabel={t('commonNoMatches')}
                    options={(reasons[key] ?? []).map((r) => ({
                      value: r.code,
                      label: language === 'AR' ? r.ar : r.en,
                    }))}
                    selected={factors[key].code ? [factors[key].code] : []}
                    onChange={(next) =>
                      setFactors((prev) => ({
                        ...prev,
                        [key]: { ...prev[key], code: next[0] ?? '' },
                      }))
                    }
                    testId={`rec-reason-${key}`}
                    invalid={Boolean(
                      fieldErrorsByName[`rationaleFactors.${key}`],
                    )}
                    describedBy={
                      fieldErrorsByName[`rationaleFactors.${key}`]
                        ? `rec-f-${key}-error`
                        : undefined
                    }
                  />
                ) : null}
                {/*
                  ⚠️ THE NOTE IS ALWAYS THERE, EVEN WITH NO LIST. The ruling calls it optional, and
                  it is also the fallback: if the lists failed to arrive the reason cannot be
                  picked, and a drafting form with no way to say anything at all is worse than one
                  that takes the broker's sentence.
                */}
                <textarea
                  id={`rec-f-${key}-note`}
                  aria-label={t('recFactorNoteLabel')}
                  placeholder={t('recFactorNoteLabel')}
                  value={factors[key].note ?? ''}
                  rows={2}
                  maxLength={2000}
                  onChange={(e) =>
                    setFactors((prev) => ({
                      ...prev,
                      [key]: { ...prev[key], note: e.target.value },
                    }))
                  }
                />
                {/*
                  A DOTTED KEY, BECAUSE THAT IS WHAT THE SERVER SENDS. `rationaleFactors` is a
                  nested DTO, and `fieldFailures` builds `rationaleFactors.coverage` for it — so a
                  lookup on the bare `key` would find nothing and the sentence would land nowhere
                  while every other field on the form worked.
                */}
                {fieldErrorsByName[`rationaleFactors.${key}`] ? (
                  <FieldError id={`rec-f-${key}-error`}>
                    {fieldErrorsByName[`rationaleFactors.${key}`]}
                  </FieldError>
                ) : null}
              </div>
            ))}
            {/*
              ✅ THE BUTTON SAYS WHY IT IS DISABLED — OWNER DECISION 172 sentence #36, which closed
              the empty cell the full walk §A item 6 reported and message 56 left open.

              The cell was reported rather than filled, and the reasoning is worth keeping because
              it is what she answered. The gate is `!quotationId || rationale.trim().length < 10`,
              and the second half is the one a reader cannot guess: the form looks complete with a
              nine-character rationale. ⛔ No sentence was composed, because none shipped whose
              whole text is true here. The three nearest were named —
              `discardReasonHint` / `dutyModeReasonHint` / `coiRegDisclosureHint`, each opening
              «{min} أحرف على الأقل.» and then saying something FALSE of a recommendation rationale
              — and `pwRuleMinLength` («12 حرفاً على الأقل») was rejected because its number is
              baked in and «حرفاً» is the singular Arabic takes after 12 where 10 needs «أحرف».

              ⟶ HER SENTENCE IS «اكتب مبرّر التوصية، 10 أحرف على الأقل، ليعمل الزرّ.» — and note it
              writes «أحرف», the plural the reasoning above said 10 requires. Refusing to compose
              was right: `pwRuleMinLength` could not have been bent into it.

              ⚠️ ONE SENTENCE FOR BOTH HALVES OF THE GATE, WHICH IS A STATED JUDGEMENT. Her #36
              names the rationale only, and the button is also disabled with no quotation picked.
              That half is visible — the select sits directly above and is empty — and inventing a
              second sentence for it is the composition she has twice shown is not ours to make.

              Rendered as TEXT with `aria-describedby`, not a `title`: message 60 §1 item 3 set that
              pattern for exactly this situation, because a `title` on a disabled control is neither
              visible without a pointer nor reliably announced.
            */}
            {draftBlocked ? (
              <p
                id="rec-draft-blocked"
                style={checkBlockedReasonStyle}
                data-rec-blocked="rationale"
              >
                {t('errRecommendationRationaleTooShort')}
              </p>
            ) : null}
            <button
              type="button"
              disabled={busy || draftBlocked}
              aria-describedby={draftBlocked ? 'rec-draft-blocked' : undefined}
              style={{ ...buttonStyle, width: 'auto' }}
              onClick={() =>
                void run(() =>
                  draftRecommendation({
                    opportunityId: opportunity.id,
                    recommendedQuotationId: quotationId,
                    rationale: rationale.trim(),
                    rationaleFactors: factors,
                  }),
                )
              }
            >
              {busy ? t('recDraftingButton') : t('recDraftButton')}
            </button>
          </div>
        ) : (
          <p style={{ color: 'var(--ink-secondary)', marginTop: '1rem' }}>
            {t('recNoneYet')}
          </p>
        )
      ) : (
        <div style={{ ...quoteChainCardStyle, marginTop: '1rem' }}>
          {/*
            🔴 OWNER DECISION 173 ROW 23 — «التوصية», the third of her three surfaces.
            Owner decision 124's stamp, frozen at creation. ⚠️ ON THE CARD rather than in the
            section head: the head is about the SCREEN, and the branch is a fact about this one
            recommendation — a reader comparing two would otherwise be shown one branch for both.
          */}
          <IssuedFromBranch branch={rec.issuedFromBranch} />
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '1rem',
              flexWrap: 'wrap',
            }}
          >
            <strong>
              {insurerDisplayName(rec.recommendedQuotation.insurer, language)}
            </strong>
            <DeactivatedInsurerBadge
              isActive={rec.recommendedQuotation.insurer.isActive}
            />
            <span style={rfqBadgeStyle}>
              {rec.discard
                ? t('discardedBadge')
                : rec.sentToClientAt
                  ? t('recSentToClientBadge')
                  : rec.blockedFromSend.length === 0
                    ? t('recReadyToSendBadge')
                    : t('recBlockedBadge')}
            </span>
          </div>
          <p style={{ margin: '0.4rem 0' }} data-recommendation-line="">
            {/* THE FINAL WALK §ب-٧ — the line in Arabic where the api knows one.
                `lineDisplayName` is the one helper (message 45 §2); ⛔ never `.insuranceLine`
                raw, which is what `check:bilingual-names` matches. */}
            {lineDisplayName(rec.recommendedQuotation, language)} ·{' '}
            {formatMoney(
              rec.recommendedQuotation.premium,
              language,
              rec.recommendedQuotation.currency,
            )}
            {rec.recommendedQuotation.commissionRatePercent
              ? t('recCommissionSuffix', {
                  percent: rec.recommendedQuotation.commissionRatePercent,
                })
              : ''}
          </p>
          <p style={{ whiteSpace: 'pre-wrap', margin: '0.4rem 0' }}>
            {rec.rationale}
          </p>
          {/*
            🔴 WALK FINDING L14 — THE ISSUING BRANCH IS STAMPED, AND IT WAS STORED AND NOT SHOWN.

            Owner decision 124 stamps the acting employee's branch on the record, and
            `RecommendationView` has carried `issuedFromBranch` since it was built — the api
            resolves the branch's name in BOTH scripts and the screen rendered neither. A stamp
            nobody can read is a stamp only a database query proves.

            ⛔ THE SAME COMPONENT the policy file and the RFQ file use, ⛔ not a third rendering of
            one fact: `IssuedFromBranch` already decides what to draw when the record carries no
            branch, which is a real state (an employee with no branch on their row).
          */}
          <IssuedFromBranch branch={rec.issuedFromBranch} />
          <dl style={{ margin: '0.4rem 0' }}>
            {RATIONALE_FACTOR_FIELDS.map(({ key }) => (
              <div key={key} style={{ marginBottom: '0.3rem' }}>
                <dt
                  style={{ fontWeight: 600, fontSize: '0.8rem', opacity: 0.7 }}
                >
                  {t(FACTOR_LABEL_KEY[key])}
                </dt>
                {/*
                  🔴 TWO STORED SHAPES — message 74 row 7k. A recommendation drafted before owner
                  decision 167 ruling 12 holds the broker's own SENTENCE here; one drafted after
                  holds a chosen reason and an optional note. ⛔ Nothing is migrated, because
                  mapping an old sentence onto one of the ready reasons would be inventing which
                  one the broker meant — so an old row reads as exactly what it says.

                  ⚠️ AND A CODE THE LIST NO LONGER CARRIES READS AS THE CODE, never as blank: a
                  recommendation recorded under a reason since reworded must not read as one with
                  no reason for that factor.
                */}
                <dd style={{ margin: 0 }}>
                  {factorReasonText(key, rec.rationaleFactors[key])}
                  {factorNoteText(rec.rationaleFactors[key]) ? (
                    <small style={factorNoteStyle}>
                      {factorNoteText(rec.rationaleFactors[key])}
                    </small>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>

          <p style={{ margin: '0.4rem 0' }}>
            {t('recApprovalLabel')}{' '}
            {!rec.approvalRequired
              ? t('recApprovalNotRequired')
              : rec.approvedByUserId
                ? t('recApprovalApproved')
                : t('recApprovalRequiredAwaiting')}
            {/*
              Part 4 step 5. The line reads "Approved" whether a second person agreed with the advice or
              the drafter approved her own, so without this it cannot distinguish them — on the advice the
              client acts on, which is where this product's professional-indemnity exposure sits.
            */}
            <CombinedDutyOnRecord
              act={rec.combinedDutyAct}
              testId={`combined-duty-recommendation-${rec.id}`}
            />
          </p>
          <p style={{ margin: '0.4rem 0' }}>
            {t('recCoiLabel')}{' '}
            {!rec.conflictOfInterestFlagged
              ? t('recCoiNone')
              : rec.conflictOfInterestDisclosure
                ? t('recCoiDisclosed')
                : t('recCoiFlagged', {
                    percent: rec.coiCommissionDiffPercent ?? '',
                  })}
          </p>

          {rec.blockedFromSend.length > 0 ? (
            <ul
              data-rec-blocked-list
              style={{ color: 'var(--danger-ink)', margin: '0.4rem 0' }}
            >
              {/*
                🔴 OWNER DECISION 178/180 — THE REASONS READ IN ARABIC NOW.
                This rendered `{b}` — the api's own ENGLISH sentence, one per bullet. ⚠️ And BOTH
                prose censuses missed it: `raw-server-text.py` because these ride a 200 BODY, and
                `server-prose-in-body.py`'s first version because a `.map(` into `<li>` is not a
                `.join(`. That gate counts both shapes now.
                ⛔ The MAP is total over a closed union, so a third blocker added on the api with no
                sentence here is a compile error rather than a blank bullet (decision 148).
              */}
              {rec.blockedFromSend.map((b) => (
                <li key={b}>{t(RECOMMENDATION_BLOCKER_LABEL_KEY[b])}</li>
              ))}
            </ul>
          ) : null}

          <div
            style={{
              display: 'flex',
              gap: '0.6rem',
              flexWrap: 'wrap',
              marginTop: '0.6rem',
            }}
          >
            {canApprove &&
            rec.approvalRequired &&
            !rec.approvedByUserId &&
            !rec.sentToClientAt &&
            !rec.discard ? (
              <>
                {/*
                  Part 4 — the officer who drafted the recommendation may approve it in an office that has
                  declared COMBINED, only by saying why. The approval exists because this recommendation is
                  above the client's target premium, so it is the case a second reader most wants explained.
                */}
                {needsDeclaration ? (
                  <CombinedDutyReasonField
                    id={rec.id}
                    value={dutyReason}
                    onChange={setDutyReason}
                  />
                ) : null}
                <button
                  type="button"
                  disabled={
                    busy ||
                    (needsDeclaration && combinedDutyTooShort(dutyReason))
                  }
                  style={{ ...buttonStyle, width: 'auto' }}
                  onClick={() =>
                    void run(() =>
                      approveRecommendation(
                        rec.id,
                        needsDeclaration ? dutyReason.trim() : undefined,
                      ),
                    )
                  }
                  /*
                   * 🔴 A HOOK FOR OWNER DECISION 220's ACT — row 4 of `docs/message-79-walk.md`.
                   * The control had none, and «اعتماد التنسيب» is a word a panel's own buttons can
                   * share; an act reaching for it by name cannot tell them apart.
                   */
                  data-testid={`recommendation-approve-${rec.id}`}
                >
                  {t('recApproveButton')}
                </button>
              </>
            ) : null}
            {/* SEND — `recommendation.send`, not `quotation.capture`. */}
            {canSend &&
            !rec.sentToClientAt &&
            rec.blockedFromSend.length === 0 &&
            !rec.discard ? (
              <button
                type="button"
                disabled={busy}
                style={{ ...buttonStyle, width: 'auto' }}
                onClick={() =>
                  void run(async () => {
                    await sendRecommendation(rec.id);
                    onOpportunityChanged();
                  })
                }
              >
                {t('recSendButton')}
              </button>
            ) : null}
            {rec.blockedFromSend.length === 0 ? (
              <button
                type="button"
                onClick={() => void downloadDocument(rec.id)}
                style={{ ...buttonStyle, width: 'auto' }}
              >
                {t('recDownloadReportButton')}
              </button>
            ) : null}
            <DiscardControl
              collection="recommendations"
              id={rec.id}
              canDiscard={canDiscard}
              // Sent to the client IS the commitment — after that the client decision records what happened
              // to it, and a different recommendation is a new one.
              discardable={!rec.discard && !rec.sentToClientAt}
              onDiscarded={load}
            />
          </div>
          <DiscardedNotice discard={rec.discard} />

          {/* The `isPlacement ||` half is GONE: it offered the disclosure to a holder of
               `quotation.capture`, which the route does not accept. */}
          {canDiscloseCoi &&
          rec.conflictOfInterestFlagged &&
          !rec.conflictOfInterestDisclosure &&
          !rec.sentToClientAt &&
          !rec.discard ? (
            /* 🔴 WALK 2 ROW 14 — and the twenty-character floor moves to `minLength`. */
            <ActForm
              labels={{ disclosureText: t('recCoiDisclosureLabel') }}
              onValidSubmit={() =>
                void run(() =>
                  discloseConflictOfInterest(rec.id, disclosureText.trim()),
                )
              }
              submitLabel={t('recRecordDisclosureButton')}
              busy={busy}
              style={{ ...quoteFieldStyle, marginTop: '0.8rem' }}
              submitTestId={`rec-record-disclosure-${rec.id}`}
            >
              <label htmlFor="rec-coi">{t('recCoiDisclosureLabel')}</label>
              <textarea
                id="rec-coi"
                name="disclosureText"
                required
                /*
                 * ⚠️ THE SAME FLOOR THE BUTTON HELD, declared where the browser can read it.
                 * `minlength` counts the raw value where the old check trimmed, so twenty spaces
                 * pass here and the SERVER refuses them — with its own sentence, which is the
                 * honest outcome rather than a second rule written in two places.
                 */
                minLength={20}
                value={disclosureText}
                rows={3}
                maxLength={8000}
                placeholder={t('recCoiDisclosurePlaceholder')}
                onChange={(e) => setDisclosureText(e.target.value)}
                aria-invalid={Boolean(fieldErrorsByName.disclosureText)}
                aria-describedby={
                  fieldErrorsByName.disclosureText ? 'rec-coi-error' : undefined
                }
              />
              {fieldErrorsByName.disclosureText ? (
                <FieldError id="rec-coi-error">
                  {fieldErrorsByName.disclosureText}
                </FieldError>
              ) : null}
            </ActForm>
          ) : null}

          {rec.conflictOfInterestDisclosure ? (
            <p
              style={{
                whiteSpace: 'pre-wrap',
                marginTop: '0.6rem',
                opacity: 0.8,
                fontSize: '0.9rem',
              }}
            >
              <strong>{t('recDisclosedLabel')}</strong>{' '}
              {rec.conflictOfInterestDisclosure.disclosureText}
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
