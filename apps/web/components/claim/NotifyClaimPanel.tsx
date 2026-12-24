'use client';

import { useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { EntitySearch } from '../ui/EntitySearch';
import { NotifyClaimForm } from './NotifyClaimForm';

/**
 * 🔴 WALK FINDING K2 — «موظف المطالبات لا يستطيع تسجيل مطالبة بأيّ طريق».
 *
 * ## WHAT THE COORDINATOR MET ON 22 DECEMBER, ALL FOUR OF IT
 *
 *   * «الإبلاغ عن مطالبة» on `/claims` pushed to `/opportunities` → «ليست لديك صلاحية عرض الفرص».
 *   * home's «ابدأ جديد: مطالبة» opened `/claims`, the list he was already on.
 *   * «إشعار بمطالبة» on `/documents` DID open a policy picker — and the picker answered
 *     «لا توجد وثيقة مطابقة» for a live policy number AND for its customer's name.
 *   * `/policies` was empty for him, while the same screen showed him seven claims.
 *
 * ⚠️ **THREE OF THE FOUR ARE ONE CAUSE, AND IT IS NOT THE BUTTONS.** `GET /policies/search` filters
 * to the actor's OWN customers unless they hold `policy.all-owners.read`. A claims officer owns no
 * customers, so the picker and the list were not «broken» — they were correctly returning the empty
 * set, for ever. A door that opens on a wall.
 *
 * ⟶ The widening is in `POLICY_SEARCH_OFFICE_WIDE_CODES`; this file is the other half: **one panel,
 *   mounted wherever a claim can be raised without a policy already in hand.**
 *
 * ## ⛔ WHY A COMPONENT AND NOT A SECOND COPY ON `/claims`
 *
 * `/documents` already carried this exact pair — `EntitySearch kind="policy"` above
 * `NotifyClaimForm` — written inline. Copying it onto `/claims` would be the second home, and the
 * first reworded one would let the two disagree about what «الإبلاغ عن مطالبة» asks for. ⟶ Both
 * screens mount this, and `/opportunities/[id]` and `/policies/[id]` keep mounting
 * `NotifyClaimForm` directly, because on those two **the policy IS the page** and asking for one
 * would be asking a reader to retype what they are looking at.
 */
export function NotifyClaimPanel({
  canNotify,
  onDone,
  initialPolicyId = '',
  testId = 'notify-claim-panel',
}: {
  /** `claim.notify`. ⛔ A control a role cannot use does not exist on their screen. */
  canNotify: boolean;
  /** Run after a claim is recorded — close the panel, refresh the list. */
  onDone: () => Promise<void>;
  /**
   * Where the picker STARTS. `/documents` passes the policy the reader has already filtered to,
   * which is the convenience that screen had before this pair moved here.
   *
   * ⛔ A STARTING VALUE AND NOT A FIXED ONE: the field stays visible and changeable above the
   * form, because «which policy's documents am I reading» is a different question from «which
   * policy is this claim against», and silently answering the second with the first is how a
   * claim lands on the wrong policy.
   */
  initialPolicyId?: string;
  testId?: string;
}) {
  const { t } = useLanguage();
  const [policyId, setPolicyId] = useState(initialPolicyId);

  if (!canNotify) return null;

  return (
    <div data-testid={testId} data-notify-claim-panel="">
      {/*
        ⛔ NO NEW ARABIC FOR «pick a policy first». The panel opens on ONE required field carrying
        its own label, which says what to do without a sentence — and decision 180 ruling 1's
        amendment covers refusals and errors, not a hint a labelled field already gives.
      */}
      <EntitySearch
        kind="policy"
        name="claimPolicyId"
        value={policyId}
        onChange={setPolicyId}
        label={t('docPolicyIdLabel')}
        required
      />
      {policyId ? (
        <NotifyClaimForm
          /*
           * ⚠️ `issuanceComplete` IS TRUE BY NECESSITY AND THE API IS WHAT DECIDES. This panel
           * holds an id the reader picked, not a policy record, so it cannot know. ⛔ Passing
           * `false` would hide the form behind a claim this screen is not entitled to refuse;
           * the server refuses an unissued policy BY CODE and `refusalSentence` turns that into
           * her Arabic.
           */
          policy={{ id: policyId, issuanceComplete: true }}
          canNotify={canNotify}
          onDone={async () => {
            /* ⚠️ THE PICKER IS CLEARED TOO. Without it, closing and reopening the panel shows the
               previous policy already chosen and the form under it — so a second claim would be
               raised against the first claim's policy by a reader who never chose it. */
            setPolicyId('');
            await onDone();
          }}
        />
      ) : null}
    </div>
  );
}
