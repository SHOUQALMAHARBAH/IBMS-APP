'use client';

import { LtrOr } from '../ui/Ltr';
import { ltrIsolateOrNull } from '../../lib/i18n/bidi';
import { useCallback, useEffect, useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  listProductReferences,
  setProductReference,
  type ProductReferenceLine,
} from '../../lib/rfq/module-6-api';
import { Button, Field, TextInput } from '../ui';
import {
  m6CardStyle,
  m6HeadingStyle,
  m6ListStyle,
  m6QuietStyle,
  m6RowStyle,
  m6StackStyle,
} from './module6.styles';

/**
 * 🔴 OWNER DECISION 219 — «الرقم المرجعي للمنتج», one per line of insurance.
 *
 * OPTIONAL: an empty box is a legitimate state shown as «لم يُسجَّل», with no warning beside it
 * and no word anywhere that the law requires it. No format is checked — the instrument that
 * would define one is still a draft. A change keeps the earlier number with its dates, listed
 * under the box.
 */
export function ProductReferencesPane({
  insurerId,
  canEdit,
}: {
  insurerId: string;
  canEdit: boolean;
}) {
  const { t, language } = useLanguage();
  const [lines, setLines] = useState<ProductReferenceLine[] | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [savedFor, setSavedFor] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const apply = useCallback((rows: ProductReferenceLine[]) => {
    setLines(rows);
    setDraft(
      Object.fromEntries(
        rows.map((row) => [row.offeredLineId, row.referenceNumber ?? '']),
      ),
    );
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        apply(await listProductReferences(insurerId));
        setError(null);
      } catch (err) {
        setLines([]);
        setError(actionErrorText(err, t, 'm6PrLoadError'));
      }
    })();
  }, [insurerId, apply, t]);

  async function save(line: ProductReferenceLine) {
    setBusy(line.offeredLineId);
    setError(null);
    setSavedFor(null);
    try {
      apply(
        await setProductReference(
          insurerId,
          line.offeredLineId,
          (draft[line.offeredLineId] ?? '').trim() || null,
        ),
      );
      setSavedFor(line.offeredLineId);
    } catch (err) {
      setError(actionErrorText(err, t, 'm6PrSaveError'));
    } finally {
      setBusy(null);
    }
  }

  const lineName = (line: ProductReferenceLine) =>
    (language === 'AR' ? line.lineNameAr : line.lineNameEn) ??
    line.lineNameAr ??
    line.lineNameEn ??
    '';

  return (
    <section style={m6StackStyle} data-testid="product-references">
      <h3 style={m6HeadingStyle}>{t('m6PrHeading')}</h3>
      <p style={m6QuietStyle}>{t('m6PrIntro')}</p>
      {error ? <p role="alert">{error}</p> : null}
      {lines !== null && lines.length === 0 && !error ? (
        <p style={m6QuietStyle}>{t('m6PrNoLines')}</p>
      ) : null}
      {(lines ?? []).map((line) => (
        <div
          key={line.offeredLineId}
          style={m6CardStyle}
          data-testid={`product-reference-${line.offeredLineId}`}
        >
          {canEdit ? (
            <div style={m6RowStyle}>
              <Field label={t('m6PrLabel', { الفرع: lineName(line) })}>
                {(props) => (
                  <TextInput
                    {...props}
                    value={draft[line.offeredLineId] ?? ''}
                    maxLength={120}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        [line.offeredLineId]: e.target.value,
                      }))
                    }
                    data-testid={`product-reference-input-${line.offeredLineId}`}
                  />
                )}
              </Field>
              <Button
                variant="secondary"
                loading={busy === line.offeredLineId}
                onClick={() => void save(line)}
                data-testid={`product-reference-save-${line.offeredLineId}`}
              >
                {t('commonSave')}
              </Button>
            </div>
          ) : (
            <p style={m6QuietStyle}>
              {t('m6PrLabel', { الفرع: lineName(line) })}
              {': '}
              <LtrOr value={line.referenceNumber} fallback={t('m6PrNone')} />
            </p>
          )}
          {line.referenceNumber && line.since ? (
            <p style={m6QuietStyle}>
              {t('m6PrSince', { التاريخ: formatDate(line.since, language) })}
            </p>
          ) : null}
          {savedFor === line.offeredLineId ? (
            <p role="status" data-testid="product-reference-saved">
              {t('m6PrSaved')}
            </p>
          ) : null}
          {(line.history ?? []).length > 0 ? (
            <div
              data-testid={`product-reference-history-${line.offeredLineId}`}
            >
              <span style={m6QuietStyle}>{t('m6PrHistory')}</span>
              <ul style={m6ListStyle}>
                {line.history.map((entry) => (
                  <li key={`${entry.from}-${entry.to}`}>
                    {t('m6PrHistoryRow', {
                      الرقم:
                        ltrIsolateOrNull(entry.referenceNumber) ??
                        t('m6PrNone'),
                      من: formatDate(entry.from, language),
                      إلى: formatDate(entry.to, language),
                    })}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ))}
    </section>
  );
}
