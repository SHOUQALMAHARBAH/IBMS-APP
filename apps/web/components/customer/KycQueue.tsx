'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Button } from '../ui/Button';
import { Form } from '../ui/Form';
import { Field, TextArea } from '../ui/Field';
import { SidePanel } from '../ui/SidePanel';
import { Note } from '../ui/Panels';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import { WorkflowHistoryLink } from '../ui/WorkflowHistoryLink';
import { KYC_STATUS_LABEL_KEY } from '../../lib/kyc/kyc-status-labels';
import {
  approveKyc,
  getScreeningHold,
  rejectKyc,
  runScreening,
  triggerEdd,
  type KycQueueRecord,
  type KycRecord,
  type ScreeningHoldCondition,
  type ScreeningHoldView,
} from '../../lib/kyc/kyc-api';
import { ActionStatus } from '../ui';
import { ListPage } from '../templates';
import { useAuth } from '../../lib/auth/auth-context';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { errorStyle } from '../auth/auth-form.styles';
import { smallButtonStyle } from '../lead/lead.styles';
/*
 * ⚠️ `queueCellStyle` AND `queueTableStyle` WENT WITH THE RAW `<table>` — `Pipeline` owns the
 * frame now. They are still exported from `customer.styles.ts` because `/customers/[id]`'s own
 * sub-tables read them; eslint named both here, which is the right way to find out.
 */
import { badgeStyle } from './customer.styles';
import { actionErrorText } from '../../lib/i18n/action-error';
import { holdReasonText } from '../../lib/module15/wording';

interface KycQueueProps {
  /*
   * 🔴 NULLABLE, BECAUSE `null` IS THE LOADING STATE AND `[]` IS «none». `Pipeline` renders
   * `labels.busy` for the first and the empty sentence for the second — so a page passing `[]`
   * for a queue that has not arrived told the reader THERE IS NOTHING TO WORK, which is a false
   * claim and the loading state the frontend directive requires, gone. The page knows which it
   * is; this prop has to be able to carry the difference.
   */
  items: KycQueueRecord[] | null;
  onItemChanged: (item: KycRecord) => void;
  /**
   * The page's own notes, above the queue.
   *
   * ⚠️ THE PAGE STILL OWNS THEM: the reduced-capability alert reads a permission and the load
   * refusal reads an error, and both are the PAGE's facts rather than the queue's. ⛔ This
   * component renders the TEMPLATE because its 260 lines of per-row logic live here — moving that
   * into a page to satisfy a layout would be the larger change — but it does not take over what
   * the page knows.
   */
  above?: ReactNode;
  /** The «only what needs work» filter. ⚠️ The page owns it and SENDS it to the api now — it
   *  is six of the eight stages, so it cannot be a `status`, and filtering a PAGE on the client
   *  shows fewer rows than the page claims. */
  filters?: ReactNode;
  /**
   * 🔴 WALK FINDING L11 — THE QUEUE PAGES, AND THESE WERE HARD-CODED TO ONE PAGE.
   *
   * They read `page: 0, pageSize: items.length, total: items.length` under the comment «ONE
   * PAGE, STATED: the queue route returns the array» — true when it was written, and the route
   * returns a page now. ⚠️ Left as they were, the pager would claim every file in the office
   * was on screen while the api sent twenty-five.
   */
  page?: number;
  pageSize?: number;
  total?: number;
  onPageChange?: (next: number) => void;
}

const STATUS_TONE: Record<
  KycRecord['status'],
  'neutral' | 'warn' | 'good' | 'bad'
> = {
  DRAFT: 'neutral',
  SUBMITTED: 'neutral',
  SCREENING: 'warn',
  EDD: 'warn',
  COMPLIANCE_REVIEW: 'warn',
  APPROVED: 'good',
  REJECTED: 'bad',
  PERIODIC_REVIEW_DUE: 'warn',
};

/*
 * ONE REASON IS DRAWN ONCE, by module 15's `holdReasonText` — worded from the condition AND the
 * figures the api sends with it (how many matches, how old the screening is). Module 3 had given
 * each condition a fixed sentence of its own in the same week; owner decision 235 (question 24)
 * kept module 15's and module 3's undrawn sentences left the dictionary and the register.
 */

const panelFormStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.9rem',
} as const;
const panelLineStyle = { margin: 0, fontWeight: 600 } as const;
const panelListStyle = { margin: 0, paddingInlineStart: '1.1rem' } as const;

const TYPE_LABEL_KEY: Record<'INDIVIDUAL' | 'CORPORATE', TranslationKey> = {
  INDIVIDUAL: 'customerTypeIndividual',
  CORPORATE: 'customerTypeCorporate',
};

export function KycQueue({
  items,
  onItemChanged,
  page,
  pageSize,
  total,
  onPageChange,
  above,
  filters,
}: KycQueueProps) {
  const { t } = useLanguage();
  // Part 4 — read here rather than taken as a prop: this component already renders its own controls from what
  // the caller passes, and threading the office's mode and the viewer's id through every caller of a shared
  // queue component is a wider change than reading the session the component is already inside.
  const { user } = useAuth();
  const [busyId, setBusyId] = useState<string | null>(null);
  /* Walk finding Q2 — the id of the file whose approval is being confirmed, or `null`. */
  const [confirmingApproval, setConfirmingApproval] = useState<string | null>(
    null,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  // What the act DID, per row. Her words about this screen: «الموظف رح يشعر
  // بالضياع لأن فش اشي بيظهر اله ولا كأنه عمل اشي». The act already ran and
  // already reloaded the row — what was missing is a sentence saying so, and
  // a status cell three columns away changing is not that sentence.
  const [outcomes, setOutcomes] = useState<Record<string, string>>({});
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});
  /*
   * MODULE 12 leftovers (owner decision 235) — THE TWO BOXES ARE IN A SIDE PANEL, AS EVERY OTHER
   * ACT. Accepting a hold and refusing a file were a bare `<textarea>` and a bare `<input>` in
   * the row: drawn by the browser, in the browser's own font and border, between two buttons.
   * Each is a panel now — one at a time, for the whole queue, outside the list (the same reason
   * the confirmation dialog below is one and not one per row).
   */
  const [panel, setPanel] = useState<{
    kind: 'accept-hold' | 'reject';
    id: string;
  } | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);

  // Part B §17 — the screening hold, per decidable row.
  //
  // Fetched rather than derived from the row: the hold depends on
  // ScreeningResult attempt outcomes and on the match review queue, neither of
  // which the queue payload carries. A row whose hold has not loaded yet is
  // treated as HELD (the approve button stays disabled) — the opposite default
  // would let a mis-timed render offer the one action this whole feature
  // exists to gate.
  const [holds, setHolds] = useState<Record<string, ScreeningHoldView>>({});
  const [holdReason, setHoldReason] = useState<Record<string, string>>({});
  // Part 4 — the combined-duty reason, keyed by record like `holdReason` above it.
  const [dutyReason, setDutyReason] = useState<Record<string, string>>({});

  const decidableIds = (items ?? [])
    .filter(
      (item) =>
        (item.status === 'SCREENING' && !item.isEdd) || item.status === 'EDD',
    )
    .map((item) => item.id)
    .join(',');

  const loadHolds = useCallback(async () => {
    const ids = decidableIds ? decidableIds.split(',') : [];
    if (ids.length === 0) return;
    const loaded = await Promise.all(
      ids.map(async (id) => {
        try {
          return [id, await getScreeningHold(id)] as const;
        } catch {
          // A hold that cannot be read is not a hold that is absent. Leaving
          // it unset keeps the row disabled, which is the safe direction.
          return [id, null] as const;
        }
      }),
    );
    setHolds((prev) => {
      const next = { ...prev };
      for (const [id, view] of loaded) if (view) next[id] = view;
      return next;
    });
  }, [decidableIds]);

  useEffect(() => {
    // Async IIFE, not a bare `void loadHolds()`: the repo's
    // `react-hooks/set-state-in-effect` rule reads the direct call as a
    // synchronous setState in an effect. Same shape as `kyc-queue/page.tsx`.
    void (async () => {
      await loadHolds();
    })();
  }, [loadHolds]);

  /** A panel's act: its refusal is said INSIDE the panel, and the panel closes only on success. */
  async function runFromPanel(id: string, action: () => Promise<KycRecord>) {
    setPanelError(null);
    const refusal = await run(id, action, { quietly: true });
    if (refusal === null) setPanel(null);
    else setPanelError(refusal);
  }

  /** Answers `null` when the act went through, and the sentence of its refusal otherwise. */
  async function run(
    id: string,
    action: () => Promise<KycRecord>,
    options: { quietly?: boolean } = {},
  ): Promise<string | null> {
    setBusyId(id);
    setErrors((prev) => ({ ...prev, [id]: '' }));
    setOutcomes((prev) => ({ ...prev, [id]: '' }));
    try {
      const updated = await action();
      onItemChanged(updated);
      // Composed from two strings already on this screen — the column heading
      // and the status badge's own label — so the outcome names the state the
      // record is NOW in and not one word of it is newly written.
      setOutcomes((prev) => ({
        ...prev,
        [id]: `${t('commonStatus')}: ${t(KYC_STATUS_LABEL_KEY[updated.status])}`,
      }));
      // The hold can move as a side effect of the action (an approval records
      // a release; a re-screen changes the attempt outcome), so re-read it
      // rather than leaving a stale evaluation on screen.
      await loadHolds();
      return null;
    } catch (err) {
      const message = actionErrorText(err, t, 'kycQueueActionFailed');
      // A panel shows its own refusal; the row's line is for an act pressed in the row.
      if (!options.quietly) setErrors((prev) => ({ ...prev, [id]: message }));
      return message;
    } finally {
      setBusyId(null);
    }
  }

  const panelRow =
    panel === null ? undefined : (items ?? []).find((r) => r.id === panel.id);

  /*
   * The duty question, asked at the moment the write goes out — with the SAME helper and the
   * same arguments the row asks it with (see the confirmation dialog's own paragraph).
   */
  function needsDutyFor(id: string): boolean {
    const row = (items ?? []).find((r) => r.id === id);
    return (
      row !== undefined &&
      needsCombinedDutyDeclaration({
        mode: user?.dutySegregationMode,
        makerUserId: row.createdByUserId,
        currentUserId: user?.id ?? '',
        alreadyDecided: false,
      })
    );
  }

  /*
   * 🔴 THE EARLY RETURN FOR AN EMPTY LIST IS GONE, AND IT WAS A REAL DEFECT — found by the
   * FULL suite, not by this screen's own spec.
   *
   * It returned the «nothing needs work» sentence BEFORE rendering `ListPage`, so the page's
   * `above` went with it — and `above` is where the load refusal and the reduced-capability
   * alert live. On a 403 the page sets `loadError`, passes `items={[]}`, and this branch then
   * told the reader THE QUEUE IS EMPTY: an empty state standing in for a refusal, which is
   * the four-states defect, and a FALSE claim about the office besides.
   *
   * ⟶ `ListPage` renders the empty sentence itself through `labels.empty`, which is what
   * that slot is for — so the notes above the queue survive an empty one.
   */

  return (
    <>
      <ListPage
        title={t('kycQueuePageHeading')}
        description={t('kycQueuePageIntro')}
        /*
         * ⛔ NO CREATE BUTTON: a KYC file is opened by the customer-onboarding wizard, so there is no
         * «+ new KYC» act on this queue to name.
         */
        createAction={null}
        above={above}
        list={{
          testId: 'kyc-queue',
          /*
           * ⛔ NO STAGES, which is a measurement rather than an omission. A KYC file's status really
           * is a path — SUBMITTED → SCREENING → EDD → APPROVED — but this screen holds the WHOLE
           * queue and the api takes no status filter, so a strip would promise a switch nothing
           * answers. The status is a column, and the «only what needs work» filter is the one
           * narrowing this screen really does.
           */
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [t('commonStatus'), t('commonActions')],
          rows:
            items === null
              ? null
              : items.map((item) => {
                  const isBusy = busyId === item.id;
                  const hold = holds[item.id];
                  /*
                   * Part 4 — computed once here, like the other eleven approve controls: the field and the
                   * button must agree, and two copies of the same condition are two places for them to
                   * stop agreeing.
                   */
                  const needsDuty = needsCombinedDutyDeclaration({
                    mode: user?.dutySegregationMode,
                    makerUserId: item.createdByUserId,
                    currentUserId: user?.id ?? '',
                    alreadyDecided: false,
                  });
                  return {
                    id: item.id,
                    name: item.customer.legalName,
                    /*
                     * 🔴 THE CUSTOMER'S TYPE IS THE QUIET LINE, AND IT IS NO LONGER FADED. It was
                     * `opacity: 0.7` under the name — on a KYC queue, the line saying whether this is a
                     * natural person or a company, which is what decides half the checks. `PipelineRow.meta`
                     * renders it at the declared `--ink-secondary`, which a contrast check can see.
                     */
                    meta: t(TYPE_LABEL_KEY[item.customer.customerType]),
                    cells: [
                      <span key="status">
                        <span style={badgeStyle(STATUS_TONE[item.status])}>
                          {t(KYC_STATUS_LABEL_KEY[item.status])}
                        </span>
                        {item.isEdd ? (
                          <div
                            style={{
                              fontSize: '0.75rem',
                              marginTop: '0.25rem',
                            }}
                          >
                            {t('kycQueueHighRiskResult')}
                          </div>
                        ) : null}
                        {/* Part 4 step 5 — in the STATUS cell, because an APPROVED KYC file is the state a
                    reader is judging here and `createdByUserId` equalling `approvedByUserId` is
                    visible only to somebody comparing two uuids. Shared renderer. */}
                        <CombinedDutyOnRecord
                          act={item.combinedDutyAct}
                          testId={`combined-duty-kyc-${item.id}`}
                        />
                      </span>,
                      <span key="actions">
                        {/* Owner decision 41 — this KYC file's state history, without a pasted uuid. The
                    link is to the RECORD, not the customer: `KYCRecord` is the workflow entity.
                    Renders nothing without `workflow-history.read`. */}
                        <div style={{ marginBottom: '0.4rem' }}>
                          <WorkflowHistoryLink
                            entityType="KYCRecord"
                            entityId={item.id}
                          />
                        </div>
                        {item.status === 'DRAFT' ? (
                          <span data-kyc-not-sent="">{t('m3KycNotSent')}</span>
                        ) : null}
                        {item.status === 'SUBMITTED' ? (
                          <button
                            type="button"
                            style={smallButtonStyle}
                            disabled={isBusy}
                            onClick={() =>
                              void run(item.id, () => runScreening(item.id))
                            }
                          >
                            {t('kycQueueRunScreeningButton')}
                          </button>
                        ) : null}
                        {item.status === 'SCREENING' && item.isEdd ? (
                          <button
                            type="button"
                            style={smallButtonStyle}
                            disabled={isBusy}
                            onClick={() =>
                              void run(item.id, () => triggerEdd(item.id))
                            }
                          >
                            {t('kycQueueEnterEddButton')}
                          </button>
                        ) : null}
                        {(item.status === 'SCREENING' && !item.isEdd) ||
                        item.status === 'EDD' ? (
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '0.4rem',
                              alignItems: 'flex-start',
                            }}
                          >
                            {hold === undefined ? (
                              <p
                                style={{
                                  fontSize: '0.75rem',
                                  opacity: 0.7,
                                  margin: 0,
                                }}
                              >
                                {t('kycHoldLoading')}
                              </p>
                            ) : null}
                            {hold && hold.level !== 'NO_HOLD' ? (
                              <div
                                data-testid={`kyc-hold-${item.id}`}
                                data-hold-level={hold.level}
                                role={
                                  hold.level === 'BLOCKED' ? 'alert' : undefined
                                }
                                style={{
                                  ...badgeStyle(
                                    hold.level === 'BLOCKED' ? 'bad' : 'warn',
                                  ),
                                  display: 'block',
                                  fontSize: '0.75rem',
                                  padding: '0.35rem 0.5rem',
                                }}
                              >
                                <strong>
                                  {hold.level === 'BLOCKED'
                                    ? t('kycHoldBlocked')
                                    : t('kycHoldReviewRequired')}
                                </strong>
                                <ul
                                  style={{
                                    margin: '0.3rem 0 0',
                                    paddingInlineStart: '1rem',
                                  }}
                                >
                                  {/*
                            MODULE 15 item 11 (owner decision 157 ruling 12) — this printed the
                            api's ENGLISH `detail`. The sentence is worded here from the
                            condition, its variant and its params; the English stays only as
                            the line's `title`, for whoever compares it with the audit trail.
                          */}
                                  {hold.reasons.map((reason) => (
                                    <li
                                      key={reason.condition}
                                      data-hold-condition={reason.condition}
                                      title={reason.detail}
                                    >
                                      {holdReasonText(t, reason)}
                                    </li>
                                  ))}
                                </ul>
                                {hold.level === 'BLOCKED' ? (
                                  <p style={{ margin: '0.3rem 0 0' }}>
                                    {t('kycHoldBlockedExplainer')}
                                  </p>
                                ) : null}
                              </div>
                            ) : null}
                            {/* DEFECT 4 of `docs/kyc-path.md`. `NO_HOLD` rendered NOTHING, so a clean result
                        was inferred from two absences — no badge, and a status that had moved on.
                        Saying it is honest rather than merely kinder, and the chain is worth knowing
                        because it is what makes the sentence safe: the built-in provider returns
                        `UNABLE_TO_SCREEN` on an empty table — never `NO_MATCH`, with its own comment
                        that "answering NO_MATCH from an empty table is false assurance" — and that
                        outcome raises `UNRESOLVED_SCREENING`, which is `REVIEW_REQUIRED`. So `NO_HOLD`
                        cannot occur against an empty list, and the hold config says as much in its own
                        words: "screening ran against a populated source and found nothing."
                        Without that chain this sentence would be the forbidden claim. */}
                            {hold?.level === 'NO_HOLD' ? (
                              <p
                                data-testid={`kyc-no-hold-${item.id}`}
                                style={{
                                  fontSize: '0.75rem',
                                  opacity: 0.8,
                                  margin: 0,
                                }}
                              >
                                {t('kycHoldNoMatches')}
                              </p>
                            ) : null}
                            {hold?.configurationProblems.length ? (
                              <p
                                role="alert"
                                style={{
                                  ...errorStyle,
                                  fontSize: '0.7rem',
                                  margin: 0,
                                }}
                              >
                                {t('m3HoldConfig')}
                              </p>
                            ) : null}
                            {/*
                      Part 4 — the officer who captured the file may approve it in an office that has declared
                      COMBINED, only by saying why. Two reasons can be asked for on this one control and they
                      are different things: a screening-hold acceptance says why a sanctions finding is not
                      disqualifying, this says why one person is doing both halves.
                    */}
                            {needsDuty ? (
                              <CombinedDutyReasonField
                                id={item.id}
                                value={dutyReason[item.id] ?? ''}
                                onChange={(next) =>
                                  setDutyReason((prev) => ({
                                    ...prev,
                                    [item.id]: next,
                                  }))
                                }
                              />
                            ) : null}
                            {/*
                      🔴 WALK 2 ROW 14 — «زرّ معطَّل بشكل زرّ شغّال، وبلا سبب».
                      This was a RAW `<button>`, which paints no inert shape, carrying FOUR
                      conditions and saying none of them — on the act that lets an office trade
                      with a customer.

                      ⛔ IT IS NOT AN `ActForm`, and the reason is the act: approving goes through
                      a CONFIRM DIALOG (walk finding Q2), so the press opens a question rather than
                      submitting a form. ⟶ It keeps `disabled` and SAYS WHICH of the four, which is
                      the half of her rule that covers «another reason».

                      ⛔ NO ARABIC IS WRITTEN: `kycHoldBlockedExplainer`, `kycHoldReasonLabel` and
                      `combinedDutyReasonHint` are this screen's own shipped sentences for exactly
                      these three states, already rendered above the button.
                    */}
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={
                                isBusy ||
                                hold === undefined ||
                                hold.level === 'BLOCKED' ||
                                (needsDuty &&
                                  combinedDutyTooShort(
                                    dutyReason[item.id] ?? '',
                                  ))
                              }
                              disabledReason={
                                hold === undefined
                                  ? t('commonLoading')
                                  : hold.level === 'BLOCKED'
                                    ? t('kycHoldBlockedExplainer')
                                    : needsDuty &&
                                        combinedDutyTooShort(
                                          dutyReason[item.id] ?? '',
                                        )
                                      ? t('combinedDutyReasonHint')
                                      : undefined
                              }
                              /*
                               * 🔴 WALK FINDING Q2 — APPROVAL ASKS TO CONFIRM.
                               *
                               * Approving a KYC file is the act that lets an office trade with a
                               * customer, and it fired on one click from a dense queue row sitting
                               * between a hold-reason box and a reject box. ⚠️ There is no undo: the
                               * decision is recorded with its actor, and a file approved by mistake has
                               * to be rejected afterwards, which is a different fact about the customer
                               * from «never approved».
                               *
                               * ⛔ NO NEW WORDS. The dialog carries `commonConfirmHeading`,
                               * `commonIrreversible`, `commonCancel` and this screen's own
                               * `kycQueueApproveButton` — the shape `/privacy-notices` and
                               * `/employees/[id]` already use.
                               */
                              /*
                               * Module 12 leftovers — a file under «يلزم قبول مكتوب» opens the panel
                               * that asks for that acceptance, and the panel's own button approves. Its
                               * empty box is refused by the form, in words, with focus on it; the
                               * button here no longer goes inert over a box the reader has to find.
                               */
                              onClick={() => {
                                if (hold?.level === 'REVIEW_REQUIRED') {
                                  setPanelError(null);
                                  setPanel({
                                    kind: 'accept-hold',
                                    id: item.id,
                                  });
                                } else setConfirmingApproval(item.id);
                              }}
                              /*
                               * 🔴 A HOOK ON THE ROW'S OWN BUTTON — OWNER DECISION 220's ACT NEEDED IT.
                               *
                               * The confirmation dialog carried `kyc-approve-confirm` and this trigger
                               * carried nothing, so a live act could only reach it by its WORD — and the
                               * dialog's confirm button carries the same word (`kycQueueApproveButton` is
                               * both), which is two controls answering to one name. ⚠️
                               * `check:live-locator-exists` could not see the gap either: it matched the
                               * prefix against the dialog's id and reported the locator as existing.
                               */
                              data-testid={`kyc-approve-${item.id}`}
                            >
                              {t('kycQueueApproveButton')}
                            </Button>
                            {/*
                      Module 12 leftovers — refusing opens its panel: one box, required, and the
                      panel's own button refuses. (It was an `ActForm` over a bare `<input>`.)
                    */}
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={isBusy}
                              onClick={() => {
                                setPanelError(null);
                                setPanel({ kind: 'reject', id: item.id });
                              }}
                              data-testid={`kyc-reject-${item.id}`}
                            >
                              {t('kycQueueRejectButton')}
                            </Button>
                          </div>
                        ) : null}
                        <ActionStatus
                          pending={isBusy ? t('commonWorking') : undefined}
                          outcome={outcomes[item.id] || undefined}
                          error={errors[item.id] || undefined}
                          testId={`kyc-queue-${item.id}`}
                          style={{ fontSize: '0.75rem', marginTop: '0.4rem' }}
                        />
                      </span>,
                    ],
                  };
                }),
          /* Walk finding L11 — the api's own window, so the range line and the rows agree.
           ⚠️ The fallbacks keep a caller that does not page behaving exactly as before. */
          page: page ?? 0,
          pageSize: pageSize || (items?.length ?? 0),
          total: total ?? items?.length ?? 0,
          onPageChange: onPageChange ?? (() => undefined),
          filters,
          labels: {
            name: t('kycQueueColumnCustomer'),
            empty: t('kycQueueEmpty'),
            stripLabel: t('kycQueuePageHeading'),
            terminalStripLabel: t('kycQueuePageHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
        }}
      />
      {/*
      🔴 WALK FINDING Q2 — ONE DIALOG FOR THE WHOLE QUEUE, not one per row.
      ⚠️ A dialog rendered inside the row map would mount one per file, each with its own
      Escape listener and focus trap — the stacked-panel defect walk 22 already paid for.
      ⛔ It is CONTROLLED and lives outside the list, so a row disappearing under a filter
      cannot leave a confirmation hanging over nothing.
    */}
      {/*
      MODULE 12 leftovers (decision 235) — the two boxes of this queue, each in the side panel.
      ⛔ The refusal of a panel's act is said in the panel (`error=`), which stays open with what
      was typed; it closes when the act went through, and the row then says what the act did.
    */}
      <SidePanel
        open={panel !== null && panel.kind === 'accept-hold'}
        heading={t('kycHoldReasonLabel')}
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        testId="kyc-hold-accept-panel"
        error={panelError}
      >
        {panel !== null && panel.kind === 'accept-hold' ? (
          <Form
            labels={{ screeningHoldReason: t('kycHoldReasonLabel') }}
            style={panelFormStyle}
            onValidSubmit={() => {
              const id = panel.id;
              void runFromPanel(id, () =>
                approveKyc(
                  id,
                  undefined,
                  holdReason[id]?.trim() || undefined,
                  needsDutyFor(id) ? dutyReason[id]?.trim() : undefined,
                ),
              );
            }}
          >
            <p style={panelLineStyle}>
              <bdi>{panelRow?.customer.legalName}</bdi>
            </p>
            <strong>{t('kycHoldReviewRequired')}</strong>
            <ul style={panelListStyle}>
              {(holds[panel.id]?.reasons ?? []).map((reason) => (
                <li key={reason.condition} title={reason.detail}>
                  {holdReasonText(t, reason)}
                </li>
              ))}
            </ul>
            <Field
              label={t('kycHoldReasonLabel')}
              name="screeningHoldReason"
              hint={t('kycHoldReasonPlaceholder')}
              required
            >
              {(props) => (
                <TextArea
                  {...props}
                  name="screeningHoldReason"
                  dir="auto"
                  rows={4}
                  required
                  maxLength={2000}
                  value={holdReason[panel.id] ?? ''}
                  onChange={(e) =>
                    setHoldReason((prev) => ({
                      ...prev,
                      [panel.id]: e.target.value,
                    }))
                  }
                  data-testid={`kyc-hold-reason-${panel.id}`}
                />
              )}
            </Field>
            <Note tone="warning">{t('commonIrreversible')}</Note>
            <div>
              <Button
                type="submit"
                variant="primary"
                loading={busyId === panel.id}
                data-testid="kyc-hold-accept-submit"
              >
                {t('kycQueueApproveButton')}
              </Button>
            </div>
          </Form>
        ) : null}
      </SidePanel>
      <SidePanel
        open={panel !== null && panel.kind === 'reject'}
        heading={t('kycQueueRejectButton')}
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        testId="kyc-reject-panel"
        error={panelError}
      >
        {panel !== null && panel.kind === 'reject' ? (
          <Form
            labels={{ rejectReason: t('kycQueueRejectReasonPlaceholder') }}
            style={panelFormStyle}
            onValidSubmit={() => {
              const id = panel.id;
              void runFromPanel(id, () =>
                rejectKyc(id, (rejectReason[id] ?? '').trim()),
              );
            }}
          >
            <p style={panelLineStyle}>
              <bdi>{panelRow?.customer.legalName}</bdi>
            </p>
            <Field
              label={t('kycQueueRejectReasonPlaceholder')}
              name="rejectReason"
              required
            >
              {(props) => (
                <TextArea
                  {...props}
                  name="rejectReason"
                  dir="auto"
                  rows={4}
                  required
                  maxLength={2000}
                  value={rejectReason[panel.id] ?? ''}
                  onChange={(e) =>
                    setRejectReason((prev) => ({
                      ...prev,
                      [panel.id]: e.target.value,
                    }))
                  }
                  data-testid={`kyc-reject-reason-${panel.id}`}
                />
              )}
            </Field>
            <div>
              <Button
                type="submit"
                variant="primary"
                loading={busyId === panel.id}
                data-testid="kyc-reject-submit"
              >
                {t('kycQueueRejectButton')}
              </Button>
            </div>
          </Form>
        ) : null}
      </SidePanel>
      <ConfirmDialog
        open={confirmingApproval !== null}
        heading={t('commonConfirmHeading')}
        body={t('kycQueueApproveButton')}
        irreversibleNote={t('commonIrreversible')}
        confirmLabel={t('kycQueueApproveButton')}
        cancelLabel={t('commonCancel')}
        tone="primary"
        busy={busyId !== null}
        testId="kyc-approve-confirm"
        onCancel={() => setConfirmingApproval(null)}
        onConfirm={() => {
          const id = confirmingApproval;
          setConfirmingApproval(null);
          if (!id) return;
          /*
           * ⚠️ THE DUTY QUESTION IS ASKED AGAIN HERE, with the SAME helper and the same
           * arguments the row asked it with. ⛔ Not captured into the dialog's state when it
           * opened: `dutySegregationMode` is read off the signed-in reader and the answer must be
           * the one that holds at the moment the write goes out, not the one that held when a
           * dialog appeared.
           */
          const duty = needsDutyFor(id);
          void run(id, () =>
            approveKyc(
              id,
              undefined,
              holdReason[id]?.trim() || undefined,
              duty ? dutyReason[id]?.trim() : undefined,
            ),
          );
        }}
      />
    </>
  );
}
