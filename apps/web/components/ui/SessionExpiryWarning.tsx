'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { Button } from './Button';
import type { DataAttributes } from './data-attributes';
import {
  sessionWarning,
  sessionWarningAction,
  sessionWarningBody,
  sessionWarningHeading,
} from './design-system.styles';

/*
 * TELL THE READER BEFORE THE SESSION ENDS, NOT AFTER. Owner message 65 §2's «Session-expiry
 * warning before the session ends».
 *
 * ## 🔴 IT IS ON NO SCREEN, AND THAT IS A RECORDED DECISION RATHER THAN AN OVERSIGHT
 *
 * Owner message 66 §9 asked for exactly this to be settled: *«`SessionExpiryWarning` is not wired
 * — remove it or keep it unused, say which and why.»* **It is KEPT, unused**, for three measured
 * reasons and one that is a judgement:
 *
 *   1. **THE GAP IT FILLS IS REAL AND NOTHING ELSE FILLS IT.** The shipped mechanism is
 *      `useIdleTimer` + `IdleLockOverlayHost`, which the ROOT LAYOUT renders on every screen —
 *      and it appears **AT** the ceiling, never before it. So a reader who steps away mid-form
 *      gets no warning at all; they come back to a lock screen, and `stepUp` takes a password and
 *      not their half-typed form. Deleting this removes the only built answer to that.
 *
 *   2. **AND THE API REALLY DOES REVOKE, WHICH WAS CHECKED RATHER THAN QUOTED.**
 *      `SessionService.validateAndTouch` calls `revoke(sessionId, 'idle_timeout')` and throws —
 *      so the sentence below is TRUE of the server. ⚠️ What it does NOT say, and now does, is that
 *      the WEB nevertheless shows a LOCK first: `useIdleTimer` locks at `idleTimeoutMinutes` and
 *      calls `onHardLogout` only after a further grace. Two mechanisms on one clock, and
 *      reconciling them is exactly the design decision that has to come before wiring this.
 *
 *   3. **WIRING IT IS THAT DECISION, AND §9 ASKS FOR A REPORT.** Where this sits relative to the
 *      lock overlay, and whether «stay signed in» is offered at all given there is no extend
 *      route, are not an engineer's to settle inside a batch whose rule is «change how screens
 *      look, never what they do».
 *
 *   4. `PeriodPicker` sets the precedent in the same section: a built piece with no screen waits.
 *      ⚠️ `check:dead-helpers` does not flag either, because both are EXPORTED from
 *      `components/ui/index.ts` — stated here so the absence of a failing gate is not mistaken
 *      for evidence that nothing is unwired.
 *
 * ## WHY THIS IS WORTH A COMPONENT
 *
 * `docs/auth-mfa-session.md` is the authority and it records two ceilings: `idleExpiresAt` moves
 * forward on each authenticated request, `absoluteExpiresAt` never moves (12h), and **either
 * elapsing REVOKES the session on the SERVER** — verified at `session.service.ts`, which calls
 * `revoke(sessionId, 'idle_timeout')` and throws.
 *
 * ⚠️ CORRECTED 2026-12-02: this paragraph went on «a termination, not a screen lock … they come
 * back to a dead session», which is true of the api and **false of this product's web shell**.
 * `useIdleTimer` locks the screen at `idleTimeoutMinutes` and `IdleLockOverlay` offers a `stepUp`
 * to resume; the hard logout is a FURTHER grace period past that. So a reader does come back to a
 * locked screen they can unlock — ⟶ and what is actually lost is their **unsaved form**, because
 * `stepUp` re-authenticates the person and restores nothing they had typed. The gap is narrower
 * than the sentence claimed and it is still a gap.
 *
 * ⟶ The repair is a warning while there is still time to act, which is this.
 *
 * ## ⛔ IT DOES NOT EXTEND ANYTHING BY ITSELF
 *
 * There is no «extend my session» route and this does not invent one. `onStay` is the CALLER's,
 * and the only honest implementation is *make an authenticated request* — because that is what
 * moves `idleExpiresAt`, in the api, through `validateAndTouch`. A component that claimed to
 * extend a session without a request would reset its own countdown and nothing else, and the
 * reader would be logged out while watching a timer that said they had nine minutes.
 *
 * ## ⚠️ AND IT WARNS ABOUT THE IDLE CEILING ONLY, WHICH IS STATED
 *
 * The ABSOLUTE ceiling cannot be deferred: no amount of activity moves it, so a warning offering
 * «stay signed in» against it would offer something the system cannot do. ⟶ `absoluteEndsAt` is
 * accepted and used only to CAP the countdown, so the warning never promises time that the hard
 * ceiling has already taken away. A reader inside the last minutes of their twelve hours is
 * warned with no «stay» control, because there is nothing to press.
 *
 * ## THE ACTIVITY LISTENER IS PASSIVE AND COARSE
 *
 * Every mousemove is not an api request, so the browser's idea of «active» and the server's are
 * different things. What resets the clock here is the same thing that resets it there: an
 * authenticated REQUEST, reported by the caller through `lastActivityAt`. The local listeners
 * exist only to notice that the reader is BACK, so the warning can be re-armed after a wake.
 */

