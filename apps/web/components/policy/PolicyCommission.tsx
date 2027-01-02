'use client';

import { ApprovalStages } from '../approvals/ApprovalStages';
import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import {
  approveCommissionOverride,
  calculateCommission,
  listCommissionEntriesForPolicy,
  raiseCommissionOverride,
  type CommissionEntry,
  type CommissionEntryStatus,
} from '../../lib/commission/commission-api';
import { COMMISSION_READS } from '../../lib/commission/commission-ledger-api';
import { textIsolate } from '../../lib/i18n/bidi';
import { formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { NoteField, PanelSubmit } from '../employee/staff-form';
import { useMoneyAct } from '../finance/money-act';
import {
  MoneyFacts,
  MoneyLoadFailed,
  useMoneyData,
} from '../finance/money-list';
import {
  Button,
  ErrorState,
  Field,
  Form,
  SidePanel,
  SkeletonList,
  TextInput,
} from '../ui';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';
import { SharedCommissionCard } from '../partner-share/SharedCommissionCard';
import { CustomerFeeCard } from './CustomerFeeCard';

/**
 * TOTAL over the three statuses that exist, and NO new Arabic was written for it.
 * Fixed 2026-11-06 (module 0-c batch 6).
 *
 * This was `Record<string, TranslationKey>` over four keys with a `?? 'commissionStatusDraft'`
 * fallback at the call site. Measured against `COMMISSION_ENTRY_STATUSES` in the api, the real set
 * is `outstanding | paid | reversed` — so `calculated` and `approved` were entries for states that
 * CANNOT OCCUR, `reversed` was missing, and `outstanding` pointed at «مسوَّدة» / "Draft". Two of
 * three real statuses therefore rendered as a draft: an entry that is posted but not collected,
 * and one that has been fully clawed back.
 *
 * `Record<CommissionEntryStatus, …>` makes it total, so a fourth status cannot be added to the web
 * union without deciding its word — and the `??` fallback is DELETED rather than left unreachable,
 * the treatment `PROVIDER_CAPABILITY_LABEL_KEY` got for the same reason: a fall-through that can no
 * longer fire is a place for the next drift to hide.
 *
 * ## BOTH REPLACEMENT WORDS ALREADY SHIP, AND NEITHER WAS CHOSEN ON TASTE
 *
 *  - `reversed` → **`frReversed` («المستردّة»), BY OWNER DECISION of 2026-11-07.**
 *
 *    Batch 6 pointed this at `commissionReversedLabel` («معكوسة») on the reasoning that one card
 *    must not use two words for one fact — the amount row said «معكوسة» while the status row said
 *    «مسوَّدة». That reasoning was right about the constraint and could not settle WHICH word,
 *    because the system shipped two Arabic words for a reversed commission: «معكوسة» here and
 *    «المستردّة» on `/financial-report`'s commission roll-up. Batch 6 reported it as the owner's to
 *    decide, and she has: **«المستردّة» wins everywhere.**
 *
 *    So both uses on this card now point at `frReversed`, and `commissionReversedLabel` is
 *    WITHDRAWN in both languages — one home for one fact, rather than two keys agreeing by
 *    convention. The English is unchanged: both keys already read `Reversed`.
 *  - `outstanding` → `frOutstanding` («المستحقة»), which is the column heading of the COMMISSION
 *    roll-up on `/financial-report` (`frEarned` / `frPaid` / `frOutstanding` / `frReversed` over
 *    `data.commission.byInsurer`). Same subject and same state, so this is a pointer at the word
 *    the product already uses for outstanding commission — chosen by provenance rather than by
 *    grammar, which matters because the near-miss candidates (`caColOutstanding`,
 *    `iaColOutstanding`) are the MASCULINE «المستحق» for a different subject.
 *
 * **THAT QUESTION IS NOW CLOSED. It read, until 2026-11-07:** *"ONE THING IS THE OWNER'S AND IS NOT
 * DECIDED HERE: there are now two shipping Arabic words for a reversed commission … Reported, not
 * unified: unifying them means retiring one of her strings."* She decided, and retiring one of her
 * strings is exactly what the decision does — «معكوسة» is withdrawn and «المستردّة» is the word
 * everywhere. Kept as a record rather than deleted, because the reason the batch stopped is the
 * reason it was right to stop.
 *
 * `commissionStatusDraft`, `commissionStatusCalculated` and `commissionStatusApproved` are
 * WITHDRAWN in both languages with this change — measured, their only consumers were this map and
 * the deleted fallback, and all three name states a `CommissionLedgerEntry` can never be in.
 */
const COMMISSION_STATUS_LABEL_KEY: Record<
  CommissionEntryStatus,
  TranslationKey
> = {
  outstanding: 'frOutstanding',
  paid: 'financeBillingStatusPaid',
  reversed: 'frReversed',
};

/**
 * MODULE 9 — THE COMMISSION OF ONE POLICY: what was computed, a manual override by two people, and a fee
 * from the customer beside it. Drawn on the opportunity and on the invoice, because finance raises the
 * override and may open neither the opportunities nor the policies. What the insurer owes of it, and when,
 * is in the ledger.
 */
export function PolicyCommission({
  policyId,
  canCalculate,
  canApproveOverride,
}: {
  policyId: string;
  canCalculate: boolean;
  /** The second person; ⛔ never the one who raised it, unless the office declared combined duties. */
  canApproveOverride: boolean;
}) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const [raising, setRaising] = useState(false);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [declaration, setDeclaration] = useState('');
  const act = useMoneyAct('commissionCreateError');
  const fetcher = useCallback(
    async (): Promise<CommissionEntry | 'none'> =>
      (await listCommissionEntriesForPolicy(policyId))[0] ?? 'none',
    [policyId],
  );
  const { data, failed, reload } = useMoneyData(fetcher, 'commissionLoadError');
  const money = (value: string | null) => formatMoney(value, language);

  if (failed && data === null)
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  if (data === null)
    return <SkeletonList rows={3} label={t('commonLoading')} />;

  const entry = data === 'none' ? null : data;
  const needs =
    entry !== null &&
    needsCombinedDutyDeclaration({
      mode: user?.dutySegregationMode,
      makerUserId: entry.overrideRequestedByUserId,
      currentUserId: user?.id ?? '',
      alreadyDecided: entry.overrideApprovedByUserId != null,
    });

  return (
    <div style={cfStackStyle} data-testid="policy-commission">
      <section style={cfCardStyle}>
        <h3 style={cfHeadingStyle}>{t('m9cPolicyTitle')}</h3>
        {act.error && !raising ? <ErrorState title={act.error} /> : null}
        {entry === null ? (
          <>
            <p style={cfQuietStyle}>{t('commissionIntro')}</p>
            <p style={cfLineStyle}>{t('commissionNoneYet')}</p>
            {canCalculate ? (
              <div>
                <Button
                  variant="primary"
                  loading={act.busy}
                  onClick={() =>
                    void act.run(async () => {
                      await calculateCommission(policyId);
                      await reload();
                    })
                  }
                  data-testid="commission-calculate"
                >
                  {t('commissionCalculateButton')}
                </Button>
              </div>
            ) : null}
          </>
        ) : (
          <>
            <MoneyFacts
              facts={[
                {
                  term: t('commissionCalculatedLabel'),
                  value: money(entry.amount),
                  key: 'calculated',
                },
                {
                  term: t('m9cTax'),
                  value: money(entry.vatAmount),
                  key: 'tax',
                },
                {
                  term: t('polCommGrossInclVat'),
                  value: money(entry.grossAmount),
                  key: 'gross',
                },
                entry.isManualOverride
                  ? {
                      term: t('polCommManualOverride'),
                      value: (
                        <>
                          {money(entry.overrideAmount)}{' '}
                          {t(
                            entry.overridePending
                              ? 'polCommOverridePendingApproval'
                              : 'polCommOverrideApproved',
                          )}
                        </>
                      ),
                      key: 'override',
                    }
                  : null,
                entry.isManualOverride && entry.overrideReason
                  ? {
                      term: t('endorsementCancellationReasonLabel'),
                      value: <bdi>{entry.overrideReason}</bdi>,
                      key: 'override-reason',
                    }
                  : null,
                {
                  term: t('m9cPolicyCounts'),
                  value: <strong>{money(entry.effectiveAmount)}</strong>,
                  key: 'effective',
                },
                Number(entry.reversedAmount ?? 0) > 0
                  ? {
                      term: t('frReversed'),
                      value: money(entry.reversedAmount),
                      key: 'reversed',
                    }
                  : null,
                {
                  term: t('commissionStatusLabel'),
                  value: t(COMMISSION_STATUS_LABEL_KEY[entry.status]),
                  key: 'status',
                },
                entry.status === 'paid'
                  ? {
                      term: t('m9cReceived'),
                      value: [
                        money(entry.paidAmount),
                        entry.paymentReference
                          ? textIsolate(entry.paymentReference)
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · '),
                      key: 'paid',
                    }
                  : null,
              ]}
            />
            {/* Who both requested and approved it, where one person did. */}
            {entry.isManualOverride ? (
              <CombinedDutyOnRecord
                act={entry.combinedDutyAct}
                testId={`combined-duty-commission-${entry.id}`}
              />
            ) : null}
            {entry.overridePending ? (
              <ApprovalStages entityId={entry.id} />
            ) : null}
            {entry.overridePending && canApproveOverride ? (
              <div style={cfStackStyle}>
                {needs ? (
                  <CombinedDutyReasonField
                    id={entry.id}
                    value={declaration}
                    onChange={setDeclaration}
                  />
                ) : null}
                <div>
                  <Button
                    variant="primary"
                    loading={act.busy}
                    disabled={needs && combinedDutyTooShort(declaration)}
                    onClick={() =>
                      void act.run(async () => {
                        await approveCommissionOverride(
                          entry.id,
                          needs ? declaration.trim() : undefined,
                        );
                        setDeclaration('');
                        await reload();
                      })
                    }
                    data-testid="commission-override-approve"
                  >
                    {t('commissionApproveButton')}
                  </Button>
                </div>
              </div>
            ) : null}
            <div style={cfRowStyle}>
              {entry.status === 'outstanding' &&
              entry.overrideApprovedByUserId === null &&
              hasPermission(user, 'commission-override.raise') ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    act.start();
                    setRaising(true);
                  }}
                  data-testid="commission-override-open"
                >
                  {t('commissionRaiseOverrideButton')}
                </Button>
              ) : null}
              {COMMISSION_READS.some((code) => hasPermission(user, code)) ? (
                <Link href="/commission?tab=ledger">
                  {t('m9cPolicyOpenLedger')}
                </Link>
              ) : null}
            </div>
          </>
        )}
      </section>
      <CustomerFeeCard policyId={policyId} />
      <SharedCommissionCard policyId={policyId} />
      <SidePanel
        open={raising && entry !== null}
        heading={t('commissionRaiseOverrideButton')}
        closeLabel={t('commonClose')}
        onClose={() => setRaising(false)}
        error={raising ? act.error : null}
        testId="commission-override-panel"
      >
        {raising && entry ? (
          <Form
            labels={{
              overrideAmount: t('polCommOverrideAmount'),
              reason: t('polCommOverrideReason'),
            }}
            style={cfFormStyle}
            onValidSubmit={() =>
              void act.run(async () => {
                await raiseCommissionOverride(entry.id, {
                  overrideAmount: amount.trim(),
                  reason: reason.trim(),
                });
                setAmount('');
                setReason('');
                setRaising(false);
                await reload();
              })
            }
          >
            <Field
              label={t('polCommOverrideAmount')}
              name="overrideAmount"
              required
            >
              {(props) => (
                <TextInput
                  {...props}
                  name="overrideAmount"
                  required
                  inputMode="decimal"
                  dir="ltr"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  data-testid="commission-override-amount"
                />
              )}
            </Field>
            <NoteField
              label={t('polCommOverrideReason')}
              name="reason"
              required
              minLength={10}
              value={reason}
              onChange={setReason}
              testId="commission-override-reason"
            />
            <PanelSubmit
              label={t('commissionRaiseOverrideButton')}
              busy={act.busy}
              testId="commission-override-submit"
            />
          </Form>
        ) : null}
      </SidePanel>
      {act.toast}
    </div>
  );
}
