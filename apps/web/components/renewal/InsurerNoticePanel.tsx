'use client';

import { useState } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import {
  recordInsurerRenewalNotice,
  type RenewalCaseRecord,
  type RenewalTermRow,
  type TermKind,
} from '../../lib/renewal/renewal-api';
import { isAmount } from '../../lib/renewal/renewal-record';
import { PaperUpload } from '../paper/PaperUpload';
import {
  additionLabels,
  NO_ADDITIONS,
  NoticeNewTerms,
  type NewAmount,
} from './NoticeNewTerms';
import {
  ActForm,
  Field,
  Note,
  Select,
  SidePanel,
  TextArea,
  TextInput,
} from '../ui';
import { DateField } from '../ui/DateField';
import {
  rrCheckLabelStyle,
  rrCheckStyle,
  rrFieldsetStyle,
  rrFormStyle,
  rrLegendStyle,
  rrQuietStyle,
  rrSubHeadingStyle,
} from './renewal-record.styles';

/** What the api's own money rule accepts: digits, and up to three after the point. */
const MONEY_PATTERN = '[0-9]+([.][0-9]{1,3})?';

/** The stored words of one kind of term, each once, in the order the record lists them. */
function wordsOf(terms: readonly RenewalTermRow[], kind: TermKind): string[] {
  const words: string[] = [];
  for (const row of terms) {
    if (row.kind === kind && row.word !== null && !words.includes(row.word)) {
      words.push(row.word);
    }
  }
  return words;
}

/** The amount in force for a word — what its box opens with. */
function inForceAmounts(
  terms: readonly RenewalTermRow[],
  kind: TermKind,
): Record<string, string> {
  const amounts: Record<string, string> = {};
  for (const row of terms) {
    if (row.kind !== kind || row.word === null) continue;
    amounts[row.word] =
      row.old !== null && isAmount(row.old) ? row.old.trim() : '';
  }
  return amounts;
}

/** The words in force today — what is ticked when the panel opens. */
function inForceWords(
  terms: readonly RenewalTermRow[],
  kind: TermKind,
): string[] {
  return terms
    .filter((row) => row.kind === kind && row.word !== null && row.old !== null)
    .map((row) => row.word as string);
}

function nonEmpty(amounts: Record<string, string>): Record<string, string> {
  const kept: Record<string, string> = {};
  for (const [word, amount] of Object.entries(amounts)) {
    if (amount.trim() !== '') kept[word] = amount.trim();
  }
  return kept;
}

/** The amounts in force, with what was added under its own name. */
function withAdded(
  amounts: Record<string, string>,
  rows: readonly NewAmount[],
): Record<string, string> {
  return {
    ...amounts,
    ...Object.fromEntries(rows.map((row) => [row.name.trim(), row.amount])),
  };
}

/**
 * MODULE 18 ITEM 4 — the insurer's renewal notice, with the day it ARRIVED.
 *
 * A recorded notice is never rewritten: this panel only adds one. When the insurer wishes to renew
 * and states a premium, the offered terms are kept beside it — and they open as the policy's terms
 * IN FORCE ON ITS LAST DAY, because the api reads a sum, a limit or a peril left out of the offer
 * as one that got worse. The employee changes what the insurer changed and removes what is no
 * longer covered; he does not retype a schedule.
 *
 * ⛔ A peril and an extension are held as the Arabic word the policy stores, never as a code.
 */
