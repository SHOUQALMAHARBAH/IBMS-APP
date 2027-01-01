'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import {
  listLegalValueHistory,
  type LegalValueRow,
} from '../../lib/compliance-risk/legal-value-api';
import { Badge, DetailSection, EmptyState, KeyValue, Spinner } from '../ui';
import {
  officeValuesHistoryStackStyle,
  officeValuesReminderNoteStyle,
} from './legal-values.styles';

/** `rows: null` is a read that failed; the panel itself says so, where a reader looks. */
type Answer = { code: string; rows: LegalValueRow[] | null };

/**
 * Everything this office declared for one of its three figures, newest first.
 *
 * The list on the page reads the value in force TODAY. That leaves two things unseen: a declaration
 * dated ahead (the list still says «لم يُعبَّأ بعد»), and the value the office applied before it
 * declared a new one, which is what an inspector asks about an old transaction.
 *
 * Read only. Declaring over a filled value from this screen is still not built: that is the
 * owner's to rule on, as the page says.
 */
export function OfficeValueHistory({
  code,
  inForceId,
  figureOf,
  onLoadError,
}: {
  code: string;
  /** The row the page's own list shows as in force today, if any. */
  inForceId: string | null;
  figureOf: (row: LegalValueRow) => ReactNode;
  /**
   * The read failed, with its sentence. The page hands it to the side panel's own `error=`: a
   * panel dims the page behind it, and its refusal belongs where the panel draws one.
   */
  onLoadError: (message: string) => void;
}) {
  const { language, t } = useLanguage();
  const [answer, setAnswer] = useState<Answer | null>(null);

  useEffect(() => {
    // Only the newest question may answer: a slower read of another figure must not cover this one.
    let latest = true;
    void (async () => {
      try {
        const all = await listLegalValueHistory(code);
        // The read answers the provider's rows for a code beside the office's own. Only the
        // office's are «what your office declared».
        const own = all.filter((r) => r.organizationId !== null);
        if (latest) setAnswer({ code, rows: own });
      } catch (err) {
        if (!latest) return;
        setAnswer({ code, rows: null });
        onLoadError(actionErrorText(err, t, 'officeValuesHistoryLoadError'));
      }
    })();
    return () => {
      latest = false;
    };
    // `onLoadError` is the page's own state setter: the same function on every render.
  }, [code, t, onLoadError]);

  const shown = answer?.code === code ? answer : null;

  if (shown === null) {
    return <Spinner label={t('officeValuesHistoryLoading')} />;
  }
  // A failed read is said by the panel. «None» here would be a false claim.
  if (shown.rows === null) return null;
  if (shown.rows.length === 0) {
    return (
      <EmptyState
        title={t('officeValuesHistoryEmpty')}
        data-office-value-history-empty="true"
      />
    );
  }

  return (
    <div style={officeValuesHistoryStackStyle} data-office-value-history={code}>
      <p style={officeValuesReminderNoteStyle}>
        {t('officeValuesHistoryIntro')}
      </p>
      {shown.rows.map((row) => (
        <DetailSection
          key={row.id}
          title={figureOf(row)}
          data-office-value-history-row={row.id}
        >
          {row.id === inForceId ? (
            <Badge tone="success">{t('officeValuesHistoryInForce')}</Badge>
          ) : null}
          <KeyValue
            rows={[
              {
                term: t('officeValuesEffectiveFrom'),
                value: formatDate(row.effectiveFrom, language),
              },
              {
                term: t('officeValuesHistoryUntil'),
                value:
                  row.effectiveTo === null
                    ? t('officeValuesHistoryOpenEnded')
                    : formatDate(row.effectiveTo, language),
              },
              {
                term: t('officeValuesReference'),
                value: (
                  <bdi>{row.sourceReference ?? t('commonEmptyField')}</bdi>
                ),
              },
              ...(row.note === null
                ? []
                : [
                    {
                      term: t('officeValuesNote'),
                      value: <bdi>{row.note}</bdi>,
                    },
                  ]),
            ]}
          />
        </DetailSection>
      ))}
    </div>
  );
}
