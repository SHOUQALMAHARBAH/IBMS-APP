'use client';

import { useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import {
  buildComparison,
  downloadComparisonDocument,
  getComparisonForRfq,
  type ComparisonMatrix,
  type InsurerScoreInput,
} from '../../lib/comparison/comparison-api';
import { ApiError } from '../../lib/auth/api-client';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatDateTime, formatMoney } from '../../lib/i18n/format';
import { buttonStyle, errorStyle } from '../auth/auth-form.styles';
import { paneIntroStyle } from '../rfq/rfq.styles';
import { rfqCellStyle, rfqTableStyle } from '../rfq/rfq.styles';
import {
  comparisonCalloutStyle,
  comparisonPreStyle,
  comparisonScoreGridStyle,
  comparisonScrollStyle,
} from './comparison.styles';
import { DeactivatedInsurerBadge } from '../insurer/DeactivatedInsurerBadge';
import { insurerDisplayName } from '../../lib/i18n/names';
import { actionErrorText } from '../../lib/i18n/action-error';
import { paperFileName } from '../../lib/documents/paper-file-name';

interface Props {
  rfqId: string;
  /**
   * `comparison.build`, which is what this component's one writing route enforces.
   * Renamed from `isPlacement` 2026-11-06 (module 0-c batch 6b), row 12.
   *
   * It was bound on `/rfqs/[id]` to `rfq.insurer.update`, a code `POST /comparisons` does not
   * enforce. Named after the permission rather than the role, which is the rule
   * `RecommendationSection` states: a role-shaped name invites the next person to widen it.
   */
  canBuildComparison: boolean;
}

interface ScoreDraft {
  insurerQualityScore: string;
  serviceScore: string;
}

