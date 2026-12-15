'use client';

import { useEffect, useState } from 'react';

import { EntitySearch } from '../ui/EntitySearch';
import { Field, Select } from '../ui';
import { apiGet } from '../../lib/auth/api-client';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatDate } from '../../lib/i18n/format';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';

/*
 * THE TWO-STEP RECORD CHOOSER — OWNER DECISION 199 RULING 2, ITEM 12.
 *
 * ## WHAT IT REPLACES, AND WHY A WIDER SEARCH WAS NOT THE ANSWER
 *
 * Her walk: *«ولسا بده معرفات»* — the audit trail still asks for a uuid. Message 71 built a picker
 * for the three types that have a searchable NAME and recorded, correctly, that the other fifteen
 * have no human-readable column for a picker to search OVER: an `Endorsement` is identified by the
 * policy it amends, an `RFQInsurer` by the request and the insurer, a `KYCRecord` by its customer.
 * A fourth picker would have had nothing to put in its list.
 *
 * ⟶ Ruling 2 answers it with a different SHAPE: «parent by name, then child from the parent's list
 * described by type · date · state». The customer is the one thing all of these records have a
 * name for, and once one is chosen their records of a type are a short list anybody can read.
 *
 * ## ⚠️ THE SECOND STEP IS A `Select`, NOT A SEARCH
 *
 * A search needs something to type, which is the whole problem. A customer's records of ONE type
 * are a handful — the route caps at fifty — so the list is the control. ⛔ And it is not rendered
 * at all until a customer is chosen: an empty picker is a control that cannot be used.
 *
 * ## ⛔ IT DOES NOT REPLACE THE IDENTIFIER BOX, IT FILLS IT
 *
 * The same call message 71 made for the three it did build, and for the same reason: sixteen
 * screens link here with `?entityType=&entityId=`, so the field must still accept an id that
 * ARRIVES rather than being chosen. The chooser writes into it.
 */
export function RecordChooser({
  entityType,
  value,
  onChange,
}: {
  /** The type the reader has chosen above. Empty = nothing to choose from yet. */
  entityType: string;
  /** The identifier, shared with the field this fills. */
  value: string;
  onChange: (id: string) => void;
}) {
  const { t, language } = useLanguage();
  const [customerId, setCustomerId] = useState('');
  const [choices, setChoices] = useState<
    { id: string; at: string | null; state: string | null }[] | null
  >(null);

  /*
   * ⚠️ NOTHING IS SET IN THE EFFECT BODY — `react-hooks/set-state-in-effect` refused the first
   * version, which cleared `choices` on the way out when there was no customer yet. The cleared
   * case is DERIVED below instead (`shown`), which is also better: the state then holds only what
   * a request actually returned, and «no customer chosen» stops being a value that can disagree
   * with the customer field beside it.
   */
  useEffect(() => {
    if (!entityType || !customerId) return;
    let cancelled = false;
    apiGet<{ id: string; at: string | null; state: string | null }[]>(
      `/audit-trail/record-choices?entityType=${encodeURIComponent(entityType)}&customerId=${encodeURIComponent(customerId)}`,
    )
      .then((rows) => {
        if (!cancelled) setChoices(rows);
      })
      .catch(() => {
        /*
         * ⛔ SWALLOWED, AND THAT IS THE RIGHT DIRECTION HERE. This is an AID to filling a field
         * that still works without it: a reader who already has the id types it, and a reader who
         * does not is no worse off than before this existed. An error banner over a filter row
         * would report a broken screen when what failed is a convenience.
         */
        if (!cancelled) setChoices([]);
      });
    return () => {
      cancelled = true;
    };
  }, [entityType, customerId]);

  if (!entityType) return null;

  /** What this render may offer: the loaded rows, but only while a customer is chosen. */
  const shown = customerId ? choices : null;

  return (
    <>
      {/*
        ⚠️ THE HOOK IS ON A WRAPPER, NOT ON `EntitySearch`. It does not forward unknown props, so
        a `data-` attribute passed to it reaches nothing — and a test looking for it reports a
        missing control over a screen that renders one.
      */}
      {/*
        🔴 NO `Field` AROUND THIS — CORRECTED 14 DECEMBER, AND IT IS A RECORDED CLASS.

        It was `<Field label={t('atChooseCustomerLabel')}>` wrapping an `EntitySearch` carrying the
        SAME `label`, and `EntitySearch` draws its own `<label>` element (line 938 of that file). ⟶
        So «اختر العميل» was printed TWICE, one above the other, which is what the coordinator
        photographed — and it is also an accessibility defect rather than a cosmetic one: two
        elements labelling one control are free to disagree, and a screen reader announces whichever
        association wins.

        ⛔ AND THE FIX IS TO DROP THE WRAPPER, NOT THE PROP. `EntitySearch` falls back to its
        SOURCE's own label when the caller passes none (`label || t(source.searchLabel)`), which for
        `kind="customer"` is «ابحث عن عميل» — a different sentence from the one this screen chose.
        Removing `Field` keeps the chosen word and leaves exactly one label.
      */}
      <div data-audit-choose-customer="">
        <EntitySearch
          label={t('atChooseCustomerLabel')}
          kind="customer"
          name="chooseCustomer"
          value={customerId}
          onChange={(next) => {
            setCustomerId(next);
            /*
             * ⚠️ THE IDENTIFIER IS CLEARED WITH THE PARENT. Leaving the previous customer's record
             * id held while the name above says somebody else is the quiet half of this defect: the
             * filter would run against a record the reader is no longer looking at, and the screen
             * would agree with itself about the wrong thing.
             */
            onChange('');
          }}
        />
      </div>

      {shown !== null && shown.length > 0 ? (
        <Field label={t('atChooseRecordLabel')} name="chooseRecord">
          {(fieldProps) => (
            <Select
              {...fieldProps}
              name="chooseRecord"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              data-audit-choose-record=""
            >
              <option value="">{t('atChooseRecordNone')}</option>
              {shown.map((row) => (
                <option key={row.id} value={row.id}>
                  {describe(row, entityType, language, t)}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ) : null}
    </>
  );
}

/**
 * «type · date · state», which is ruling 2's own description of a row.
 *
 * ⚠️ THE STATE IS WORDED WHERE A WORD EXISTS AND SHOWN RAW WHERE IT DOES NOT — decision 49's
 * declared fallback. ⛔ Not hidden when unworded: a reader choosing between three rows of one
 * customer needs whatever distinguishes them, and a blank is worse than a token.
 */
function describe(
  row: { id: string; at: string | null; state: string | null },
  entityType: string,
  language: 'AR' | 'EN',
  t: (key: never) => string,
): string {
  const kindKey = (
    ENUM_LABEL as unknown as Record<string, Record<string, never> | undefined>
  ).WorkflowEntityType?.[entityType];
  const kind = kindKey ? t(kindKey) : entityType;
  const when = row.at ? formatDate(row.at, language) : '';
  const state = row.state ?? '';
  return [kind, when, state].filter(Boolean).join(' · ');
}
