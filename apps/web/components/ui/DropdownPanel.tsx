'use client';

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import { claimEscape } from './escape-claim';
import {
  dropdownList,
  dropdownOption,
  dropdownPlaced,
  dropdownSearch,
  dropdownTick,
} from './dropdown.styles';
import { pickDetail, pickEmpty, pickOptionBody } from './design-system.styles';
import { normalizeForSearch } from './normalize-for-search';

export interface DropdownOption {
  value: string;
  label: string;
  /** A second line — a code, a region. Searched as well as shown. */
  detail?: string;
  disabled?: boolean;
}

const EDGE = 8;
const ROOM_WANTED = 300;

interface Place {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

function placeBeside(box: DOMRect): Place {
  const wide = document.documentElement.clientWidth;
  const high = window.innerHeight;
  const width = Math.min(Math.max(box.width, 240), wide - 2 * EDGE);
  const rtl = document.documentElement.dir === 'rtl';
  const wanted = rtl ? box.right - width : box.left;
  const left = Math.min(Math.max(wanted, EDGE), wide - width - EDGE);
  const below = high - box.bottom - EDGE;
  const above = box.top - EDGE;
  return below >= ROOM_WANTED || below >= above
    ? { left, width, top: box.bottom + 4, maxHeight: Math.min(below, 360) }
    : {
        left,
        width,
        bottom: high - box.top + 4,
        maxHeight: Math.min(above, 360),
      };
}

/**
 * THE LIST THAT OPENS UNDER A CLOSED BOX — the owner's own request of 27 December 2026: every
 * drop-down in the system is a list one picks from, with no radio marks, and the box itself
 * becomes the search box that filters it while the list is open. `Select` and `PickList` are the two boxes that open it.
 *
 * It is drawn in the browser's top layer (`popover`), so neither a side panel nor a scrolling table
 * can cut it, while it stays inside its form in the document.
 */
export function DropdownPanel({
  anchor,
  options,
  selected,
  multiple = false,
  label,
  searchLabel,
  noMatchesLabel,
  footer,
  listId,
  onPick,
  onClose,
}: {
  anchor: RefObject<HTMLElement | null>;
  options: readonly DropdownOption[];
  selected: readonly string[];
  multiple?: boolean;
  label: string;
  searchLabel?: string;
  noMatchesLabel?: string;
  footer?: React.ReactNode;
  listId: string;
  onPick: (value: string) => void;
  /** `back` is true when the keyboard should return to the box. */
  onClose: (back: boolean) => void;
}) {
  const { t } = useLanguage();
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [place, setPlace] = useState<Place | null>(null);

  const wanted = normalizeForSearch(query);
  const matches = wanted
    ? options.filter((o) =>
        normalizeForSearch(`${o.label} ${o.detail ?? ''}`).includes(wanted),
      )
    : options;
  const [activeValue, setActiveValue] = useState<string | null>(
    selected[0] ?? null,
  );
  const usable = matches.filter((o) => !o.disabled);
  const active =
    usable.find((o) => o.value === activeValue) ?? usable[0] ?? null;

  useLayoutEffect(() => {
    const el = panel.current;
    el?.showPopover?.();
    const move = () => {
      if (anchor.current)
        setPlace(placeBeside(anchor.current.getBoundingClientRect()));
    };
    move();
    window.addEventListener('resize', move);
    window.addEventListener('scroll', move, true);
    return () => {
      window.removeEventListener('resize', move);
      window.removeEventListener('scroll', move, true);
    };
  }, [anchor]);

  const placed = place !== null;
  useEffect(() => {
    if (!placed) return;
    // On a touch screen the keyboard would cover the list; it opens when the search box is pressed.
    const touch = window.matchMedia('(pointer: coarse)').matches;
    (touch ? list : search).current?.focus({ preventScroll: true });
  }, [placed]);

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const at = event.target as Node;
      if (
        panel.current?.contains(at) ||
        search.current?.contains(at) ||
        anchor.current?.contains(at)
      )
        return;
      onClose(false);
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [anchor, onClose]);

  const optionId = (value: string) =>
    `${id}-${options.findIndex((o) => o.value === value)}`;
  const activeId = active ? optionId(active.value) : undefined;
  useEffect(() => {
    if (activeId)
      document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId, placed]);

  function pick(option: DropdownOption) {
    if (option.disabled) return;
    setActiveValue(option.value);
    onPick(option.value);
    if (!multiple) onClose(true);
  }

  function onKeyDown(event: ReactKeyboardEvent) {
    const at = active ? usable.indexOf(active) : -1;
    const step = (to: number) => {
      event.preventDefault();
      setActiveValue(usable[to]?.value ?? null);
    };
    if (event.key === 'ArrowDown') step(Math.min(at + 1, usable.length - 1));
    else if (event.key === 'ArrowUp') step(Math.max(at - 1, 0));
    else if (event.key === 'Enter') {
      event.preventDefault();
      if (active) pick(active);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      claimEscape(event.nativeEvent);
      onClose(true);
    } else if (event.key === 'Tab') onClose(true);
  }

  return (
    <>
      {/* The closed box turns into the search box: it lies over the box's own words. */}
      <input
        ref={search}
        type="text"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded
        aria-autocomplete="list"
        autoComplete="off"
        data-pick-search="true"
        aria-label={searchLabel ?? t('commonSearch')}
        aria-controls={listId}
        aria-activedescendant={activeId}
        placeholder={t('commonSearch')}
        value={query}
        onKeyDown={onKeyDown}
        onChange={(e) => {
          // What is typed here is a filter; the form around it is not told it changed.
          e.stopPropagation();
          setQuery(e.target.value);
          setActiveValue(null);
        }}
        style={dropdownSearch}
      />
      <div
        ref={panel}
        popover="manual"
        data-dropdown-panel=""
        onKeyDown={onKeyDown}
        // A press on the list is not a press on the label or the row the box sits in.
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
        }}
        style={dropdownPlaced(place)}
      >
        <div
          ref={list}
          id={listId}
          role="listbox"
          aria-label={label}
          aria-multiselectable={multiple || undefined}
          aria-activedescendant={activeId}
          tabIndex={-1}
          style={dropdownList}
        >
          {matches.map((option) => {
            const chosen = selected.includes(option.value);
            return (
              <div
                key={option.value}
                id={optionId(option.value)}
                role="option"
                aria-selected={chosen}
                aria-disabled={option.disabled || undefined}
                data-pick-option={option.value}
                onClick={() => pick(option)}
                onPointerMove={() => setActiveValue(option.value)}
                style={dropdownOption({
                  active: active?.value === option.value,
                  chosen,
                  disabled: Boolean(option.disabled),
                })}
              >
                <span style={pickOptionBody}>
                  <span dir="auto">{option.label}</span>
                  {option.detail ? (
                    <span style={pickDetail}>{option.detail}</span>
                  ) : null}
                </span>
                {chosen ? (
                  <span aria-hidden="true" style={dropdownTick}>
                    ✓
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
        {matches.length === 0 ? (
          <p role="status" data-pick-empty="true" style={pickEmpty}>
            {noMatchesLabel ?? t('commonNoMatches')}
          </p>
        ) : null}
        {footer}
      </div>
    </>
  );
}
