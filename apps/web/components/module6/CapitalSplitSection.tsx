'use client';

import { useEffect, useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  getCapitalSplit,
  setCapitalSplit,
  type CapitalSplit,
} from '../../lib/rfq/module-6-api';
import { Field, TextInput } from '../ui';
import { ActForm } from '../ui/ActForm';
import {
  m6HeadingStyle,
  m6ListStyle,
  m6QuietStyle,
  m6RowStyle,
  m6StackStyle,
} from './module6.styles';

/**
 * MODULE 6 PART 0 ITEM (f) — the paid-up capital per type, as v5 field 45 wants it shown.
 *
 * ⛔ THE RECORDED FIGURE IS NOT EDITED HERE AND THE SPLIT IS NEVER GUESSED. The boxes start
 * EMPTY for an office that has not split its capital — not halved, not pre-filled from the
 * licence's types — and «لم يُقسَّم بعد» is a state of its own, distinct from zero and zero.
 */
export function CapitalSplitSection({ canManage }: { canManage: boolean }) {
  const { t, language } = useLanguage();
  const [view, setView] = useState<CapitalSplit | null>(null);
  const [general, setGeneral] = useState('');
  const [life, setLife] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const next = await getCapitalSplit();
        setView(next);
        setGeneral(next.split?.generalAmount ?? '');
        setLife(next.split?.lifeAmount ?? '');
      } catch (err) {
        setError(actionErrorText(err, t, 'm6CapLoadError'));
      }
    })();
  }, [t]);

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const next = await setCapitalSplit({
        generalAmount: general.trim(),
        lifeAmount: life.trim(),
      });
      setView(next);
      setSaved(true);
    } catch (err) {
      setError(actionErrorText(err, t, 'm6CapSaveError'));
    } finally {
      setBusy(false);
    }
  }

  if (view === null && !error) return null;

  return (
    <section style={m6StackStyle} data-testid="capital-split">
      <h3 style={m6HeadingStyle}>{t('m6CapHeading')}</h3>
      {error ? <p role="alert">{error}</p> : null}
      {view ? (
        <>
          <p style={m6QuietStyle} data-testid="capital-split-total">
            {view.paidUpCapital === null
              ? t('m6CapNoCapital')
              : t('m6CapTotal', { المبلغ: view.paidUpCapital })}
          </p>
          <p style={m6QuietStyle} data-testid="capital-split-current">
            {view.split
              ? t('m6CapCurrent', {
                  عامة: view.split.generalAmount,
                  حياة: view.split.lifeAmount,
                  التاريخ: formatDate(view.split.since, language),
                })
              : t('m6CapNotSplit')}
          </p>
          {canManage && view.paidUpCapital !== null ? (
            <>
              <p style={m6QuietStyle}>{t('m6CapHint')}</p>
              {/*
                🔴 WALK 2 ROW 14 — THE BUTTON WORKS AND THE BOXES CARRY THE FLOOR.
                It read `disabled={general.trim() === '' || life.trim() === ''}`, which is the
                emptiness check `required` states and `Form` words under the right box.
              */}
              <ActForm
                labels={{
                  generalAmount: t('m6CapGeneral'),
                  lifeAmount: t('m6CapLife'),
                }}
                onValidSubmit={() => void save()}
                submitLabel={t('commonSave')}
                busy={busy}
                variant="secondary"
                style={m6RowStyle}
                submitTestId="capital-split-save"
              >
                <Field label={t('m6CapGeneral')} name="generalAmount" required>
                  {(props) => (
                    <TextInput
                      {...props}
                      name="generalAmount"
                      inputMode="decimal"
                      required
                      value={general}
                      onChange={(e) => setGeneral(e.target.value)}
                      data-testid="capital-split-general"
                    />
                  )}
                </Field>
                <Field label={t('m6CapLife')} name="lifeAmount" required>
                  {(props) => (
                    <TextInput
                      {...props}
                      name="lifeAmount"
                      inputMode="decimal"
                      required
                      value={life}
                      onChange={(e) => setLife(e.target.value)}
                      data-testid="capital-split-life"
                    />
                  )}
                </Field>
              </ActForm>
            </>
          ) : null}
          {saved ? (
            <p role="status" data-testid="capital-split-saved">
              {t('m6CapSaved')}
            </p>
          ) : null}
          {(view.history ?? []).length > 0 ? (
            <div data-testid="capital-split-history">
              <span style={m6QuietStyle}>{t('m6CapHistory')}</span>
              <ul style={m6ListStyle}>
                {view.history.map((entry) => (
                  <li key={`${entry.from}-${entry.to}`}>
                    {t('m6CapHistoryRow', {
                      عامة: entry.generalAmount,
                      حياة: entry.lifeAmount,
                      من: formatDate(entry.from, language),
                      إلى: formatDate(entry.to, language),
                    })}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