export function InsurerNoticePanel({
  record,
  onClose,
  onSaved,
}: {
  record: RenewalCaseRecord;
  onClose: () => void;
  onSaved: (record: RenewalCaseRecord) => Promise<void> | void;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [receivedOn, setReceivedOn] = useState('');
  const [wishes, setWishes] = useState('');
  const [premium, setPremium] = useState('');
  const deductibleInForce = record.terms.find((r) => r.kind === 'DEDUCTIBLE');
  const [deductible, setDeductible] = useState(
    deductibleInForce?.old && isAmount(deductibleInForce.old)
      ? deductibleInForce.old.trim()
      : '',
  );
  const [sums, setSums] = useState(() =>
    inForceAmounts(record.terms, 'SUM_INSURED'),
  );
  const [limits, setLimits] = useState(() =>
    inForceAmounts(record.terms, 'LIMIT'),
  );
  const [perils, setPerils] = useState(() =>
    inForceWords(record.terms, 'PERIL'),
  );
  const [extensions, setExtensions] = useState(() =>
    inForceWords(record.terms, 'EXTENSION'),
  );
  const [exclusions, setExclusions] = useState(
    record.terms.find((r) => r.kind === 'EXCLUSIONS')?.old ?? '',
  );
  const [added, setAdded] = useState(NO_ADDITIONS);
  const [paper, setPaper] = useState<UploadedPaper | null>(null);

  const sumWords = wordsOf(record.terms, 'SUM_INSURED');
  const limitWords = wordsOf(record.terms, 'LIMIT');
  const perilWords = wordsOf(record.terms, 'PERIL');
  const extensionWords = wordsOf(record.terms, 'EXTENSION');

  const labels: Record<string, string> = {
    receivedOn: t('m18kFieldReceivedOn'),
    wishesToRenew: t('m18kFieldWishes'),
    premium: t('m18kFieldPremium'),
    deductible: t('m18kFieldDeductible'),
    sumsInsured: t('m18rTermSumInsured'),
    limits: t('m18rTermLimit'),
    namedPerils: t('m18kPerilsLegend'),
    extensions: t('m18kExtensionsLegend'),
    exclusions: t('m18kFieldExclusions'),
    paperId: t('m18kFieldPaper'),
  };
  sumWords.forEach((word, i) => {
    labels[`sum-${i}`] = t('m18kFieldSum', { البند: word });
  });
  limitWords.forEach((word, i) => {
    labels[`limit-${i}`] = t('m18kFieldLimit', { البند: word });
  });
  Object.assign(labels, additionLabels(added, t));
  const errors = useFieldErrors(labels);

  const wishesToRenew = wishes === 'yes';
  // The api keeps offered terms only beside a premium; without one there is nothing to compare.
  const withTerms = wishesToRenew && premium.trim() !== '';

  async function save() {
    setBusy(true);
    errors.clear();
    try {
      const saved = await recordInsurerRenewalNotice(record.id, {
        receivedOn,
        wishesToRenew,
        ...(withTerms
          ? {
              premium: premium.trim(),
              deductible: deductible.trim() || undefined,
              sumsInsured: nonEmpty(withAdded(sums, added.sums)),
              limits: nonEmpty(withAdded(limits, added.limits)),
              namedPerils: [
                ...perilWords.filter((w) => perils.includes(w)),
                ...added.perils,
              ],
              extensions: [
                ...extensionWords.filter((w) => extensions.includes(w)),
                ...added.extensions,
              ],
              exclusions: exclusions.trim() || undefined,
            }
          : {}),
        paperId: paper?.id,
      });
      await onSaved(saved as unknown as RenewalCaseRecord);
    } catch (err) {
      errors.capture(err, 'm18kActionError');
    } finally {
      setBusy(false);
    }
  }

  const toggle = (
    list: string[],
    set: (next: string[]) => void,
    word: string,
    on: boolean,
  ) =>
    set(
      on
        ? [...list.filter((w) => w !== word), word]
        : list.filter((w) => w !== word),
    );

  const amountBox = (
    name: string,
    label: string,
    value: string,
    onChange: (next: string) => void,
    testId: string,
    hint?: string,
  ) => (
    <Field
      key={name}
      label={label}
      name={name}
      hint={hint}
      error={errors.fieldError(name)}
    >
      {(props) => (
        <TextInput
          {...props}
          name={name}
          inputMode="decimal"
          pattern={MONEY_PATTERN}
          dir="ltr"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={testId}
        />
      )}
    </Field>
  );

  const wordChecks = (
    legend: string,
    words: string[],
    chosen: string[],
    set: (next: string[]) => void,
    testId: string,
  ) =>
    words.length === 0 ? null : (
      <fieldset style={rrFieldsetStyle} data-testid={testId}>
        <legend style={rrLegendStyle}>{legend}</legend>
        {words.map((word, i) => (
          <label key={word} style={rrCheckLabelStyle}>
            <input
              type="checkbox"
              style={rrCheckStyle}
              checked={chosen.includes(word)}
              onChange={(e) => toggle(chosen, set, word, e.target.checked)}
              data-testid={`${testId}-${i}`}
            />
            <bdi>{word}</bdi>
          </label>
        ))}
      </fieldset>
    );

  return (
    <SidePanel
      open
      heading={t('m18kActInsurerNotice')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={errors.banner}
      testId="renewal-insurer-notice-panel"
    >
      <p style={rrQuietStyle}>{t('m18kInsurerNeverRewritten')}</p>
      <ActForm
        labels={labels}
        serverError={errors.fieldError}
        onValidSubmit={save}
        submitLabel={t('m18kActInsurerNotice')}
        busyLabel={t('commonWorking')}
        busy={busy}
        variant="primary"
        style={rrFormStyle}
        submitTestId="renewal-insurer-notice-save"
      >
        <DateField
          label={t('m18kFieldReceivedOn')}
          name="receivedOn"
          required
          notFuture
          value={receivedOn}
          onChange={setReceivedOn}
          error={errors.fieldError('receivedOn')}
          testId="renewal-insurer-notice-received-on"
        />
        <Field
          label={t('m18kFieldWishes')}
          name="wishesToRenew"
          required
          error={errors.fieldError('wishesToRenew')}
        >
          {(props) => (
            <Select
              {...props}
              name="wishesToRenew"
              required
              value={wishes}
              onChange={(e) => setWishes(e.target.value)}
              data-testid="renewal-insurer-notice-wishes"
            >
              <option value="">{t('m18kChoose')}</option>
              <option value="yes">{t('m18kWishesYes')}</option>
              <option value="no">{t('m18kWishesNo')}</option>
            </Select>
          )}
        </Field>

        {wishesToRenew
          ? amountBox(
              'premium',
              t('m18kFieldPremium'),
              premium,
              setPremium,
              'renewal-insurer-notice-premium',
              t('m18kPremiumHint'),
            )
          : null}

        {withTerms ? (
          <>
            <h3 style={rrSubHeadingStyle}>{t('m18kOfferedHeading')}</h3>
            <Note
              tone="info"
              data-testid="renewal-insurer-notice-offered-intro"
            >
              {t('m18kOfferedIntro')}
            </Note>
            {amountBox(
              'deductible',
              t('m18kFieldDeductible'),
              deductible,
              setDeductible,
              'renewal-insurer-notice-deductible',
            )}
            {sumWords.map((word, i) =>
              amountBox(
                `sum-${i}`,
                t('m18kFieldSum', { البند: word }),
                sums[word] ?? '',
                (next) => setSums({ ...sums, [word]: next }),
                `renewal-insurer-notice-sum-${i}`,
              ),
            )}
            {limitWords.map((word, i) =>
              amountBox(
                `limit-${i}`,
                t('m18kFieldLimit', { البند: word }),
                limits[word] ?? '',
                (next) => setLimits({ ...limits, [word]: next }),
                `renewal-insurer-notice-limit-${i}`,
              ),
            )}
            {wordChecks(
              t('m18kPerilsLegend'),
              perilWords,
              perils,
              setPerils,
              'renewal-insurer-notice-perils',
            )}
            {wordChecks(
              t('m18kExtensionsLegend'),
              extensionWords,
              extensions,
              setExtensions,
              'renewal-insurer-notice-extensions',
            )}
            <NoticeNewTerms
              value={added}
              onChange={setAdded}
              terms={record.coverageTerms}
              held={{
                sums: sumWords,
                limits: limitWords,
                perils: perilWords,
                extensions: extensionWords,
              }}
              amountPattern={MONEY_PATTERN}
            />
            <Field
              label={t('m18kFieldExclusions')}
              name="exclusions"
              error={errors.fieldError('exclusions')}
            >
              {(props) => (
                <TextArea
                  {...props}
                  name="exclusions"
                  dir="auto"
                  rows={3}
                  maxLength={2000}
                  value={exclusions}
                  onChange={(e) => setExclusions(e.target.value)}
                  data-testid="renewal-insurer-notice-exclusions"
                />
              )}
            </Field>
          </>
        ) : null}

        <PaperUpload
          label={t('m18kFieldPaper')}
          name="paperId"
          value={paper}
          onChange={setPaper}
          error={errors.fieldError('paperId')}
          formAddress={`/renewal-cases/${record.id}`}
          testId="renewal-insurer-notice-paper"
        />
      </ActForm>
    </SidePanel>
  );
}
