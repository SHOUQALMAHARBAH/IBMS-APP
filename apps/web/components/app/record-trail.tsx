'use client';

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

/**
 * «العملاء › شركة النور › فرصة ٢٣ › طلب العروض» — THE RECORD TRAIL, owner message 66 §6.
 *
 * ## ⛔ WHY THIS IS NOT A SECOND BREADCRUMB
 *
 * `Breadcrumb.tsx` already renders one in the top bar, derived from the destination catalogue:
 * GROUP · SCREEN, which answers *which part of the product am I in*. §6 asks for something a
 * catalogue cannot know — the chain of RECORDS a reader walked to get here, by name.
 *
 * ⟶ So it EXTENDS that one rather than adding a second. Two breadcrumbs on one page is the same
 *   fact twice under two labels, which decision 153 ruling 1 removed from the opportunity card,
 *   and `Breadcrumb`'s own header already forbids the alternative in as many words: *«a
 *   `<Breadcrumb group="…" />` on each of 106 screens would be 106 strings free to disagree with
 *   the nav»*.
 *
 * ## WHY A CONTEXT RATHER THAN A PROP
 *
 * The crumb lives in the TOP BAR, which the design source puts it in and which is rendered by the
 * shell — a sibling of the page, not an ancestor of its data. A record screen is the only thing
 * that knows the customer's legal name and the opportunity's reference, and it cannot pass them
 * upward. ⛔ Lifting the names into the layout would mean the shell fetching records, which is
 * every screen's gated read done a second time by something with no gate.
 *
 * ## ⚠️ AND A CRUMB WITHOUT AN `href` IS PLAIN TEXT
 *
 * Owner decision 182 ruling 6, and §6's own words: *«each crumb a link, plain text where the
 * reader cannot open it»*. The screen decides, because the screen is what holds the reader's
 * permissions — and the LAST crumb is always plain text, because it is the page you are on.
 */
export interface RecordCrumb {
  /** The record's own name, already resolved. ⛔ Never an id — the design system forbids one. */
  label: string;
  /** The name is a number or a reference: it reads left to right (owner decision 233/3). */
  ltr?: boolean;
  /**
   * Where it opens. **Absent = this reader cannot open it**, so it renders as plain text.
   *
   * ⚠️ A crumb for a record whose NAME the reader could not read would not be here at all: the
   * screen only publishes what its own gated read returned.
   */
  href?: string;
}

interface RecordTrailValue {
  trail: readonly RecordCrumb[];
  publish: (trail: readonly RecordCrumb[]) => void;
}

const RecordTrailContext = createContext<RecordTrailValue>({
  trail: [],
  publish: () => undefined,
});

export function RecordTrailProvider({ children }: { children: ReactNode }) {
  const [trail, setTrail] = useState<readonly RecordCrumb[]>([]);
  const value = useMemo<RecordTrailValue>(
    () => ({ trail, publish: setTrail }),
    [trail],
  );
  return (
    <RecordTrailContext.Provider value={value}>
      {children}
    </RecordTrailContext.Provider>
  );
}

/** What the top bar renders. */
export function useRecordTrail(): readonly RecordCrumb[] {
  return useContext(RecordTrailContext).trail;
}

/**
 * A record screen publishes its own trail.
 *
 * ⚠️ IT CLEARS ON UNMOUNT, which is the half that matters: without it a reader who leaves
 * `/rfqs/abc` for `/leads` would carry «شركة النور › فرصة ٢٣ › طلب العروض» into the leads
 * screen's crumb — a trail describing a record they are no longer looking at, which is worse than
 * no trail because it reads as current.
 *
 * ⚠️ AND THE DEPENDENCY IS THE SERIALISED TRAIL, not the array. A caller building the array
 * inline (which every caller does) produces a new reference every render, and an effect keyed on
 * it would publish on every render — a setState loop. ⛔ `useMemo` at each call site would be the
 * same rule written out 3 times and forgotten the 4th.
 */
export function usePublishRecordTrail(trail: readonly RecordCrumb[]): void {
  const { publish } = useContext(RecordTrailContext);
  const key = JSON.stringify(trail);
  useEffect(() => {
    publish(JSON.parse(key) as RecordCrumb[]);
    return () => publish([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