export function ComparisonSection({ rfqId, canBuildComparison }: Props) {
  const { language, t } = useLanguage();
  const [matrix, setMatrix] = useState<ComparisonMatrix | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [scores, setScores] = useState<Record<string, ScoreDraft>>({});

  const load = useCallback(async () => {
    try {
      const m = await getComparisonForRfq(rfqId);
      setMatrix(m);
      setScores(
        Object.fromEntries(
          m.rows.map((r) => [
            r.quotation.insurerId,
            {
              insurerQualityScore: r.insurerQualityScore ?? '',
              serviceScore: r.serviceScore ?? '',
            },
          ]),
        ),
      );
      setLoadError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setMatrix(null);
      } else {
        setLoadError(actionErrorText(err, t, 'comparisonLoadError'));
      }
    } finally {
      setLoaded(true);
    }
  }, [rfqId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  async function runBuild() {
    setBusy(true);
    setBuildError(null);
    try {
      const scoreInputs: InsurerScoreInput[] = Object.entries(scores)
        .map(([insurerId, d]) => ({
          insurerId,
          insurerQualityScore: d.insurerQualityScore.trim() || undefined,
          serviceScore: d.serviceScore.trim() || undefined,
        }))
        .filter((s) => s.insurerQualityScore || s.serviceScore);
      await buildComparison({
        rfqId,
        scores: scoreInputs.length > 0 ? scoreInputs : undefined,
      });
      await load();
    } catch (err) {
      setBuildError(actionErrorText(err, t, 'comparisonBuildError'));
    } finally {
      setBusy(false);
    }
  }

  // Part F item #7 — the customer's own languagePreference decides the
  // document's language server-side; no picker here for a first pass.
  async function downloadDocument(id: string) {
    setBuildError(null);
    try {
      const blob = await downloadComparisonDocument(id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = paperFileName(t('m17FileComparison'));
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setBuildError(actionErrorText(err, t, 'comparisonDownloadError'));
    }
  }

  function setScore(insurerId: string, key: keyof ScoreDraft, value: string) {
    setScores((prev) => {
      const current = prev[insurerId] ?? {
        insurerQualityScore: '',
        serviceScore: '',
      };
      return { ...prev, [insurerId]: { ...current, [key]: value } };
    });
  }

  return (
    <section>
      {/*
        ⛔ THE `<h2>` IS GONE: `/rfqs/[id]` is this component's ONLY caller (measured), and
        that screen now carries this section's name on its tab strip — a panel heading
        repeating its own tab label is decision 153 ruling 1's two copies in one viewport.

        ⚠️ THE INTRO STAYS AND LOSES ITS FADE. It says what this section IS rather than
        naming it, and `opacity: 0.7` on an explanatory line is the defect
        `check:opacity-muting` ratchets — the same repair three performance dashboards took.
      */}
      <p style={paneIntroStyle}>{t('comparisonIntro')}</p>

      {loadError ? (
        <p role="alert" style={errorStyle}>
          {loadError}
        </p>
      ) : null}

      {!loaded ? (
        <p>{t('commonLoading')}</p>
      ) : matrix === null ? (
        <p style={{ color: 'var(--ink-secondary)' }}>
          {t('comparisonNoneYet')}
          {canBuildComparison ? t('comparisonNoneYetPlacementHint') : ''}
        </p>
      ) : (
        <>
          <div
            style={{
              ...comparisonPreStyle,
              color: 'var(--ink-secondary)',
              marginTop: '0.5rem',
            }}
          >
            {t('comparisonBuiltAt', {
              date: formatDateTime(matrix.builtAt, language),
            })}
          </div>

          <button
            type="button"
            onClick={() => void downloadDocument(matrix.id)}
            style={{ margin: '0.5rem 0' }}
          >
            {t('comparisonDownloadButton')}
          </button>

          <div style={comparisonScrollStyle}>
            <table style={rfqTableStyle}>
              <thead>
                <tr>
                  <th style={rfqCellStyle}>{t('rfqColumnInsurer')}</th>
                  <th style={rfqCellStyle}>{t('comparisonColumnPremium')}</th>
                  <th style={rfqCellStyle}>
                    {t('comparisonColumnDeductible')}
                  </th>
                  <th style={rfqCellStyle}>
                    {t('comparisonColumnLiabilityLimit')}
                  </th>
                  <th style={rfqCellStyle}>{t('comparisonColumnBiPeriod')}</th>
                  <th style={rfqCellStyle}>
                    {t('comparisonColumnCommissionPercent')}
                  </th>
                  <th style={rfqCellStyle}>{t('comparisonColumnQuality')}</th>
                  <th style={rfqCellStyle}>{t('comparisonColumnService')}</th>
                  <th style={rfqCellStyle}>
                    {t('comparisonColumnExclusionsConditions')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {matrix.rows.map((row) => {
                  const q = row.quotation;
                  return (
                    <tr key={row.id}>
                      <td style={rfqCellStyle}>
                        {insurerDisplayName(q.insurer, language)}
                        <DeactivatedInsurerBadge
                          isActive={q.insurer.isActive}
                        />
                        {q.isCurrentVersion ? null : (
                          <span
                            style={{
                              color: 'var(--ink-secondary)',
                              fontSize: '0.78rem',
                            }}
                            title={t('comparisonSupersededTitle')}
                          >
                            {' '}
                            · {t('comparisonSupersededSuffix')}
                          </span>
                        )}
                      </td>
                      <td style={rfqCellStyle}>
                        {formatMoney(q.premium, language, q.currency)}
                      </td>
                      <td style={rfqCellStyle}>
                        {formatMoney(q.deductible, language, q.currency)}
                      </td>
                      <td style={rfqCellStyle}>
                        {formatMoney(q.liabilityLimit, language, q.currency)}
                      </td>
                      <td style={rfqCellStyle}>
                        {q.biPeriodMonths === null
                          ? '—'
                          : t('comparisonBiPeriodAbbrev', {
                              months: q.biPeriodMonths,
                            })}
                      </td>
                      <td style={rfqCellStyle}>
                        {q.commissionRatePercent === null
                          ? '—'
                          : `${q.commissionRatePercent}%`}
                      </td>
                      <td style={rfqCellStyle}>
                        {row.insurerQualityScore ?? '—'}
                      </td>
                      <td style={rfqCellStyle}>{row.serviceScore ?? '—'}</td>
                      <td style={rfqCellStyle}>
                        <p style={comparisonPreStyle}>
                          {[q.exclusions, q.conditions]
                            .filter(Boolean)
                            .join('\n\n') || '—'}
                        </p>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {matrix.missingInsurers.length > 0 ? (
            <div style={comparisonCalloutStyle}>
              <strong>{t('comparisonMissingInsurersLabel')}</strong>{' '}
              {matrix.missingInsurers
                .map(
                  (ins) =>
                    `${ins.name}${
                      ins.status
                        ? ` (${t(ENUM_LABEL.RfqInsurerStatus[ins.status])})`
                        : ''
                    }`,
                )
                .join(', ')}
            </div>
          ) : null}
          {matrix.declinedInsurers.length > 0 ? (
            <div style={comparisonCalloutStyle}>
              <strong>{t('comparisonDeclinedInsurersLabel')}</strong>{' '}
              {matrix.declinedInsurers.map((i) => i.name).join(', ')}
            </div>
          ) : null}
        </>
      )}

      {buildError ? (
        <p role="alert" style={errorStyle}>
          {buildError}
        </p>
      ) : null}

      {canBuildComparison ? (
        <div style={{ marginTop: '1.25rem' }}>
          {matrix && matrix.rows.length > 0 ? (
            <>
              <strong>{t('comparisonScoresHeading')}</strong>
              <div style={comparisonScoreGridStyle}>
                <span
                  style={{ color: 'var(--ink-secondary)', fontSize: '0.8rem' }}
                >
                  {t('comparisonScoreColumnInsurer')}
                </span>
                <span
                  style={{ color: 'var(--ink-secondary)', fontSize: '0.8rem' }}
                >
                  {t('comparisonScoreColumnQuality')}
                </span>
                <span
                  style={{ color: 'var(--ink-secondary)', fontSize: '0.8rem' }}
                >
                  {t('comparisonScoreColumnService')}
                </span>
                {matrix.rows.map((row) => {
                  const insurerId = row.quotation.insurerId;
                  const draft = scores[insurerId] ?? {
                    insurerQualityScore: '',
                    serviceScore: '',
                  };
                  return (
                    <ScoreRow
                      key={insurerId}
                      name={insurerDisplayName(row.quotation.insurer, language)}
                      insurerId={insurerId}
                      draft={draft}
                      onChange={setScore}
                      qualityAriaLabel={t('comparisonQualityScoreAria', {
                        name: insurerDisplayName(
                          row.quotation.insurer,
                          language,
                        ),
                      })}
                      serviceAriaLabel={t('comparisonServiceScoreAria', {
                        name: insurerDisplayName(
                          row.quotation.insurer,
                          language,
                        ),
                      })}
                    />
                  );
                })}
              </div>
            </>
          ) : null}
          <button
            type="button"
            disabled={busy}
            style={{ ...buttonStyle, width: 'auto', marginTop: '0.75rem' }}
            onClick={() => void runBuild()}
          >
            {busy
              ? t('comparisonBuildingButton')
              : matrix
                ? t('comparisonRebuildButton')
                : t('comparisonBuildButton')}
          </button>
        </div>
      ) : null}
    </section>
  );
}

function ScoreRow({
  name,
  insurerId,
  draft,
  onChange,
  qualityAriaLabel,
  serviceAriaLabel,
}: {
  name: string;
  insurerId: string;
  draft: ScoreDraft;
  onChange: (id: string, key: keyof ScoreDraft, value: string) => void;
  qualityAriaLabel: string;
  serviceAriaLabel: string;
}) {
  return (
    <>
      <span>{name}</span>
      <input
        aria-label={qualityAriaLabel}
        value={draft.insurerQualityScore}
        inputMode="decimal"
        onChange={(e) =>
          onChange(insurerId, 'insurerQualityScore', e.target.value)
        }
      />
      <input
        aria-label={serviceAriaLabel}
        value={draft.serviceScore}
        inputMode="decimal"
        onChange={(e) => onChange(insurerId, 'serviceScore', e.target.value)}
      />
    </>
  );
}
