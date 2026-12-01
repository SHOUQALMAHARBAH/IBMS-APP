import {
  SCREEN_PERMISSION_SETS,
  type ScreenPermissionSet,
} from './screen-permission-sets.generated';
import { MAKER_CHECKER_PAIR_CODES } from './maker-checker-pair-codes';

/**
 * 🔴 OWNER DECISION 171 — «أعطِ الشاشة كاملة», AND ITS REMOVAL, PER SCREEN.
 *
 * On the roles screen, one control grants a screen WHOLE and another takes it away. The map it
 * works over is generated from the code — see `scripts/generate-screen-permission-sets.mjs` for
 * why a browser cannot derive the half that lives inside React components, and
 * `npm run check:screen-permissions` for the guard that keeps it true.
 *
 * ✅ DECISION 171's PAPER LANDED 2026-12-01 at `docs/decision-171-grant-whole-screen.md`, and
 * this note is what it replaced. It read *«⚠️ DECISION 171 HAS NO PAPER IN `docs/` YET … the
 * paper is owed and the citation is declared in `decision-index-fit.py`'s `KNOWN_MISSING`, which
 * goes red the day the file lands»* — and that is exactly what happened: the file landed, the
 * gate named the stale declaration, and `KNOWN_MISSING` is empty again. The paper carries HER
 * verbatim text, including the sentence this control is built from, «حلو الحل اللي بالنص خلينا
 * نعتمده هيك افضل بتضل منفصلة بس اذا بده المكتب يعطيه للموظف شاشة كاملة بيقدر».
 *
 * ## ⛔ THE THREE THINGS THIS DELIBERATELY IS NOT
 *
 * **Not a subscription.** Granting a screen ticks its boxes at that instant and stores nothing.
 * So a code added to a screen NEXT MONTH lands with no roles — decision 131 — rather than
 * appearing in every role that took the screen before it existed. Her ruling says so in as many
 * words, and the alternative is a grant nobody made.
 *
 * **Not a bypass of segregation of duties.** A screen's set can contain BOTH halves of a
 * maker/checker pair, and granting it grants both — which is correct, because a role is not a
 * person. What it does NOT do is let one person perform both halves: that is enforced at run time
 * by the api, and `pairsWithinScreen` is what puts the line under the control saying so.
 *
 * **Not a new kind of grant.** It writes to the same selected-code set the matrix writes to, and
 * saving goes through the same `PATCH /rbac/roles/:id/permissions`. There is nothing here the
 * administrator could not have done by ticking the boxes one at a time; the control is a
 * convenience, and so it can never be an escalation.
 */

export type { ScreenPermissionSet };
export { SCREEN_PERMISSION_SETS };

/** Every screen that has at least one code to give. `/` has none — everybody reaches the home page. */
export function screensWithCodes(): readonly (ScreenPermissionSet & {
  href: string;
})[] {
  return Object.entries(SCREEN_PERMISSION_SETS)
    .filter(([, set]) => set.codes.length > 0)
    .map(([href, set]) => ({ href, ...set }));
}

export type ScreenGrantState = 'all' | 'some' | 'none';

/**
 * How much of a screen a role currently holds.
 *
 * ⚠️ THREE STATES RATHER THAN A BOOLEAN, because the one that matters is the middle one: a role
 * holding four of a screen's six codes is the state an administrator wants to see, and a tick box
 * would round it to «no» and then to «yes» the moment they pressed it.
 */
export function screenGrantState(
  selected: ReadonlySet<string>,
  href: string,
): ScreenGrantState {
  const set = SCREEN_PERMISSION_SETS[href];
  if (!set || set.codes.length === 0) return 'none';
  const held = set.codes.filter((c) => selected.has(c)).length;
  if (held === 0) return 'none';
  return held === set.codes.length ? 'all' : 'some';
}

/**
 * The screen's codes added to what the role already holds.
 *
 * ⛔ A NEW SET, never a mutation of the caller's: the roles screen keeps the selection in React
 * state and compares it by identity to decide whether anything is unsaved.
 */
export function grantScreen(
  selected: ReadonlySet<string>,
  href: string,
): Set<string> {
  const next = new Set(selected);
  for (const code of SCREEN_PERMISSION_SETS[href]?.codes ?? []) next.add(code);
  return next;
}

/**
 * The screen's codes removed.
 *
 * ⚠️ AND A CODE SHARED WITH ANOTHER SCREEN GOES TOO, which is the honest reading of «take the
 * screen away» and is worth stating because it surprises. `customer.read` is on nine screens; an
 * administrator removing `/customers` from a role removes it, and the other eight screens become
 * partial. The alternative — keeping a code because some other screen also wants it — would make
 * «remove» mean something different on every row, and would leave a reader holding a screen the
 * control claims to have taken away.
 *
 * The three-state indicator is what makes this visible rather than silent: the other eight rows
 * change from «all» to «some» in the same render.
 */
export function revokeScreen(
  selected: ReadonlySet<string>,
  href: string,
): Set<string> {
  const next = new Set(selected);
  for (const code of SCREEN_PERMISSION_SETS[href]?.codes ?? []) next.delete(code);
  return next;
}

/** Screens whose codes a given code appears on — for the «this is shared» note. */
export function screensSharing(code: string): readonly string[] {
  return Object.entries(SCREEN_PERMISSION_SETS)
    .filter(([, set]) => set.codes.includes(code))
    .map(([href]) => href);
}

/**
 * The maker/checker pairs wholly inside one screen's set.
 *
 * ⚠️ WHOLLY — both halves. A screen carrying only the maker half of a pair raises no question:
 * granting it cannot put two halves in one role, because the other half is not there to grant.
 */
export function pairsWithinScreen(
  href: string,
): readonly (readonly [string, string])[] {
  const codes = new Set(SCREEN_PERMISSION_SETS[href]?.codes ?? []);
  return MAKER_CHECKER_PAIR_CODES.filter(
    ([maker, checker]) => codes.has(maker) && codes.has(checker),
  );
}
