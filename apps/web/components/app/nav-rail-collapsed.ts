/*
 * IS THE RAIL COLLAPSED? Owner message 65 §3: *«The sidebar collapses and opens … and remembers
 * its state per person»*; the design system's `Sidebar` component.
 *
 * ## IT IS A SECOND STORE RATHER THAN A KEY INSIDE `nav-open-groups.ts`
 *
 * They look like one concern and are two. A GROUP decision is per group and the set grows as the
 * product grows; the RAIL is one boolean. Folding the boolean into that record would make
 * `NavGroupDecisions` a map whose keys are group labels EXCEPT for one that is not — and the
 * parser there drops any non-boolean value, so the first reader to add a non-boolean field would
 * find it silently discarded.
 *
 * ⟶ Same mechanism, separate key. Everything `nav-open-groups.ts`'s header says about WHY
 *   `useSyncExternalStore` applies here word for word, and it is worth repeating the short form
 *   because both defects are easy to reintroduce:
 *
 *     * Reading `localStorage` in a `useState` initialiser is a HYDRATION BUG — the server cannot
 *       see storage, so the first client render disagrees with the server HTML.
 *     * Adopting it in a mount effect trades that for `react-hooks/set-state-in-effect`, which
 *       this repo lints as an ERROR, and whose own message names the way out: subscribe to the
 *       external system. `localStorage` IS one.
 *
 * ## ⚠️ «PER PERSON» IS PER DEVICE, AND THAT IS STATED RATHER THAN GLOSSED
 *
 * The owner's words are «remembers its state per person». This remembers it per BROWSER, because
 * there is no route that stores a UI preference against a user and inventing one would be a
 * schema change, a permission question and a write path for a cosmetic setting.
 *
 * ⟶ The practical difference: the same person on a second machine starts expanded. Reported
 *   rather than hidden, and the same compromise `nav-open-groups.ts` already makes for groups —
 *   so the rail and its groups are at least consistent with each other about what they remember.
 */

const STORAGE_KEY = 'ibms.nav.railCollapsed';

let cache: boolean | null = null;
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    // Private mode, or storage disabled by policy. A collapsed rail is never worth an exception.
    return false;
  }
}

/**
 * The client snapshot.
 *
 * ⚠️ CACHED, and for a boolean that looks pointless until you read React's contract: it calls
 * this during render and requires the same VALUE back when nothing has changed. A boolean is
 * compared by value so a fresh read would be fine — the cache is here so the store does not touch
 * `localStorage` on every render of a component that is on every authenticated screen.
 */
export function getRailCollapsedSnapshot(): boolean {
  cache ??= read();
  return cache;
}

/** What the server renders. EXPANDED, deliberately: see the note below. */
export function getRailCollapsedServerSnapshot(): boolean {
  /*
   * ⛔ NOT «whatever the user last chose» — the server cannot know that, and this is the value the
   * SSR HTML is built with. Expanded is the safe default because a reader whose storage is empty
   * or blocked gets a rail with words in it rather than a column of unlabelled icons.
   */
  return false;
}

export function subscribeRailCollapsed(onChange: () => void): () => void {
  listeners.add(onChange);
  // `storage` fires for OTHER tabs only, which is exactly the case a local write cannot cover.
  // A null key means the whole store was cleared.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== STORAGE_KEY) return;
    cache = null;
    onChange();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function setRailCollapsed(collapsed: boolean): void {
  cache = collapsed;
  try {
    window.localStorage.setItem(STORAGE_KEY, collapsed ? 'true' : 'false');
  } catch {
    // The rail still collapses for this session; only persistence failed.
  }
  for (const listener of listeners) listener();
}

/** Test seam — drops the cached snapshot so the next read hits storage. */
export function resetRailCollapsedCacheForTests(): void {
  cache = null;
}
