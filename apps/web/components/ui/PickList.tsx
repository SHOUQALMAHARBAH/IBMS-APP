'use client';

import { useId, useMemo, useRef, useState } from 'react';

import { VISUALLY_HIDDEN } from './a11y.styles';
import type { DataAttributes } from './data-attributes';
import {
  pickBox,
  pickDetail,
  pickEmpty,
  pickMark,
  pickOption,
  pickOptionBody,
  pickScroll,
  pickSearch,
  pickSummary,
} from './design-system.styles';

/*
 * A CLOSED LIST, PICKED RATHER THAN TYPED, WITH A SEARCH BOX. Owner message 65 §2; owner
 * decision 166's standing principle: *«every field whose values the system already knows becomes
 * a picklist (sector, location, nationality …)»*, while *«names, detailed addresses, notes and
 * the art. 15/d declaration reason stay free text»*.
 *
 * ## ⛔ THIS IS NOT `EntitySearch`, AND THE LINE BETWEEN THEM IS WHERE THE VALUES LIVE
 *
 * `EntitySearch` asks the SERVER on every keystroke, because the thing being picked is a RECORD —
 * a customer, a policy, an insurer — and there are more of them than a screen can hold. It is
 * gated by a permission, it can come back empty beneath its own gate, and decision 170 governs
 * which route opens for whom.
 *
 * `PickList` is a list the screen ALREADY HAS: a reference table, an enum's labels, the office's
 * own branches. No request, no permission, no empty-beneath-a-gate. Searching it filters what is
 * already in memory.
 *
 * ⟶ Using one where the other belongs is the expensive mistake. A `PickList` over customers
 *   would hold every customer in the browser; an `EntitySearch` over the twelve Jordanian
 *   governorates would ask the server twelve times for a list that never changes.
 *
 * ## ⛔ IT DOES NOT MIGRATE ANY FIELD
 *
 * Owner message 65 §2 is explicit: *«this message builds the piece, not the migration»*. Turning
 * a free-text column into a picked one changes what a broker may enter and needs the list
 * ratified first — decision 166 says each new list goes to the owner on an answer sheet. So this
 * file ships with its usage and ⛔ no existing text input is converted here.
 *
 * ## THE SEARCH IS DIACRITIC- AND ALEF-INSENSITIVE, AND THAT IS NOT `canonicalNameTokens`
 *
 * ⚠️ `canonicalNameTokens` is a PERSON-NAME TRANSLITERATION ENGINE for sanctions screening whose
 * own header records three defects from being applied one level too wide, and measured, it folds
 * NEITHER ة/ه NOR أ/ا/إ. Reaching for it here would be the same mistake a fourth time.
 *
 * ⟶ `normalizeForSearch` below is deliberately small and local: it folds the three alef forms,
 *   ة→ه, ى→ي, strips Arabic diacritics, and lowercases. ⚠️ It folds ى→ي, which decision-167/3's
 *   company matcher deliberately does NOT — and the difference is the consequence: there, a fold
 *   decides whether two companies are the SAME LEGAL PERSON; here it decides whether a row stays
 *   visible while somebody types. A filter that shows one row too many costs nothing.
 */

/** Fold the differences a typist does not intend. ⛔ Filtering only — never identity. */
export function normalizeForSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[ً-ْٰـ]/g, '') // harakat, superscript alef, tatweel
    .replace(/[آأإٱ]/g, 'ا') // آ أ إ ٱ -> ا
    .replace(/ة/g, 'ه') // ة -> ه
    .replace(/ى/g, 'ي') // ى -> ي
    .trim();
}

export interface PickOption {
  value: string;
  /** What the reader sees. From the dictionary or a reference table. */
  label: string;
  /** A second line — a code, a region, a description. Searched as well as shown. */
  detail?: string;
}

