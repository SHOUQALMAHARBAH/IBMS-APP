'use client';

import { useCallback, useContext, useId, useRef, useState } from 'react';

import { useDraftControl } from '../../lib/drafts/use-draft-control';
import { announceEdited } from '../../lib/i18n/edited-field';
import { useLanguage } from '../../lib/i18n/language-context';
import type { DataAttributes } from './data-attributes';
import { pickSummary } from './design-system.styles';
import { DropdownPanel } from './DropdownPanel';
import { FormErrors } from './form-errors';
import {
  dropdownArrow,
  dropdownFace,
  dropdownFaceText,
  dropdownNative,
  dropdownWrap,
} from './dropdown.styles';
import { Icon } from './Icon';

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

export { normalizeForSearch } from './normalize-for-search';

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
  searchLabel?: string;
  /** Shown when the search matches nothing. From the dictionary. */
  noMatchesLabel?: string;
  /**
   * The «المحدَّد: {count} من {total}» line, for multi only. The CALLER interpolates it — ⛔ this
   * component does not touch the dictionary, so it cannot put a figure into a ratified sentence.
   */
  selectionSummary?: string;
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
   * ⛔ THE MARK GOES ON THE CLOSED BOX: it is this component's control and what the keyboard is on.
   */
  invalid?: boolean;
  /** The id of the sentence that says what is wrong — decision 176's other half. */
  describedBy?: string;
  /** With `required`, the form's own check covers this box as it covers every other. */
  name?: string;
  required?: boolean;
  disabled?: boolean;
}

export function PickList({
  options,
  selected,
  onChange,
  multiple = false,
  label,
  searchLabel,
  noMatchesLabel,
  selectionSummary,
  testId = 'pick-list',
  invalid,
  describedBy,
  name,
  required,
  disabled,
  ...dataAttributes
}: PickListProps) {
  const { t } = useLanguage();
  const form = useContext(FormErrors);
  const listId = useId();
  const box = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback((back: boolean) => {
    setOpen(false);
    if (back) box.current?.focus({ preventScroll: true });
  }, []);

  useDraftControl(
    box,
    () => selected,
    (value) => {
      if (!Array.isArray(value)) return true;
      const known = value.filter((v) => options.some((o) => o.value === v));
      if (known.length < value.length) return false;
      onChange(known as string[]);
      return true;
    },
  );

  const chosen = options.filter((o) => selected.includes(o.value));
  const text = chosen.map((o) => o.label).join('، ');

  function pick(value: string) {
    if (name) form?.clear(name);
    announceEdited(box.current);
    if (!multiple) {
      onChange([value]);
      return;
    }
    const next = new Set(selected);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    // ⚠️ ORDERED BY THE OPTION LIST, not by the order of clicking. Two readers who tick the same
    // boxes in a different order must produce the same value, or a diff of the record shows a
    // change nobody made.
    onChange(options.map((o) => o.value).filter((v) => next.has(v)));
  }

  return (
    <div style={dropdownWrap} data-testid={testId} {...dataAttributes}>
      <button
        ref={box}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={text ? `${label}: ${text}` : label}
        aria-required={required || undefined}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        disabled={disabled}
        data-pick-open=""
        data-draft-box={name ?? label}
        data-pick-chosen={String(selected)}
        onClick={() => setOpen((was) => !was)}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        style={dropdownFace({
          open,
          invalid: Boolean(invalid),
          disabled: Boolean(disabled),
          placeholder: text === '',
        })}
      >
        <span style={dropdownFaceText}>
          <bdi>{text || t('m3Choose')}</bdi>
        </span>
        <span style={dropdownArrow(open)}>
          <Icon name="chevron" size={14} />
        </span>
      </button>
      {name ? (
        <input
          name={name}
          required={required}
          value={String(selected)}
          onChange={() => undefined}
          onFocus={() => box.current?.focus()}
          tabIndex={-1}
          aria-hidden="true"
          data-chosen-from-list=""
          style={dropdownNative}
        />
      ) : null}
      {open ? (
        <DropdownPanel
          anchor={box}
          listId={listId}
          options={options}
          selected={selected}
          multiple={multiple}
          label={label}
          searchLabel={searchLabel}
          noMatchesLabel={noMatchesLabel}
          footer={
            multiple && selectionSummary ? (
              <p data-pick-summary="true" style={pickSummary}>
                {selectionSummary}
              </p>
            ) : null
          }
          onPick={pick}
          onClose={close}
        />
      ) : null}
    </div>
  );
}
