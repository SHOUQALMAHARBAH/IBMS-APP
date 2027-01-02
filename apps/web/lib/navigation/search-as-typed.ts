'use client';

import { useCallback, useEffect, useRef } from 'react';

/** Long enough that a word is asked about once, short enough that nobody waits for it. */
const QUIET_MS = 350;

/**
 * A list follows what is typed in its search box, without waiting for the button. One letter says too
 * little to ask about; an emptied box brings the whole list back.
 */
export function useSearchAsTyped(
  typed: string,
  applied: string,
  apply: (term: string) => void,
): void {
  const act = useRef(apply);
  useEffect(() => {
    act.current = apply;
  });
  useEffect(() => {
    const term = typed.trim();
    if (term === applied.trim() || term.length === 1) return;
    const timer = setTimeout(() => act.current(term), QUIET_MS);
    return () => clearTimeout(timer);
  }, [typed, applied]);
}

/**
 * Only the newest question may answer. `const mine = ask()` before the read, `if (!mine()) return`
 * after it: a first, slower answer never covers the list somebody has already searched again.
 */
export function useNewestAnswer(): () => () => boolean {
  const newest = useRef(0);
  return useCallback(() => {
    const mine = (newest.current += 1);
    return () => newest.current === mine;
  }, []);
}
