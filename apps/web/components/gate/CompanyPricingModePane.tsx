'use client';

import { useEffect, useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDateTime } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  companyDeclarePricingMode,
  companyGetPricingMode,
  type PricingApprovalMode,
  type PricingModeView,
} from '../../lib/gate/gate-api';
import {
  ActionStatus,
  Button,
  ErrorState,
  Field,
  Form,
  Select,
  SkeletonList,
} from '../ui';
import {
  cgCardStyle,
  cgPlainTextStyle,
  cgQuietStyle,
  cgStackStyle,
} from './company-gate.styles';

const MODE_KEY = {
  SEGREGATED: 'm19CoPmSegregated',
  COMBINED: 'm19CoPmCombined',
} as const;

/**
 * 🔴 OWNER DECISION 221 ANSWER 4 — «كل شركة تختار، التسعير والاعتماد بشخصين أو بالشخص نفسه، مثل
 * المكاتب».
 *
 * The choice in force is READ by whoever prepares or approves a price, because it decides whether
 * the approve button exists for the preparer. It is SET only by a holder of
 * `gate.pricing-mode.declare`: for everybody else the control is not on the screen at all, and
 * who set it and when is shown to both.
 */
export function CompanyPricingModePane({
  canDeclare,
}: {
  canDeclare: boolean;
}) {
  const { t, language } = useLanguage();
  const [view, setView] = useState<PricingModeView | null>(null);
  const [choice, setChoice] = useState<PricingApprovalMode>('SEGREGATED');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const got = await companyGetPricingMode();
        setView(got);
        setChoice(got?.mode ?? 'SEGREGATED');
        setLoadError(null);
      } catch (err) {
        setLoadError(actionErrorText(err, t, 'm19CoPmLoadError'));
      }
    })();
  }, [t]);

  async function save() {
    setBusy(true);
    setSaveError(null);
    setSaved(false);
    try {
      const got = await companyDeclarePricingMode(choice);
      setView(got);
      setChoice(got?.mode ?? choice);
      setSaved(true);
    } catch (err) {
      setSaveError(actionErrorText(err, t, 'm19CoPmError'));
    } finally {
      setBusy(false);
    }
  }

  if (loadError) return <ErrorState title={loadError} />;
  if (view === null) return <SkeletonList label={t('commonLoading')} />;

  const mode: PricingApprovalMode = view?.mode ?? 'SEGREGATED';
  const declaredAt = view?.declaredAt ?? null;

  return (
    <section style={cgStackStyle} data-testid="company-gate-pricing-mode">
      <p style={cgQuietStyle}>{t('m19CoPmIntro')}</p>
      <div style={cgCardStyle}>
        <p style={cgPlainTextStyle} data-pricing-mode={mode}>
          {t('m19CoPmCurrent', { الطريقة: t(MODE_KEY[mode]) })}
        </p>
        <p style={cgQuietStyle} data-pricing-mode-declared="">
          {declaredAt === null
            ? t('m19CoPmNeverDeclared')
            : t('m19CoPmDeclared', {
                الاسم: view?.declaredByName ?? t('commonEmptyField'),
                الوقت: formatDateTime(declaredAt, language),
              })}
        </p>
      </div>
      {canDeclare ? (
        <Form
          labels={{ mode: t('m19CoPmField') }}
          onValidSubmit={() => void save()}
          style={cgStackStyle}
          data-testid="company-gate-pricing-mode-form"
        >
          <Field label={t('m19CoPmField')} name="mode">
            {(fp) => (
              <Select
                {...fp}
                name="mode"
                value={choice}
                onChange={(e) => {
                  setChoice(e.target.value as PricingApprovalMode);
                  setSaved(false);
                }}
              >
                <option value="SEGREGATED">{t('m19CoPmSegregated')}</option>
                <option value="COMBINED">{t('m19CoPmCombined')}</option>
              </Select>
            )}
          </Field>
          <div>
            <Button
              type="submit"
              variant="primary"
              disabled={busy || choice === mode}
            >
              {t('m19CoPmSave')}
            </Button>
          </div>
          <ActionStatus
            outcome={saved ? t('m19CoPmSaved') : undefined}
            error={saveError ?? undefined}
            testId="company-gate-pricing-mode-status"
          />
        </Form>
      ) : null}
    </section>
  );
}
