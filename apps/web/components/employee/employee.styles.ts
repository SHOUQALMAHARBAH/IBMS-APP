import type { CSSProperties } from 'react';

/**
 * `/employees/[id]`'s own shapes, moved out of the page when it went onto `RecordPage` in message
 * 70 §5. `check:inline-styles`' SCREEN budget may only FALL, so a shape a screen needs moves its
 * declaration out rather than pushing the number up.
 */

/**
 * 🔴 «THIS PERSON'S DE-PROVISIONING WAS TRIGGERED AT …» — and it was faded with `opacity: 0.7`.
 *
 * On the pane that governs revoking somebody's access, that sentence is the one fact a reader needs
 * before they act: WHEN the clock started. ⛔ `--ink-secondary` rather than an opacity, which is
 * invisible to a computed-colour contrast check and is why `check:opacity-muting` is a gate of its
 * own.
 */
export const deprovisioningNoteStyle: CSSProperties = {
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

/**
 * ITEM 8's own line — «some lists could not be loaded», shown when a picker read is refused while
 * the record itself loaded fine.
 *
 * ⚠️ `--ink-muted`, which is what it shipped as: this is genuinely a quieter note than an
 * `ErrorState`, because the screen a reader came for is still in front of them. ⛔ Not an
 * `opacity`, which is invisible to a contrast check.
 */
export const listsMissingStyle: CSSProperties = { color: 'var(--ink-muted)' };
