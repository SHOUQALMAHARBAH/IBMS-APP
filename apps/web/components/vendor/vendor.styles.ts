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

/** The risk-tier select beside the two acts that read it. */
export const vendorControlRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
  alignItems: 'flex-end',
};

/** The DPA register's own table, which keeps a minimum width so six columns stay readable. */
export const dpaTableStyle: CSSProperties = {
  borderCollapse: 'collapse',
  minWidth: '30rem',
  marginTop: 'var(--space-2)',
};
