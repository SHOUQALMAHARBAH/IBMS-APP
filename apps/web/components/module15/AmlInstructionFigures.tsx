'use client';

import { useEffect, useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate, formatMoney, formatNumber } from '../../lib/i18n/format';
import { figureWithUnit } from '../../lib/legal-value/legal-value-unit';
import {
  getAmlInstructionFigures,
  type AmlInstructionFigure,
} from '../../lib/aml-program/aml-program-api';
import { EmptyState, ErrorState, Note, SkeletonList } from '../ui';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';

/*
 * MODULE 15 item 9 — the figures the AML instructions state: the cases in which due diligence
 * is taken (art. 4), the premiums under which the simplified kind is allowed (art. 12/أ) and
 * the two years between reviews of a risk rating (art. 13/أ/2).
 *
 * ⛔ SHOWN, NEVER EDITED HERE. There is no box, no button and no write route beside the read:
 * the rows belong to the platform's legal-values register and an office reads them.
 *
 * ⚠️ THE DATE IS WORDED AS WHAT IT IS — the day the text was published in the Official Gazette.
 * The sentence that says when the instructions take effect is cut in the copy we hold, so the
 * screen does not call that date the start of the obligation.
 */
export function AmlInstructionFigures() {
  const { t, language } = useLanguage();
  const [rows, setRows] = useState<AmlInstructionFigure[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const next = await getAmlInstructionFigures();
        if (live) setRows(next ?? []);
      } catch (err) {
        if (live) setError(actionErrorText(err, t, 'm15pLoadError'));
      }
    })();
    return () => {
      live = false;
    };
  }, [t]);

  function figureOf(row: AmlInstructionFigure): string {
    if (row.value === null) return t('m15pFigNoValue');
    if (row.kind === 'MONEY_JOD') return formatMoney(row.value, language);
    return figureWithUnit(
      formatNumber(Number(row.value), language),
      row.kind,
      t,
    );
  }

  if (error) return <ErrorState title={error} />;
  if (rows === null) {
    return <SkeletonList rows={3} label={t('commonLoading')} />;
  }
  if (rows.length === 0) {
    return (
      <EmptyState
        title={t('m15pFigEmpty')}
        description={t('m15pFigEmptyNext')}
        data-testid="aml-figures-empty"
      />
    );
  }
  return (
    <>
      <Note tone="neutral" data-testid="aml-figures-read-only">
        {t('m15pFigIntro')}
      </Note>
      <ul style={cfListStyle} data-testid="aml-figures-list">
        {rows.map((row) => (
          <li key={row.code} style={cfCardStyle} data-aml-figure={row.code}>
            <div style={cfRowStyle}>
              <h3 style={cfHeadingStyle}>{row.nameAr}</h3>
              <strong data-figure-value>
                <bdi>{figureOf(row)}</bdi>
              </strong>
            </div>
            {row.article ? (
              <p style={cfLineStyle} data-figure-article>
                {t('m15pFigArticle', { المادة: row.article })}
              </p>
            ) : null}
            {row.note ? (
              <p style={cfLineStyle} data-figure-text dir="rtl">
                {row.note}
              </p>
            ) : null}
            <p style={cfQuietStyle}>
              {t('m15pFigPublished', {
                التاريخ: formatDate(row.effectiveFrom, language),
              })}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
