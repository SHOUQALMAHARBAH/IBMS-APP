'use client';

/**
 * MODULE 4 item 2 — the office's own mandate text, beside its consent text and by the same mechanism
 * (decision 189): the box opens with the version in force, every save is a new version, and an
 * earlier version is read and never changed.
 */
import { useCallback, useEffect, useState } from 'react';

import { ApiError } from '../../lib/auth/api-client';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import {
  getMandateTexts,
  publishMandateText,
  type MandateTextKind,
  type MandateTexts,
} from '../../lib/mandate/mandate-api';
import {
  ActForm,
  ErrorState,
  Field,
  Note,
  SkeletonList,
  TextArea,
} from '../ui';
import {
  cfLineStyle,
  cfQuietStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import { mandateTextFormStyle, mandateTextStyle } from './mandate.styles';

export function MandateTextPane({
  kind,
  canPublish,
}: {
  kind: MandateTextKind;
  canPublish: boolean;
}) {
  const { t, language } = useLanguage();
  const [texts, setTexts] = useState<MandateTexts['texts'] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [published, setPublished] = useState<number | null>(null);
  const label = t(kind === 'MANDATE' ? 'm4TextMandate' : 'm4TextCollection');
  const labels = { bodyAr: label };
  const errors = useFieldErrors(labels);

  const load = useCallback(async () => {
    try {
      const answer = await getMandateTexts();
      setTexts(answer.texts);
      setDraft(
        answer.texts.find((text) => text.kind === kind)?.series[0].bodyAr ?? '',
      );
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'm4TextRefusalAct', 'mandate-text.publish')
          : actionErrorText(err, t, 'm4LoadError'),
      );
    }
  }, [kind, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (loadError) return <ErrorState title={loadError} />;
  const text = texts?.find((row) => row.kind === kind);
  if (text === undefined)
    return <SkeletonList rows={4} label={t('commonLoading')} />;

  const [inForce, ...older] = text.series;

  async function publish() {
    setBusy(true);
    setPublished(null);
    errors.clear();
    try {
      const next = await publishMandateText(kind, draft);
      await load();
      setPublished(next.versionNumber);
    } catch (err) {
      errors.capture(err, 'm4ActError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={cfTightStackStyle} data-mandate-text={kind}>
      <p style={cfLineStyle} data-testid="mandate-text-in-force">
        {inForce.publishedByNameShown === null
          ? t('m4TextInForceDefault', { رقم: inForce.versionNumber })
          : t('m4TextInForceBy', {
              رقم: inForce.versionNumber,
              الاسم: inForce.publishedByNameShown,
              التاريخ: formatDate(inForce.publishedAt, language),
            })}
      </p>
      {kind === 'CLAIMS_COLLECTION' ? (
        <p style={cfQuietStyle} data-testid="mandate-text-law-line">
          {t('m7CollectionTextLaw')}
        </p>
      ) : null}
      {published !== null ? (
        <Note tone="info" role="status" data-testid="mandate-text-published">
          {t('m4TextPublished', { رقم: published })}
        </Note>
      ) : null}
      {canPublish ? (
        <>
          {errors.banner ? (
            <Note tone="warning" role="alert">
              {errors.banner}
            </Note>
          ) : null}
          <ActForm
            labels={labels}
            style={mandateTextFormStyle}
            onValidSubmit={publish}
            submitLabel={t('m4TextPublish')}
            busyLabel={t('commonWorking')}
            busy={busy}
            serverError={errors.fieldError}
            variant="primary"
            submitTestId="mandate-text-publish"
          >
            <Field
              label={label}
              name="bodyAr"
              required
              error={errors.fieldError('bodyAr')}
            >
              {(fp) => (
                <TextArea
                  {...fp}
                  name="bodyAr"
                  dir="rtl"
                  lang="ar"
                  rows={12}
                  required
                  maxLength={10000}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  data-testid="mandate-text-body"
                />
              )}
            </Field>
          </ActForm>
        </>
      ) : (
        <p style={mandateTextStyle} dir="rtl" lang="ar">
          {inForce.bodyAr}
        </p>
      )}
      {older.length > 0 ? (
        <details data-testid="mandate-text-older">
          <summary>{t('m4TextOlder')}</summary>
          <div style={cfTightStackStyle}>
            {older.map((version) => (
              <div key={version.id}>
                <p style={cfQuietStyle}>
                  {t('m4TextOlderRow', {
                    رقم: version.versionNumber,
                    التاريخ: formatDate(version.publishedAt, language),
                  })}
                </p>
                <p style={mandateTextStyle} dir="rtl" lang="ar">
                  {version.bodyAr}
                </p>
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}
