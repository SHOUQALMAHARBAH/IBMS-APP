'use client';

import { useState, type ReactNode } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import { getScreeningBeforeOperation } from '../../lib/module15/module15-api';
import { operationConditionText } from '../../lib/module15/wording';
import { Button, Field, Form, Note, SidePanel, TextArea } from '../ui';

/**
 * MODULE 12 leftovers (owner decision 235, question 3) — THE EMPLOYEE SEES THE SCREENING WARNING
 * BEFORE THE OPERATION, WRITES WHY HE GOES ON, AND GOES ON.
 *
 * Module 15 wrote a `ScreeningOperationWarning` when a policy was issued, an endorsement applied
 * or a refund paid for a customer whose screening is not valid — and only `/screening-coverage`
 * read it, afterwards. The person pressing the button never saw it.
 *
 * So the act's own confirm step asks first. Nothing wrong: the act runs exactly as it always
 * did, and no panel is drawn. Something wrong: this panel says what, in the sentences the
 * warnings tab already uses, and asks for a written reason; the act is then sent with it.
 *
 * ⛔ IT NEVER BLOCKS. The api performs the operation with or without a reason. And a failed
 * read of the warning is not a reason to stop somebody issuing a policy: the act goes on with no
 * reason, and the api still records the warning (with its reason empty).
 */

/** The api's own floor for the reason (`SCREENING_WARNING_REASON_MIN_LENGTH`). */
const REASON_MIN_LENGTH = 10;

const formStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.9rem',
} as const;
const listStyle = { margin: 0, paddingInlineStart: '1.1rem' } as const;
const lineStyle = { margin: 0 } as const;

type Act = (screeningWarningReason: string | undefined) => void;

export interface ScreeningWarningGate {
  /**
   * Run `act` — at once when nothing is wrong with this customer's screening, or after the
   * reader has written his reason in the panel. `act` is handed the reason, or `undefined`.
   */
  ask: (customerId: string, act: Act) => Promise<void>;
  /** True while the warning is being read; the caller's button shows it is working. */
  asking: boolean;
  /** The panel. Rendered once by the caller, outside any list. */
  panel: ReactNode;
}

export function useScreeningWarningGate(): ScreeningWarningGate {
  const { t } = useLanguage();
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState<{
    conditions: string[];
    act: Act;
  } | null>(null);
  const [reason, setReason] = useState('');

  async function ask(customerId: string, act: Act): Promise<void> {
    setAsking(true);
    let conditions: string[] = [];
    try {
      conditions =
        (await getScreeningBeforeOperation(customerId)).conditions ?? [];
    } catch {
      // Deliberate: the warning is advice, never a gate. A read that failed (or a reader who is
      // not offered it) must not stand between an employee and the operation.
      conditions = [];
    } finally {
      setAsking(false);
    }
    if (conditions.length === 0) {
      act(undefined);
      return;
    }
    setReason('');
    setPending({ conditions, act });
  }

  const panel = (
    <SidePanel
      open={pending !== null}
      heading={t('m12lOpWarnHeading')}
      closeLabel={t('commonClose')}
      onClose={() => setPending(null)}
      testId="screening-warning-panel"
    >
      {pending !== null ? (
        <Form
          labels={{ screeningWarningReason: t('m12lOpWarnReasonLabel') }}
          style={formStyle}
          onValidSubmit={() => {
            const { act } = pending;
            // The panel closes first: whatever the operation answers is said by the screen that
            // owns the operation, where it has always been said, and not behind this panel.
            setPending(null);
            act(reason.trim());
          }}
        >
          <p style={lineStyle}>{t('m12lOpWarnIntro')}</p>
          <ul style={listStyle} data-testid="screening-warning-conditions">
            {pending.conditions.map((condition) => (
              <li key={condition} data-warning-condition={condition}>
                {operationConditionText(t, condition)}
              </li>
            ))}
          </ul>
          <Note tone="warning">{t('m12lOpWarnNotBlocked')}</Note>
          <Field
            label={t('m12lOpWarnReasonLabel')}
            name="screeningWarningReason"
            hint={t('m12lOpWarnReasonHint')}
            required
          >
            {(props) => (
              <TextArea
                {...props}
                name="screeningWarningReason"
                dir="auto"
                rows={4}
                required
                minLength={REASON_MIN_LENGTH}
                maxLength={2000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                data-testid="screening-warning-reason"
              />
            )}
          </Field>
          <div>
            <Button
              type="submit"
              variant="primary"
              data-testid="screening-warning-continue"
            >
              {t('m12lOpWarnContinue')}
            </Button>
          </div>
        </Form>
      ) : null}
    </SidePanel>
  );

  return { ask, asking, panel };
}
