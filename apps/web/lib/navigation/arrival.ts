'use client';

import { useCallback, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';
import { UNSAVED_PAPER_QUERY_KEY } from '../paper/unsaved-papers';

/**
 * A LINK THAT LEADS TO THE SCREEN THE READER IS ALREADY ON.
 *
 * A screen that takes its tab or its panel from the address once, when it is drawn, does not hear a link
 * pressed while it is open: the bell's item closed and nothing moved. So what the reader picked here
 * holds until he arrives again, by another address or by pressing the same link a second time.
 */
let presses = 0;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Said by a link that may lead to where the reader already stands: the address alone would not move. */
export function announceArrival(): void {
  presses += 1;
  for (const listener of [...listeners]) listener();
}

export const useArrivalPresses = (): number =>
  useSyncExternalStore(
    subscribe,
    () => presses,
    () => 0,
  );

/** What the reader picked since he arrived; `null` until he picks, and again when he arrives anew. */
export function usePickedSinceArrival<T>(): [T | null, (next: T) => void] {
  const address = new URLSearchParams(useSearchParams().toString());
  // A paper that was dealt with leaves the address. That is no arrival.
  address.delete(UNSAVED_PAPER_QUERY_KEY);
  const arrival = `${useArrivalPresses()}?${address.toString()}`;
  const [picked, setPicked] = useState<{ arrival: string; value: T } | null>(
    null,
  );
  const pick = useCallback(
    (value: T) => setPicked({ arrival, value }),
    [arrival],
  );
  return [picked?.arrival === arrival ? picked.value : null, pick];
}
