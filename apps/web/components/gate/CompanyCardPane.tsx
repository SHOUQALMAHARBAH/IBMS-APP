'use client';

import { useEffect, useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  companyGetCard,
  companySaveCard,
  type CompanyCard,
} from '../../lib/gate/gate-policy-company-api';
import {
  ActionStatus,
  Button,
  ErrorState,
  Field,
  Form,
  FormCell,
  FormGrid,
  PickList,
  SkeletonList,
  TextInput,
} from '../ui';
import {
  cgHeadingStyle,
  cgQuietStyle,
  cgTightStackStyle,
  ciStackStyle,
} from './company-gate.styles';

/** 0 is Sunday, as the calendar the api counts with. */
const DAYS: readonly TranslationKey[] = [
  'calDaySunday',
  'calDayMonday',
  'calDayTuesday',
  'calDayWednesday',
  'calDayThursday',
  'calDayFriday',
  'calDaySaturday',
];
const EMAILS = [
  { key: 'email', label: 'm19CiCardEmail' },
  { key: 'quotationEmail', label: 'm19CiCardQuotationEmail' },
  { key: 'claimsEmail', label: 'm19CiCardClaimsEmail' },
] as const;

/**
 * MODULE 19 PART 2 ITEM 14 — what the company's offices read of it, and the days it does not work.
 *
 * Its rest days are what an answer awaited from it is counted in, on the office's side. None chosen
 * leaves each office counting on its own calendar, and the screen says so. Its name is the platform's
 * record, so it is shown and not typed.
 */
export function CompanyCardPane() {
  const { t, language } = useLanguage();
  const [card, setCard] = useState<CompanyCard | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        setCard(await companyGetCard());
        setLoadError(null);
      } catch (err) {
        setLoadError(actionErrorText(err, t, 'm19CiCardLoadError'));
      }
    })();
  }, [t]);

  if (loadError) return <ErrorState title={loadError} />;
  if (card === undefined) return <SkeletonList label={t('commonLoading')} />;
  if (card === null) return <ErrorState title={t('m19CiCardLoadError')} />;

  const set = (patch: Partial<CompanyCard>) => {
    setCard({ ...card, ...patch });
    setSaved(false);
  };
  const rest = card.companyRestDays ?? [];

  async function save(value: CompanyCard) {
    const text = (v: string | null) => (v ?? '').trim() || null;
    setBusy(true);
    setSaveError(null);
    setSaved(false);
    try {
      setCard(
        await companySaveCard({
          address: text(value.address),
          phone: text(value.phone),
          email: text(value.email),
          website: text(value.website),
          quotationEmail: text(value.quotationEmail),
          claimsEmail: text(value.claimsEmail),
          companyRestDays: value.companyRestDays ?? [],
        }),
      );
      setSaved(true);
    } catch (err) {
      setSaveError(actionErrorText(err, t, 'm19CiCardError'));
    } finally {
      setBusy(false);
    }
  }

  const name =
    language === 'AR'
      ? card.legalNameAr || card.legalName
      : card.legalName || card.legalNameAr;
  return (
    <section style={ciStackStyle} data-testid="company-card">
      <h2 style={cgHeadingStyle}>
        <bdi>{name}</bdi>
      </h2>
      <Form
        labels={{
          address: t('m19CiCardAddress'),
          phone: t('m19CiCardPhone'),
          website: t('m19CiCardWebsite'),
          ...Object.fromEntries(EMAILS.map((b) => [b.key, t(b.label)])),
        }}
        onValidSubmit={() => void save(card)}
        style={ciStackStyle}
        data-testid="company-card-form"
      >
        <FormGrid>
          <FormCell>
            <Field label={t('m19CiCardAddress')} name="address">
              {(fp) => (
                <TextInput
                  {...fp}
                  name="address"
                  dir="auto"
                  maxLength={500}
                  value={card.address ?? ''}
                  onChange={(e) => set({ address: e.target.value })}
                />
              )}
            </Field>
          </FormCell>
          <FormCell span={6}>
            <Field label={t('m19CiCardPhone')} name="phone">
              {(fp) => (
                <TextInput
                  {...fp}
                  name="phone"
                  type="tel"
                  dir="ltr"
                  minLength={5}
                  maxLength={40}
                  value={card.phone ?? ''}
                  onChange={(e) => set({ phone: e.target.value })}
                />
              )}
            </Field>
          </FormCell>
          {EMAILS.map((box) => (
            <FormCell span={6} key={box.key}>
              <Field label={t(box.label)} name={box.key}>
                {(fp) => (
                  <TextInput
                    {...fp}
                    name={box.key}
                    type="email"
                    dir="ltr"
                    maxLength={200}
                    value={card[box.key] ?? ''}
                    onChange={(e) => set({ [box.key]: e.target.value })}
                  />
                )}
              </Field>
            </FormCell>
          ))}
          <FormCell span={6}>
            <Field label={t('m19CiCardWebsite')} name="website">
              {(fp) => (
                <TextInput
                  {...fp}
                  name="website"
                  type="text"
                  dir="ltr"
                  maxLength={300}
                  value={card.website ?? ''}
                  onChange={(e) => set({ website: e.target.value })}
                />
              )}
            </Field>
          </FormCell>
          <FormCell>
            <div style={cgTightStackStyle}>
              <span>{t('m19CiRestDays')}</span>
              <PickList
                multiple
                label={t('m19CiRestDays')}
                searchLabel={t('m19CoPrListSearch')}
                noMatchesLabel={t('commonNoMatches')}
                options={DAYS.map((key, i) => ({
                  value: String(i),
                  label: t(key),
                }))}
                selected={rest.map(String)}
                onChange={(next) => set({ companyRestDays: next.map(Number) })}
                testId="company-rest-days"
              />
              <p style={cgQuietStyle}>
                {t(rest.length === 0 ? 'm19CiRestNone' : 'm19CiRestHint')}
              </p>
            </div>
          </FormCell>
        </FormGrid>
        <div>
          <Button
            type="submit"
            variant="primary"
            disabled={busy || rest.length > 6}
            disabledReason={rest.length > 6 ? t('m19CiRestTooMany') : undefined}
            data-testid="company-card-save"
          >
            {t('m19CiCardSave')}
          </Button>
        </div>
        <ActionStatus
          outcome={saved ? t('m19CiCardSaved') : undefined}
          error={saveError ?? undefined}
          testId="company-card-status"
        />
      </Form>
    </section>
  );
}