export interface PickListProps extends DataAttributes {
  options: readonly PickOption[];
  /** Selected values. One entry for single select, any number for multi. */
  selected: readonly string[];
  onChange: (next: string[]) => void;
  multiple?: boolean;
  /** Names the list for a screen reader. */
  label: string;
  searchLabel: string;
  searchPlaceholder?: string;
  /** Shown when the search matches nothing. From the dictionary. */
  noMatchesLabel: string;
  /**
   * The «المحدَّد: {count} من {total}» line, for multi only. The CALLER interpolates it — ⛔ this
   * component does not touch the dictionary, so it cannot put a figure into a ratified sentence.
   */
  selectionSummary?: string;
  /** Rows shown before the box scrolls. */
  visibleRows?: number;
  testId?: string;
  /**
   * 🔴 THE SERVER REFUSED THIS FIELD — OWNER DECISION 176, ADDED 2026-12-15 (message 74 row 7f).
   *
   * A `<Field>`/`<input>` pair carries `aria-invalid` and `aria-describedby` so a refused field is
   * MARKED and points at the sentence under it. Converting such a field to a picker dropped both,
   * silently: the sentence still rendered and the control was no longer marked, so a screen reader
   * reached a refused field with nothing saying so.
   *
   * ⚠️ It is caught by `customers.spec.ts`'s decision-176 test and by nothing else — a
   * conversion that happened to land on a field no refusal names would have shipped unmarked.
   *
   * ⛔ THE MARK GOES ON THE OPTION GROUP, not on the outer box: `aria-invalid` on a plain `<div>`
   * is announced by nothing, and the `radiogroup`/`group` is this component's control.
   */
  invalid?: boolean;
  /** The id of the sentence that says what is wrong — decision 176's other half. */
  describedBy?: string;
}

export function PickList({
  options,
  selected,
  onChange,
  multiple = false,
  label,
  searchLabel,
  searchPlaceholder,
  noMatchesLabel,
  selectionSummary,
  visibleRows = 7,
  testId = 'pick-list',
  invalid,
  describedBy,
  ...dataAttributes
}: PickListProps) {
  const [query, setQuery] = useState('');
  const searchId = useId();
  const listRef = useRef<HTMLDivElement | null>(null);

  const matches = useMemo(() => {
    const q = normalizeForSearch(query);
    if (!q) return options;
    return options.filter((o) => {
      const haystack = normalizeForSearch(`${o.label} ${o.detail ?? ''}`);
      return haystack.includes(q);
    });
  }, [options, query]);

  const chosen = new Set(selected);

  const toggle = (value: string) => {
    if (!multiple) {
      onChange([value]);
      return;
    }
    const next = new Set(chosen);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    // ⚠️ ORDERED BY THE OPTION LIST, not by the order of clicking. Two readers who tick the same
    // boxes in a different order must produce the same value, or a diff of the record shows a
    // change nobody made.
    onChange(options.map((o) => o.value).filter((v) => next.has(v)));
  };

  return (
    <div style={pickBox} data-testid={testId} {...dataAttributes}>
      <label htmlFor={searchId} style={VISUALLY_HIDDEN}>
        {searchLabel}
      </label>
      <input
        id={searchId}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={searchPlaceholder}
        style={pickSearch}
        data-pick-search="true"
        /*
         * `aria-controls` points at the option list so a screen reader knows the box filters it.
         * ⛔ NOT a `role="combobox"` with `aria-activedescendant`: that pattern promises arrow-key
         * navigation through the options, and this is a plain filtered list of real controls that
         * Tab already walks. Claiming the role without the keyboard behaviour is worse than not
         * claiming it.
         */
        aria-controls={`${searchId}-list`}
      />
      <div
        id={`${searchId}-list`}
        ref={listRef}
        role={multiple ? 'group' : 'radiogroup'}
        aria-label={label}
        aria-invalid={invalid === undefined ? undefined : invalid}
        aria-describedby={describedBy}
        style={pickScroll(visibleRows)}
      >
        {matches.length === 0 ? (
          <p
            data-pick-empty="true"
            style={pickEmpty}
          >
            {noMatchesLabel}
          </p>
        ) : (
          matches.map((option, i) => {
            const isChosen = chosen.has(option.value);
            return (
              <button
                key={option.value}
                type="button"
                role={multiple ? 'checkbox' : 'radio'}
                aria-checked={isChosen}
                onClick={() => toggle(option.value)}
                data-pick-option={option.value}
                style={pickOption(i === matches.length - 1, isChosen)}
              >
                {/*
                 * ⛔ THE TICK IS A SHAPE, NOT A COLOUR. The chosen row's tint is a convenience;
                 * the mark is what says «chosen», which is the rule `fieldErrorStyle` learned
                 * when its border bar was added beside its colour.
                 */}
                <span
                  aria-hidden="true"
                  style={pickMark(multiple, isChosen)}
                >
                  {isChosen ? '✓' : ''}
                </span>
                <span style={pickOptionBody}>
                  <span>{option.label}</span>
                  {option.detail ? (
                    <span style={pickDetail}>{option.detail}</span>
                  ) : null}
                </span>
              </button>
            );
          })
        )}
      </div>
      {multiple && selectionSummary ? (
        <p
          data-pick-summary="true"
          style={pickSummary}
        >
          {selectionSummary}
        </p>
      ) : null}
    </div>
  );
}