export interface SessionExpiryWarningProps extends DataAttributes {
  /** When the idle ceiling falls, as an ISO instant. Null = nothing to warn about. */
  idleEndsAt: string | null;
  /** The hard ceiling, which no activity moves. Caps the countdown. */
  absoluteEndsAt?: string | null;
  /** How long before the ceiling to start warning. Default five minutes. */
  warnBeforeMs?: number;
  /**
   * Makes an authenticated request, which is the only thing that moves the idle ceiling.
   * Absent = no «stay» control is offered (and it is never offered against the hard ceiling).
   */
  onStay?: () => void;
  /** The heading and the two sentences. ⛔ From the dictionary. */
  heading: string;
  /** Takes the remaining whole minutes as `{minutes}`. The CALLER interpolates. */
  body: string;
  stayLabel: string;
  /** Said instead of `body` when the hard ceiling is what is falling. */
  hardCeilingBody?: string;
  testId?: string;
}

export function SessionExpiryWarning({
  idleEndsAt,
  absoluteEndsAt = null,
  warnBeforeMs = 5 * 60 * 1000,
  onStay,
  heading,
  body,
  stayLabel,
  hardCeilingBody,
  testId = 'session-expiry-warning',
  ...dataAttributes
}: SessionExpiryWarningProps) {
  const [now, setNow] = useState<number | null>(null);

  /*
   * ⚠️ `now` STARTS NULL AND IS SET IN AN EFFECT, which is not a style choice. This renders on the
   * server too, and `Date.now()` during render would make the server's HTML disagree with the
   * client's first paint — a hydration mismatch React reports as an error and whose symptom is a
   * warning that flashes and vanishes. Null means «not yet known», and nothing renders then.
   */
  useEffect(() => {
    /*
     * ⚠️ THE FIRST READ IS IN A TIMEOUT, NOT IN THE EFFECT BODY, AND A LINT RULE IS WHY.
     *
     * `react-hooks/set-state-in-effect` refuses a bare `setNow(Date.now())` here by name —
     * «Calling setState synchronously within an effect can trigger cascading renders» — and it is
     * right: an effect body that sets state schedules a second render of the whole subtree before
     * the first has been painted.
     *
     * ⛔ AND A LAZY INITIALISER (`useState(() => Date.now())`) IS NOT THE ANSWER EITHER. This
     * component renders on the server, so the clock read during render would differ from the
     * client's and React reports a hydration mismatch — whose symptom is a warning that flashes
     * and vanishes, which is the one failure mode a session warning must not have.
     *
     * ⟶ A zero-delay timeout is a CALLBACK: outside the effect body, after the first paint, and
     *   cleaned up on unmount like the interval beside it.
     */
    const first = setTimeout(() => setNow(Date.now()), 0);
    // Ten seconds: the countdown is shown in whole MINUTES, so a tighter tick would re-render
    // sixty times to change a digit once.
    const handle = setInterval(() => setNow(Date.now()), 10_000);
    return () => {
      clearTimeout(first);
      clearInterval(handle);
    };
  }, []);

  /* A wake from sleep can skip the whole warning window; noticing the reader is back re-reads
   * the clock immediately rather than waiting for the next tick. */
  const bump = useCallback(() => setNow(Date.now()), []);
  const bumpRef = useRef(bump);
  useEffect(() => {
    bumpRef.current = bump;
  }, [bump]);
  useEffect(() => {
    const onWake = () => bumpRef.current();
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('focus', onWake);
    return () => {
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('focus', onWake);
    };
  }, []);

  if (now === null || !idleEndsAt) return null;

  const idleMs = Date.parse(idleEndsAt);
  if (!Number.isFinite(idleMs)) return null;
  const hardMs = absoluteEndsAt
    ? Date.parse(absoluteEndsAt)
    : Number.POSITIVE_INFINITY;
  /*
   * THE EARLIER CEILING IS THE ONE THAT MATTERS, and which one it is decides whether a «stay»
   * control is honest. Activity moves the idle ceiling and moves nothing else.
   */
  const hardIsSooner = Number.isFinite(hardMs) && hardMs <= idleMs;
  const endsAt = hardIsSooner ? hardMs : idleMs;
  const remaining = endsAt - now;

  // Past it, or not close enough yet.
  if (remaining <= 0 || remaining > warnBeforeMs) return null;

  const minutes = Math.max(1, Math.ceil(remaining / 60_000));
  const sentence = hardIsSooner && hardCeilingBody ? hardCeilingBody : body;

  return (
    <div
      role="alert"
      style={sessionWarning}
      data-testid={testId}
      data-session-minutes={String(minutes)}
      data-session-ceiling={hardIsSooner ? 'absolute' : 'idle'}
      {...dataAttributes}
    >
      <strong style={sessionWarningHeading}>{heading}</strong>
      <p style={sessionWarningBody}>
        {sentence.replace('{minutes}', String(minutes))}
      </p>
      {/* ⛔ NO «STAY» CONTROL AGAINST THE HARD CEILING. Nothing moves it, so a button here would
          be a promise the system cannot keep. */}
      {onStay && !hardIsSooner ? (
        <Button
          variant="primary"
          size="sm"
          onClick={onStay}
          style={sessionWarningAction}
        >
          {stayLabel}
        </Button>
      ) : null}
    </div>
  );
}
