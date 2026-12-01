# Button

One button component for every action in the product; a raw `<button>` with its own inline style is not allowed.

**Variants.** `ws-btn-primary` (brand-600 fill, on-brand text) for the ONE main action of a page or card; `ws-btn-secondary` (surface-card, border-default) for everything else; `ws-btn-ghost` (ink-brand text) for in-line actions such as «إرفاق المراسلة»; `ws-btn-danger` for actions that stop or remove something («تعطيل الدور»).

**Sizes.** `md` (2.25rem high) by default; `ws-btn-sm` (1.875rem) inside table rows and dense panels.

**States.** Hover darkens primary to brand-700 and lifts it to shadow-md; press moves 1px down. Loading sets `aria-busy="true"` and shows the spinner before the label; the label stays. Disabled uses surface-sunken, border-default and ink-muted: **readable, never faded with opacity** (an intentional change from the current `Button.tsx`, whose 0.55 opacity made disabled buttons unreadable on the walk).

**Consumer provides.** The label (a verb that says what happens), an optional leading icon (1rem), and the handler. One primary per view.

**Don't.** Put two primary buttons side by side; colour a button with accent; write a button as a link-styled `<a>` when it performs an action.
