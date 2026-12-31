'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { ApiError } from '../../lib/auth/api-client';
import { hasPermission } from '../../lib/auth/permissions';
import {
  getMoneyDeclaration,
  type MoneyDeclarationInput,
  type MoneyDeclarationText,
} from '../../lib/finance/money-api';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import { cfLineStyle, cfQuietStyle } from '../claim/claim-follow.styles';
import { CheckRow } from '../employee/staff-form';
import { ErrorState, SkeletonList } from '../ui';
import { Field, TextArea } from '../ui/Field';
import {
  declarationTextStyle,
  declarationWindowStyle,
  lawfulWayStyle,
} from './money.styles';

const CODE = {
  'barred-premium': 'declared-act.barred-premium.declare',
  'unpaid-premium': 'declared-act.unpaid-premium.declare',
  'fee-and-commission': 'customer-fee.record',
} as const satisfies Record<MoneyDeclarationText['name'], string>;
/** Whoever may not declare is told which act it is and what it needs. */
const REFUSED: Record<
  MoneyDeclarationText['name'],
  (t: ReturnType<typeof useLanguage>['t']) => string
> = {
  'barred-premium': (t) =>
    permissionRefusal(
      t,
      'm8DecActBarred',
      'declared-act.barred-premium.declare',
    ),
  'unpaid-premium': (t) =>
    permissionRefusal(
      t,
      'm8DecActUnpaid',
      'declared-act.unpaid-premium.declare',
    ),
  'fee-and-commission': (t) =>
    permissionRefusal(t, 'm9cFeeAct', 'customer-fee.record'),
};
/** The two halves the window collects, and what the api is sent. */
export function useMoneyDeclaration() {
  const [reason, setReason] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  return {
    reason,
    setReason,
    acknowledged,
    setAcknowledged,
    input: (): MoneyDeclarationInput => ({
      declarationReason: reason.trim(),
      declarationAcknowledged: acknowledged,
    }),
    clear: () => {
      setReason('');
      setAcknowledged(false);
    },
  };
}

/** The api answered that this premium is one a broker does not receive (art. 16/ي/٨). */
export const BARRED_PREMIUM = 'BARRED_PREMIUM_NEEDS_DECLARATION';
export const asksBarredDeclaration = (err: unknown): boolean =>
  err instanceof ApiError && err.code === BARRED_PREMIUM;

/**
 * MODULE 8 item 10 — ONE OF THE TWO DECLARED ACTS (owner decision 126, places 2 and 3).
 *
 * The lawful way stands first, with its own button. Under it, counsel's window: the article, the reason
 * and the acknowledgement. ⛔ His words come from the api and are not translated or re-worded: they are
 * what the record of the act keeps. Whoever does not hold the declaration's own code is told so before he
 * writes anything.
 */
export function MoneyDeclaration({
  name,
  state,
  lawfulWay,
}: {
  name: MoneyDeclarationText['name'];
  state: ReturnType<typeof useMoneyDeclaration>;
  lawfulWay: ReactNode;
}) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [text, setText] = useState<MoneyDeclarationText | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const mayDeclare = hasPermission(user, CODE[name]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const answer = await getMoneyDeclaration(name);
        if (!cancelled) setText(answer);
      } catch (err) {
        if (!cancelled) setFailed(actionErrorText(err, t, 'm8DecLoadError'));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [name, t]);

  return (
    <div style={declarationWindowStyle} data-money-declaration={name}>
      <div style={lawfulWayStyle} data-lawful-way="">
        {lawfulWay}
      </div>
      {failed ? (
        <ErrorState title={failed} />
      ) : text === null ? (
        <SkeletonList rows={3} label={t('commonLoading')} />
      ) : (
        <>
          <strong data-declaration-title="">{text.windowTitle}</strong>
          <p style={declarationTextStyle} dir="rtl" data-declaration-article="">
            {text.articleText}
          </p>
          {mayDeclare ? (
            <>
              <Field label={text.reasonHint} name="declarationReason" required>
                {(props) => (
                  <TextArea
                    {...props}
                    name="declarationReason"
                    dir="auto"
                    rows={3}
                    required
                    minLength={10}
                    maxLength={2000}
                    value={state.reason}
                    onChange={(e) => state.setReason(e.target.value)}
                    data-testid="money-declaration-reason"
                  />
                )}
              </Field>
              <CheckRow
                name="declarationAcknowledged"
                required
                checked={state.acknowledged}
                onChange={state.setAcknowledged}
                testId="money-declaration-acknowledged"
              >
                {text.acknowledgementText}
              </CheckRow>
              <p style={cfQuietStyle}>{text.releaseLine}</p>
              <p style={cfQuietStyle}>{text.responsibilitySentence}</p>
            </>
          ) : (
            <p style={cfLineStyle} role="status" data-declaration-refused="">
              {REFUSED[name](t)}
            </p>
          )}
        </>
      )}
    </div>
  );
}
