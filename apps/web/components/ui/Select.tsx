'use client';

import {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type SelectHTMLAttributes,
} from 'react';

import { DropdownPanel, type DropdownOption } from './DropdownPanel';
import { Icon } from './Icon';
import {
  dropdownArrow,
  dropdownFace,
  dropdownFaceText,
  dropdownNative,
  selectWrap,
} from './dropdown.styles';

/**
 * A closed box that opens a searchable list — the owner's request of 27 December 2026. Written
 * exactly like a `<select>`, with `<option>` children.
 *
 * The real `<select>` is still here, transparent, over the box: it holds the value, answers the
 * label, takes the keyboard focus and is what the browser asks about `required`. What is drawn and
 * pressed is the box beside it, so the browser's own list, which has no search, never opens.
 */
export function Select({
  invalid = false,
  style,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  const listId = useId();
  const native = useRef<HTMLSelectElement>(null);
  const face = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<{
    options: DropdownOption[];
    value: string;
    label: string;
  } | null>(null);
  const [shown, setShown] = useState({ text: '', value: '' });

  // Read off the element after every commit: the options may be any component that ends in one.
  const read = useCallback(() => {
    const el = native.current;
    if (!el) return;
    const text = el.selectedOptions[0]?.text ?? '';
    setShown((was) =>
      was.text === text && was.value === el.value
        ? was
        : { text, value: el.value },
    );
  }, []);
  useLayoutEffect(read);

  const disabled = Boolean(rest.disabled);
  function show() {
    const el = native.current;
    if (!el || el.disabled) return;
    setOpen({
      options: Array.from(el.options, (o) => ({
        value: o.value,
        label: o.text,
        disabled: o.disabled,
      })).filter((o) => !(o.disabled && o.value === '')),
      value: el.value,
      label: el.getAttribute('aria-label') ?? labelText(el.labels?.[0]),
    });
  }

  const close = useCallback((back: boolean) => {
    setOpen(null);
    if (back) native.current?.focus({ preventScroll: true });
  }, []);

  function pick(value: string) {
    const el = native.current;
    if (!el || el.value === value) return;
    el.value = value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLSelectElement>) {
    rest.onKeyDown?.(event);
    const types = event.key.length === 1 && !event.ctrlKey && !event.metaKey;
    if (
      types ||
      event.key === 'Enter' ||
      event.key === 'ArrowDown' ||
      event.key === 'ArrowUp'
    ) {
      event.preventDefault();
      show();
    }
  }

  return (
    <span data-dropdown="" style={selectWrap(style)}>
      <select
        {...rest}
        ref={native}
        onKeyDown={onKeyDown}
        onChange={(e) => {
          rest.onChange?.(e);
          read();
        }}
        data-dropdown-native=""
        style={dropdownNative}
      >
        {children}
      </select>
      <button
        ref={face}
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        data-dropdown-face=""
        onClick={() => (open ? close(true) : show())}
        style={dropdownFace({
          open: open !== null,
          invalid: invalid || rest['aria-invalid'] === true,
          disabled,
          placeholder: shown.value === '',
        })}
      >
        <span style={dropdownFaceText}>
          <bdi>{shown.text}</bdi>
        </span>
        <span style={dropdownArrow(open !== null)}>
          <Icon name="chevron" size={14} />
        </span>
      </button>
      {open ? (
        <DropdownPanel
          anchor={face}
          listId={listId}
          options={open.options}
          selected={[open.value]}
          label={open.label}
          onPick={pick}
          onClose={close}
        />
      ) : null}
    </span>
  );
}

/** The words of a label, without the options of a drop-down written inside it. */
function labelText(label: HTMLLabelElement | undefined): string {
  const words = label?.cloneNode(true) as HTMLLabelElement | undefined;
  words?.querySelectorAll('[data-dropdown]').forEach((el) => el.remove());
  return words?.textContent?.trim() ?? '';
}

/** What a caller says about a select's size and place is about the box, not about its paint. */
