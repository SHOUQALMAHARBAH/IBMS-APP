import type { CSSProperties } from 'react';

/**
 * `/vendors/[id]`'s own shapes, moved out of the page when it went onto `RecordPage` in message
 * 70 §5. `check:inline-styles`' SCREEN budget may only FALL, so a shape a screen needs moves its
 * declaration out rather than pushing the number up.
 */

/**
 * A DPA row's acts: the combined-duty reason box above the approval it unlocks.
 *
 * ⚠️ A column, because the reason field is a text box and the button that reads it must sit under
 * it rather than beside it — a wide box and a short button on one line puts the control a reader
 * is looking for off the end of the cell.
 */
export const dpaActionRowStyle: CSSProperties = {
  display: 'inline-flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
  alignItems: 'flex-start',
};

/** A group of ticks that is shut as one, without the browser's own frame. */
export const plainFieldsetStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
  border: 0,
  margin: 0,
  padding: 0,
  minWidth: 0,
};

/*
 * WALK 17 — the «what is still missing» list in the vendor file's alerts slot.
 *
 * ⛔ A LIST AND NOT A PARAGRAPH, because each row is a separate thing to go and do and carries
 * its own control; three sentences joined by a space (which is what the readiness pane does) read
 * as one long refusal with no edges.
 */
export const missingListStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
  margin: 0,
  paddingInlineStart: 0,
  listStyle: 'none',
};

/* ⚠️ `flexWrap`, so a long sentence and its button stack rather than pushing the banner wider. */
export const missingRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
};
