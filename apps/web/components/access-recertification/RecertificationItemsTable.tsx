'use client';

/**
 * THE RECERTIFICATION QUEUE'S ROW PIECES — what `/access-recertification` hands `Pipeline` since it
 * moved onto `ListPage` in message 70 §5.
 *
 * ## 🔴 IT USED TO BE A RAW `<table>` WITH ITS OWN `<th>`s, ITS OWN CAPTION AND TEN INLINE STYLES
 *
 * Including `opacity: 0.75` on the caption AND on every subject's e-mail address — the one line
 * that tells a reviewer WHICH person's access they are about to confirm or revoke, made the
 * faintest thing in the row. That is the class `check:opacity-muting` exists to report, and the
 * same defect three dashboards in this message carried.
 *
 * ⟶ The table is `Pipeline`'s. What survives here is what a row genuinely needs: the subject's
 * roles as badges, and the decision cell — a control group with three acts and a combined-duty
 * branch.
 *
 * ## ⛔ AND THE DECISION STATE STAYS HERE, PER ROW, NOT IN THE PAGE
 *
 * «Which item is being decided» and «this row's refusal sentence» are read by nothing else, and
 * the old shape kept them in two `Record<string, …>` maps on one component for every row at once.
 * One component per row means a row owns its own, which is also why the `dutyReasons` map is gone:
 * its comment said it existed «so two rows cannot share one box», and separate components cannot.
 */

import { useState } from 'react';
import {
  decideRecertificationItem,
  type RecertificationDecision,
  type RecertificationItem,
} from '../../lib/access-recertification/access-recertification-api';
import { errorStyle } from '../auth/auth-form.styles';
import {
  adminBadgeStyle,
  decidedTagStyle,
  recertBadgeRowStyle,
  recertDecisionStackStyle,
  roleBadgeStyle,
} from './access-recertification.styles';
import { roleDisplayName } from '../../lib/admin/role-display-name';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { formatDate } from '../../lib/i18n/format';
import { cfQuietStyle } from '../claim/claim-follow.styles';
import { permissionWords } from '../access-request/access-words';
import { useAuth } from '../../lib/auth/auth-context';
import { Button } from '../ui/Button';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';
import { actionErrorText } from '../../lib/i18n/action-error';

const DECISION_KEY = {
  confirmed: 'acrAdminDecisionConfirmed',
  revoked: 'acrAdminDecisionRevoked',
  changed: 'acrAdminDecisionChanged',
} satisfies Record<RecertificationDecision, TranslationKey>;

/** The subject's roles, with the administrator badge Part 5.1 singles out. */
export function RecertificationRoles({ item }: { item: RecertificationItem }) {
  const { t, language } = useLanguage();
  return (
    <span style={recertBadgeRowStyle}>
      {/*
        Server-supplied, not derived from the role names. A name comparison here would stop badging
        an office's own administrator role — the one account Part 5.1 singles out as not exempt from
        recertification, and therefore the one this badge exists for.
      */}
      {item.subjectIsUserAdministrator ? (
        <span style={adminBadgeStyle}>{t('acrAdminNotExempt')}</span>
      ) : null}
      {(
        item.subjectRoleNames ?? item.subjectRoles.map((name) => ({ name }))
      ).map((role) => (
        <span key={role.name} style={roleBadgeStyle}>
          {roleDisplayName(role, t, language) ?? role.name}
        </span>
      ))}
      {(item.subjectTemporaryCodes ?? []).length === 0 ? null : (
        <span style={roleBadgeStyle} data-temporary-too>
          {t('c1rTemporaryToo', {
            الصلاحيات: permissionWords(
              item.subjectTemporaryCodes ?? [],
              language,
            ),
          })}
        </span>
      )}
      {item.subjectLastLoginAt === undefined ? null : (
        <span style={cfQuietStyle} data-last-sign-in>
          {item.subjectLastLoginAt === null
            ? t('c1rNeverSignedIn')
            : t('c1rLastSignIn', {
                التاريخ: formatDate(item.subjectLastLoginAt, language),
              })}
        </span>
      )}
    </span>
  );
}

