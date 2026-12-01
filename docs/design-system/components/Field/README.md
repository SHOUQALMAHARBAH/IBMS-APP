# Field

Label above, control, then hint or error below — the same order on every form.

**Parts.** `ws-field` wraps `ws-label`, one control (`ws-input`, `ws-select`, or a group of `ws-check` cards) and an optional `ws-hint` or `ws-error`. Focus draws a brand-600 border with a brand-100 halo. An invalid field sets `data-invalid` and shows `ws-error` in danger-ink.

**Choice cards.** A short list of options a person compares (the insurer shortlist) uses `ws-check` cards: the whole card is the hit area and the checked card takes brand-50.

**Conditional panels.** A panel that appears because of an answer (the three-insurers question) is a `ws-notice` placed **directly under the control that caused it**, unfolding in 320ms and scrolled into view.

**Consumer provides.** The label and hint text from the dictionary, the value, the error sentence (what is wrong and how to fix it).

**Don't.** Use placeholder text as the label; put the hint in a tooltip; style an `<input>` inline.
