'use client';

import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { useAuth } from '../auth/auth-context';

/**
 * OWNER DECISION 182/7 — «زرّ الرجوع يعيد القائمة بفلترها».
 *
 * A reader filters a list, opens a record and goes back: the list is as he left it. Opened from the
 * menu it starts clean, because then he is asking for the list and not returning to it.
 *
 * ⛔ Kept in this page's memory and nowhere else. What is typed into a search can be a customer's
 * name, so it goes neither into the address nor into the browser's storage, and it is given back
 * only to the person who typed it.
 */
const kept = new Map<string, { userId: string; value: unknown }>();
let returningTo: string | null = null;
/** The lists that stand on the screen now, and how many of their boxes. */
const standing = new Map<string, number>();

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    const path = window.location.pathname;
    // Back within a list that is open already (only its address changed) is no return to it.
    returningTo = standing.has(path) ? null : path;
  });
}

/** Said by the trail above a record: its links lead back to where the reader came from. */
export function announceReturn(href: string): void {
  returningTo = href.split('?')[0] ?? null;
}

export function useKeptOnReturn<T>(
  listPath: string,
  name: string,
  initial: T | (() => T),
): [T, Dispatch<SetStateAction<T>>] {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const key = `${listPath}|${name}`;
  const [value, setValue] = useState<T>(() => {
    const stored = kept.get(key);
    if (returningTo === listPath && stored && stored.userId === userId) {
      return stored.value as T;
    }
    return typeof initial === 'function' ? (initial as () => T)() : initial;
  });
  useEffect(() => {
    kept.set(key, { userId, value });
  }, [key, userId, value]);
  useEffect(() => {
    standing.set(listPath, (standing.get(listPath) ?? 0) + 1);
    return () => {
      const left = (standing.get(listPath) ?? 1) - 1;
      if (left > 0) standing.set(listPath, left);
      else standing.delete(listPath);
    };
  }, [listPath]);
  // After every box of the list took its value back: the next visit is a new one.
  useEffect(() => {
    if (returningTo === listPath) returningTo = null;
  }, [listPath]);
  return [value, setValue];
}
