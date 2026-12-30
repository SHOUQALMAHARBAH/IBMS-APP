'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  listPaymentMeans,
  type MeansChoice,
  type PaymentMeans,
} from '../../lib/finance/money-api';
import {
  meansPartyLabel,
  PAYMENT_MEANS_LABEL,
} from '../../lib/finance/payment-means';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { Button } from '../ui/Button';
import { Field, TextInput } from '../ui/Field';
import { Note } from '../ui/Panels';
import { Select } from '../ui/Select';

/**
 * MODULE 8 item 3 — HOW A PAYMENT CAME OR WENT. Each means asks only for what it needs, and one the
 * office switched off is not offered. What it needs is the api's own answer, so the two cannot differ.
 */
export function useMeansFields(
  /** `insurer` is money an insurer paid in: its cheque is recorded on the day the bank collected it. */
  way: 'in' | 'out' | 'insurer',
) {
  const [choices, setChoices] = useState<MeansChoice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<PaymentMeans | ''>('');
  const [reference, setReference] = useState('');
  const [party, setParty] = useState('');

  const load = useCallback(async () => {
    try {
      setChoices(
        (await listPaymentMeans()).filter(
          (m) =>
            m.on &&
            (way === 'in' ||
              (way === 'out' ? m.outgoing : m.means !== 'post_dated_cheque')),
        ),
      );
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [way]);
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  // The commonest one first, where the office uses it.
  const first =
    choices?.find((m) => m.means === 'bank_transfer') ?? choices?.[0] ?? null;
  const chosen = choices?.find((m) => m.means === picked) ?? first;
  const needsReference =
    chosen !== null && (chosen.reference || (chosen.cheque && way === 'out'));
  /** A cheque that came in may be named by its number too: it is how the bank's statement shows it. */
  const asksReference = needsReference || chosen?.cheque === true;
  return {
    way,
    choices,
    failed,
    reload: load,
    chosen,
    asksReference,
    needsReference,
    pick: setPicked,
    reference,
    setReference,
    party,
    setParty,
    clear: () => {
      setReference('');
      setParty('');
    },
    /** What the api is sent: nothing this means does not ask for. */
    input: () => ({
      means: chosen?.means ?? '',
      ...(asksReference && reference.trim()
        ? { reference: reference.trim() }
        : {}),
      ...(chosen?.party && party.trim() ? { meansParty: party.trim() } : {}),
    }),
  };
}
export type MeansState = ReturnType<typeof useMeansFields>;

const referenceLabel = (state: MeansState): TranslationKey =>
  state.chosen?.cheque ? 'm8ChNumber' : 'm8MeansReference';

export function useMeansLabels(state: MeansState) {
  const { t } = useLanguage();
  return {
    means: t('m8MeansField'),
    reference: t(referenceLabel(state)),
    meansParty: t(meansPartyLabel(state.chosen?.means ?? '')),
  };
}

export function MeansFields({
  state,
  testId = 'means',
  ownReference,
}: {
  state: MeansState;
  testId?: string;
  /** A transfer to an insurer always carries the bank's reference, under its own words. */
  ownReference?: { label: TranslationKey; hint: TranslationKey };
}) {
  const { t } = useLanguage();
  const { chosen } = state;
  const mustRefer = state.needsReference || ownReference !== undefined;
  if (state.failed) {
    return (
      <Note tone="warning" role="alert">
        {t('m8MeansLoadError')}{' '}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void state.reload()}
        >
          {t('m8Retry')}
        </Button>
      </Note>
    );
  }
  return (
    <>
      <Field label={t('m8MeansField')} name="means" required>
        {(props) => (
          <Select
            {...props}
            name="means"
            required
            value={chosen?.means ?? ''}
            onChange={(e) => state.pick(e.target.value as PaymentMeans)}
            data-testid={testId}
          >
            {(state.choices ?? []).map((m) => (
              <option key={m.means} value={m.means}>
                {t(PAYMENT_MEANS_LABEL[m.means])}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {chosen?.party ? (
        <Field
          label={t(meansPartyLabel(chosen.means))}
          name="meansParty"
          required
        >
          {(props) => (
            <TextInput
              {...props}
              name="meansParty"
              required
              dir="auto"
              maxLength={120}
              value={state.party}
              onChange={(e) => state.setParty(e.target.value)}
              data-testid={`${testId}-party`}
            />
          )}
        </Field>
      ) : null}
      {state.asksReference || ownReference ? (
        <Field
          label={t(ownReference?.label ?? referenceLabel(state))}
          name="reference"
          hint={t(ownReference?.hint ?? 'm8MeansReferenceHint')}
          required={mustRefer}
        >
          {(props) => (
            <TextInput
              {...props}
              name="reference"
              required={mustRefer}
              dir="auto"
              maxLength={120}
              value={state.reference}
              onChange={(e) => state.setReference(e.target.value)}
              data-testid={`${testId}-reference`}
            />
          )}
        </Field>
      ) : null}
      {chosen?.cheque && state.way === 'insurer' ? (
        <Note tone="info" data-testid={`${testId}-cheque-collected`}>
          {t('m8MeansChequeCollected')}
        </Note>
      ) : null}
      {chosen?.cheque && state.way === 'out' ? (
        <Note tone="info" data-testid={`${testId}-cheque-first`}>
          {t('m8MeansChequeFirst')} <Link href="/cheques">{t('m8ChNav')}</Link>
        </Note>
      ) : null}
    </>
  );
}
