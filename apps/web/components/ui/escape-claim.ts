/**
 * ESCAPE, CLAIMED BY THE CONTROL THAT HANDLES IT.
 *
 * 🔴 WHY THIS EXISTS. Message 70 §5 moved the create forms into `SidePanel`, which is a modal
 * listening for Escape on `document` — so a reader dismissing an `EntitySearch` suggestion list
 * lost THE WHOLE FORM, every field they had filled going with the panel.
 * `entity-search.spec.ts` caught it on `/dsr`, and only because that spec drives the control
 * through a host screen the conversion had changed.
 *
 * ⛔ AND TWO OBVIOUS FIXES WERE TRIED AND DID NOT WORK, which is why this is a flag and not a
 * one-liner:
 *
 *   1. The PANEL inspecting the target's `aria-expanded`. React flushes a discrete event's state
 *      update before the event reaches `document`, so the control's own attribute already reads
 *      «false» by then and the panel stood down for nothing.
 *   2. The CONTROL calling `stopPropagation()`. React attaches at the root container and the
 *      panel listens on `document`; measured, the panel still closed.
 *
 * ⟶ So the hand-off is EXPLICIT and does not depend on event phase, React internals or a
 *   re-render: the control marks the native event, and any modal above it stands down for that
 *   one keystroke. One Escape closes the list; a second, with the list shut, closes the panel.
 */
export function claimEscape(event: KeyboardEvent): void {
  (event as KeyboardEvent & { ibmsEscapeClaimed?: boolean }).ibmsEscapeClaimed =
    true;
}

/** Whether a control inside this surface has already acted on this Escape. */
export function escapeWasClaimed(event: KeyboardEvent): boolean {
  return (
    (event as KeyboardEvent & { ibmsEscapeClaimed?: boolean })
      .ibmsEscapeClaimed === true
  );
}