/** The row's decision: the tag once it is made, or the three acts until then. */
export function RecertificationDecisionCell({
  item,
  onItemDecided,
}: {
  item: RecertificationItem;
  onItemDecided: (
    updated: Awaited<ReturnType<typeof decideRecertificationItem>>,
  ) => void;
}) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [dutyReason, setDutyReason] = useState('');
  const [deciding, setDeciding] = useState(false);
  const [decideError, setDecideError] = useState('');

  /**
   * Is this the reviewer's OWN access?
   *
   * The thirteenth use of the shared condition, and the one the owner's decision added. The maker
   * for this pair is the SUBJECT — the person whose access is being confirmed — and the checker is
   * the reviewer, who is always the viewer here because this list is the items assigned to them.
   */
  const needsDeclaration = needsCombinedDutyDeclaration({
    mode: user?.dutySegregationMode,
    makerUserId: item.subjectUserId,
    currentUserId: user?.id ?? '',
    alreadyDecided: item.decision != null,
  });

  /* All three decision buttons refuse below the floor: a screen must not send a request it knows
     will 422, and the three buttons are three ways to make the same mistake. */
  const blocked = needsDeclaration && combinedDutyTooShort(dutyReason);

  async function handleDecide(decision: RecertificationDecision) {
    setDeciding(true);
    setDecideError('');
    try {
      const updated = await decideRecertificationItem(
        item.id,
        decision,
        needsDeclaration ? dutyReason.trim() : undefined,
      );
      onItemDecided(updated);
    } catch (err) {
      setDecideError(actionErrorText(err, t, 'acrDecisionError'));
    } finally {
      setDeciding(false);
    }
  }

  if (item.decision) {
    return (
      <>
        <span style={decidedTagStyle}>{t(DECISION_KEY[item.decision])}</span>
        {/*
          Part 4 step 5. The tag reads "Confirmed" whether a colleague reviewed this person's access
          or the person reviewed their own. BOTH acts, separately: the arrangement (the cycle had
          nobody else to ask) and the decision (she then confirmed it herself).
        */}
        <CombinedDutyOnRecord
          act={item.arrangementCombinedDutyAct}
          testId={`combined-duty-recert-arrangement-${item.id}`}
        />
        <CombinedDutyOnRecord
          act={item.decisionCombinedDutyAct}
          testId={`combined-duty-recert-decision-${item.id}`}
        />
      </>
    );
  }

  return (
    <span style={recertDecisionStackStyle}>
      {needsDeclaration ? (
        <CombinedDutyReasonField
          id={item.id}
          value={dutyReason}
          onChange={setDutyReason}
        />
      ) : null}
      {/*
        ⚠️ THE THREE ACTS KEEP THEIR `aria-label`s, WHICH NAME THE PERSON — «Confirm access for
        {name}» — and that is not decoration on this screen: three identical words appear once per
        row, so a screen reader walking the column would otherwise hear «Confirm, Revoke, Flag»
        repeated with nothing saying whose access it is. ⛔ This is the one case where an
        `aria-label` beside a visible word is right: it ADDS the subject rather than replacing the
        act, and the row's own name cell cannot be reached from the button.
      */}
      <Button
        variant="secondary"
        size="sm"
        disabled={deciding || blocked}
        aria-label={t('acrConfirmAccessAria', { name: item.subjectFullName })}
        onClick={() => void handleDecide('confirmed')}
      >
        {t('acrConfirmButton')}
      </Button>
      <Button
        variant="secondary"
        size="sm"
        disabled={deciding || blocked}
        aria-label={t('acrRevokeAccessAria', { name: item.subjectFullName })}
        onClick={() => void handleDecide('revoked')}
      >
        {t('usrRevoke')}
      </Button>
      <Button
        variant="secondary"
        size="sm"
        disabled={deciding || blocked}
        aria-label={t('acrFlagAccessAria', { name: item.subjectFullName })}
        onClick={() => void handleDecide('changed')}
      >
        {t('acrFlagForChange')}
      </Button>
      {decideError ? (
        <span role="alert" style={errorStyle}>
          {decideError}
        </span>
      ) : null}
    </span>
  );
}
