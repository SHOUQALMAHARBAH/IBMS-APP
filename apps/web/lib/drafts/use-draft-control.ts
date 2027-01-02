'use client';

import { useEffect, useRef, type RefObject } from 'react';

import { registerDraftControl } from './draft-boxes';

/** For a control that is not a native box: how unsaved typing reads what is chosen in it, and gives it back. */
export function useDraftControl(
  element: RefObject<HTMLElement | null>,
  read: () => unknown,
  write: (value: unknown) => boolean,
): void {
  const now = useRef({ read, write });
  useEffect(() => {
    now.current = { read, write };
  });
  useEffect(() => {
    const at = element.current;
    if (!at) return;
    return registerDraftControl(at, {
      read: () => now.current.read(),
      write: (value) => now.current.write(value),
    });
  }, [element]);
}
