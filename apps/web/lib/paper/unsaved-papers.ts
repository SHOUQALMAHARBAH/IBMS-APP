/**
 * THE PAPERS A FORM ON THIS SCREEN HOLDS AND HAS NOT SAVED — owner decision 241/5.
 *
 * One list for the whole tab, written by the shared paper box alone. Three readers ask it:
 *
 *   - `Form`, whether a box inside it holds one, so that its save button says so;
 *   - `SidePanel`, before it closes over one;
 *   - the shell's guard, before the screen is left by a link or by the browser's «back».
 *
 * ⚠️ It knows only what is on the screen NOW. A paper left behind by a closed browser is the api's to
 * remember (`UnsavedPaper`), and the bell's to tell of.
 */
export interface HeldPaper {
  paperId: string;
  /** The box itself, to ask which form or panel it stands in. */
  node: () => HTMLElement | null;
  /** Deletes the paper from the store and empties its box. */
  remove: () => Promise<void>;
  /**
   * Not a paper but what was TYPED on a long record and not saved (an insurance application). The
   * same four ways out ask about it, in its own words, and its own save answers whether it was saved.
   */
  saveTyped?: () => Promise<boolean>;
  /** Not a paper: typed work of a whole screen, asked about in words of its own. */
  isWork?: true;
}

/** Somebody is leaving a form that holds a paper: asked once, answered by the shell's one dialog. */
export interface LeaveQuestion {
  papers: readonly HeldPaper[];
  leave: () => void;
}

const held = new Map<symbol, HeldPaper>();
const listeners = new Set<() => void>();
let question: LeaveQuestion | null = null;
let hosts = 0;
let version = 0;

function changed(): void {
  version += 1;
  for (const listener of [...listeners]) listener();
}

export function subscribeUnsavedPapers(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Moves with every change; for a reader that derives its own answer from the list. */
export const unsavedPapersVersion = (): number => version;

export function holdUnsavedPaper(paper: HeldPaper): () => void {
  const key = Symbol(paper.paperId);
  held.set(key, paper);
  changed();
  return () => {
    held.delete(key);
    changed();
  };
}

/** A screen whose typed work is not saved yet: whoever leaves it is asked, as for a paper. */
export const holdUnsavedWork = (): (() => void) =>
  holdUnsavedPaper({
    paperId: '',
    node: () => null,
    remove: () => Promise.resolve(),
    isWork: true,
  });

/** The papers held inside one piece of the screen; with `null`, everywhere on it. */
export function unsavedPapersWithin(scope: Element | null): HeldPaper[] {
  return [...held.values()].filter((paper) => {
    if (scope === null) return true;
    const node = paper.node();
    return node !== null && scope.contains(node);
  });
}

export const isUnsavedPaperHeld = (paperId: string): boolean =>
  [...held.values()].some((paper) => paper.paperId === paperId);

/**
 * Leaves at once when nothing is held there; asks otherwise.
 *
 * ⚠️ With no dialog mounted to ask through (a screen outside the shell, a component test) it leaves:
 * a question nobody can see would hold a panel open for good.
 */
export function leaveOrAsk(scope: Element | null, leave: () => void): void {
  const papers = unsavedPapersWithin(scope);
  if (papers.length === 0 || hosts === 0) {
    leave();
    return;
  }
  question = { papers, leave };
  changed();
}

export const leaveQuestion = (): LeaveQuestion | null => question;

export function closeLeaveQuestion(): void {
  question = null;
  changed();
}

/** The shell's dialog says that it is there to ask through. */
export function hostLeaveQuestions(): () => void {
  hosts += 1;
  return () => {
    hosts -= 1;
  };
}

/** The key a form's address carries for each paper that waits in it. The api writes the same one. */
export const UNSAVED_PAPER_QUERY_KEY = 'unsavedPaper';

/**
 * Whether two boxes are the same box of a form. A row of papers numbers its boxes (`docPaper0`,
 * `docPaper1`), and a form opened again starts with one row: the number is not part of the name.
 */
export const isSameBox = (a: string | null, b: string): boolean =>
  a !== null && a.replace(/\d+$/, '') === b.replace(/\d+$/, '');

/** Fired on a paper box when it offers a paper left behind, so that a step that hides it comes forward. */
export const PAPER_OFFER_EVENT = 'ibms:paper-offer';
