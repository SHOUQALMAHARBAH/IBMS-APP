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
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  companyDeclareChangeMode,
  companyGetChangeMode,
} from '../../lib/gate/gate-policy-company-api';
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
  cgHeadingStyle,
  cgPlainTextStyle,
  cgQuietStyle,
  cgStackStyle,
} from './company-gate.styles';

/** One choice of a company between one person and two: what it is called, and where it is kept. */
interface ModeChoice {
  words: {
    heading: TranslationKey;
    intro: TranslationKey;
    field: TranslationKey;
    never: TranslationKey;
    SEGREGATED: TranslationKey;
    COMBINED: TranslationKey;
  };
  byDefault: PricingApprovalMode;
  load: () => Promise<PricingModeView>;
  declare: (mode: PricingApprovalMode) => Promise<PricingModeView>;
  testId: string;
}

const PRICING: ModeChoice = {
  words: {
    heading: 'm17CmTabHeading',
    intro: 'm19CoPmIntro',
    field: 'm19CoPmField',
    never: 'm19CoPmNeverDeclared',
    SEGREGATED: 'm19CoPmSegregated',
    COMBINED: 'm19CoPmCombined',
  },
  byDefault: 'SEGREGATED',
  load: companyGetPricingMode,
  declare: companyDeclarePricingMode,
  testId: 'company-gate-pricing-mode',
};

/** MODULE 17 (owner decision 247/5) — «إعداد تختاره كل شركة لنفسها. الافتراضي بلا شخص ثانٍ.» */
const CHANGES: ModeChoice = {
  words: {
    heading: 'm17CmHeading',
    intro: 'm17CmIntro',
    field: 'm17CmField',
    never: 'm17CmNever',
    SEGREGATED: 'm17CmSegregated',
    COMBINED: 'm17CmCombined',
  },
  byDefault: 'COMBINED',
  load: companyGetChangeMode,
  declare: companyDeclareChangeMode,
  testId: 'company-gate-change-mode',
};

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
  canSeePricing,
  canSeeChanges,
}: {
  canDeclare: boolean;
  canSeePricing: boolean;
  canSeeChanges: boolean;
}) {
  return (
    <>
      {canSeePricing ? (
        <ModeCard choice={PRICING} canDeclare={canDeclare} />
      ) : null}
      {canSeeChanges ? (
        <ModeCard choice={CHANGES} canDeclare={canDeclare} />
      ) : null}
    </>
  );
}

function ModeCard({
  choice: { words, byDefault, load, declare, testId },
  canDeclare,
}: {
  choice: ModeChoice;
  canDeclare: boolean;
}) {
  const { t, language } = useLanguage();
  const [view, setView] = useState<PricingModeView | null>(null);
  const [choice, setChoice] = useState<PricingApprovalMode>(byDefault);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const got = await load();
        setView(got);
        setChoice(got?.mode ?? byDefault);
        setLoadError(null);
      } catch (err) {
        setLoadError(actionErrorText(err, t, 'm19CoPmLoadError'));
      }
    })();
  }, [t, load, byDefault]);

  async function save() {
    setBusy(true);
    setSaveError(null);
    setSaved(false);
    try {
      const got = await declare(choice);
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

  const mode: PricingApprovalMode = view?.mode ?? byDefault;
  const declaredAt = view?.declaredAt ?? null;

  return (
    <section style={cgStackStyle} data-testid={testId}>
      <h2 style={cgHeadingStyle}>{t(words.heading)}</h2>
      <p style={cgQuietStyle}>{t(words.intro)}</p>
      <div style={cgCardStyle}>
        <p style={cgPlainTextStyle} data-pricing-mode={mode}>
          {t('m19CoPmCurrent', { الطريقة: t(words[mode]) })}
        </p>
        <p style={cgQuietStyle} data-pricing-mode-declared="">
          {declaredAt === null
            ? t(words.never)
            : t('m19CoPmDeclared', {
                الاسم: view?.declaredByName ?? t('commonEmptyField'),
                الوقت: formatDateTime(declaredAt, language),
              })}
        </p>
      </div>
      {canDeclare ? (
        <Form
          labels={{ mode: t(words.field) }}
          onValidSubmit={() => void save()}
          style={cgStackStyle}
          data-testid={`${testId}-form`}
        >
          <Field label={t(words.field)} name="mode">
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
                <option value="SEGREGATED">{t(words.SEGREGATED)}</option>
                <option value="COMBINED">{t(words.COMBINED)}</option>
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
            testId={`${testId}-status`}
          />
        </Form>
      ) : null}
    </section>
  );
}
