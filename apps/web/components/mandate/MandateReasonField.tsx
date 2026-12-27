'use client';

/**
 * MODULE 4 items 3 and 5 — the warning before an act that needs a mandate, with its written reason.
 *
 * It warns and never blocks: no mandate for this line, and the form asks why the work goes on. The
 * api records the act as a warning whether this box was drawn or not, so a standing that did not
 * load hides nothing — the reason is then asked for in the customer's file.
 */
import { useEffect, useState } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import {
  getMandateStanding,
  MANDATE_REASON_MAX,
  MANDATE_REASON_MIN,
  mandateGapKey,
  type MandateGap,
  type MandateOperation,
} from '../../lib/mandate/mandate-api';
import { Field, Note, TextArea } from '../ui';
import { cfLineStyle, cfTightStackStyle } from '../claim/claim-follow.styles';

export function MandateReasonField({
  operation,
  subjectId,
  insuranceLine,
  value,
  onChange,
  error,
}: {
  operation: MandateOperation;
  /** The record the act hangs on; null while it is not chosen yet. */
  subjectId: string | null;
  insuranceLine?: string;
  value: string;
  onChange: (next: string) => void;
  error?: string;
}) {
  const { t } = useLanguage();
  const asked = subjectId
    ? `${operation}|${subjectId}|${insuranceLine ?? ''}`
    : null;
  // The answer is kept with the question it answers, so a line changed meanwhile shows nothing old.
  const [answer, setAnswer] = useState<{
    asked: string;
    gap: MandateGap | null;
  } | null>(null);

  useEffect(() => {
    if (subjectId === null || asked === null) return;
    let cancelled = false;
    void (async () => {
      try {
        const { gap } = await getMandateStanding(
          operation,
          subjectId,
          insuranceLine,
        );
        if (!cancelled) setAnswer({ asked, gap });
      } catch {
        if (!cancelled) setAnswer({ asked, gap: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [asked, operation, subjectId, insuranceLine]);

  // `?? null`: a page fixture may answer this route with a body that has no `gap` at all.
  const gap =
    answer !== null && answer.asked === asked ? (answer.gap ?? null) : null;
  // Nothing to say, and a mark that says whether the question was answered yet.
  if (gap === null)
    return asked === null ? null : (
      <span
        hidden
        data-mandate-standing={answer?.asked === asked ? 'covered' : 'asking'}
      />
    );

  return (
    <div style={cfTightStackStyle} data-mandate-gap={gap}>
      <Note tone="warning" data-testid="mandate-gap">
        <p style={cfLineStyle}>{t(mandateGapKey(operation, gap))}</p>
      </Note>
      <Field
        label={t('m4ReasonLabel')}
        name="mandateReason"
        required
        hint={t('m4ReasonHint')}
        error={error}
      >
        {(fp) => (
          <TextArea
            {...fp}
            name="mandateReason"
            dir="auto"
            rows={2}
            required
            minLength={MANDATE_REASON_MIN}
            maxLength={MANDATE_REASON_MAX}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            data-testid="mandate-reason"
          />
        )}
      </Field>
    </div>
  );
}
