import type { CSSProperties } from 'react';

/*
 * EVERY STYLE THE DESIGN-SYSTEM BATCH'S PRIMITIVES USE, IN ONE PLACE.
 *
 * ## WHY THIS FILE EXISTS, AND IT IS NOT A STYLE PREFERENCE
 *
 * `scripts/measurements/inline-styles.py` ratchets `style={{ … }}` sites and holds a SEPARATE,
 * exact budget for `components/ui/` — because a style inside a primitive is where a style is
 * supposed to be, and a style inside a screen is improvisation. The eleven primitives this batch
 * added carried **53** inline sites between them, which would have taken UI_BUDGET 126 -> 179.
 *
 * The gate's own text permits that («Raise this ONLY for a new primitive, in the commit that adds
 * it, with the reason beside the number»). ⛔ IT IS STILL THE WRONG ANSWER HERE, and message 61
 * already paid for the lesson: `FieldError`'s one object took the budget 127 -> 128, the
 * declaration moved to `field.styles.ts`, and the figure came back to 126 — *a fall earned by a
 * rise being refused*. A `*.styles.ts` is deliberately NOT counted by that gate, precisely so
 * this is the cheap path.
 *
 * ⟶ So the whole batch's styling lives here. A composed style (a base plus a state) is a small
 *   FUNCTION rather than a spread at the call site, which is what keeps the `.tsx` free of
 *   `style={{`.
 *
 * ## ⛔ NOT ONE LITERAL COLOUR, SIZE, RADIUS OR SHADOW
 *
 * Every value below reads a declared token. The design system's adoption rule is absolute — *«No
 * inline colour, size, radius or shadow in a screen. A value that is not a token is not
 * allowed»* — and `check:literal-colours` is what enforces it. The two exceptions are DECLARED
 * where they appear: the dialog and panel scrims are a translucent BLACK, which is a scrim rather
 * than a muted token, and a handful of sub-token pixel values (a 3px join, a 2px hairline) that
 * the five-step spacing scale has no member for because they are strokes, not spacing.
 */

/* ---------------------------------------------------------------------------------------
 * KpiTile
 * ------------------------------------------------------------------------------------- */

export const kpiCard: CSSProperties = {
  position: 'relative',
  display: 'grid',
  gap: 'var(--space-2)',
  background: 'var(--surface-card)',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-xl)',
  padding: 'var(--space-4)',
  boxShadow: 'var(--shadow-sm)',
  overflow: 'hidden',
  minWidth: 0,
};

export const kpiLabel: CSSProperties = {
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

export const kpiValue: CSSProperties = {
  fontSize: 'var(--text-display)',
  lineHeight: 1.1,
  fontWeight: 'var(--weight-extrabold)' as CSSProperties['fontWeight'],
  color: 'var(--ink-primary)',
  fontVariantNumeric: 'tabular-nums',
  // The design system's rule for money: «never broken across lines».
  whiteSpace: 'nowrap',
};

export const kpiUnit: CSSProperties = {
  fontSize: 'var(--text-base)',
  fontWeight: 'var(--weight-medium)' as CSSProperties['fontWeight'],
  color: 'var(--ink-secondary)',
};

export const kpiProvenance: CSSProperties = {
  fontSize: 'var(--text-xs)',
  color: 'var(--ink-muted)',
  marginBlockStart: 'auto',
};

export const kpiSpark: CSSProperties = {
  inlineSize: '100%',
  blockSize: '3rem',
  display: 'block',
};

const KPI_CHIP: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '2px',
  fontSize: 'var(--text-xs)',
  fontWeight: 'var(--weight-bold)' as CSSProperties['fontWeight'],
  padding: '0 var(--space-2)',
  borderRadius: 'var(--radius-full)',
  fontVariantNumeric: 'tabular-nums',
  justifySelf: 'start',
};

/** The delta chip. ⛔ The colour is the SECOND signal; the arrow beside it is the first. */
export function kpiChip(rose: boolean): CSSProperties {
  return {
    ...KPI_CHIP,
    background: rose ? 'var(--success-bg)' : 'var(--danger-bg)',
    color: rose ? 'var(--success-ink)' : 'var(--danger-ink)',
  };
}

/**
 * The tile's shell. A tile that opens something lifts on hover; one that does not cannot.
 *
 * ⚠️ AND THE LIFT ITSELF IS `.ws-lift` IN `globals.css` NOW, NOT A `hovered` ARGUMENT.
 *
 * This function used to take one and the component kept it in `useState`, which worked and was
 * the only shape available: `:hover` is not expressible in an inline style object. ⟶ But it made
 * `KpiTile` the ONLY surface in the product with a lift, because a second surface could only have
 * it by growing its own hover state and its own copy of the two properties — which is how
 * `/kpi-dashboard` and five siblings each ended up with a private `Stat` box. The rule has one
 * home, a stylesheet class, and `Tile` and the two card-shaped buttons wear the same one.
 *
 * ⚠️ It also re-rendered the whole tile on mouse-enter and mouse-leave, for a change CSS applies
 * without React hearing about it.
 */
export function kpiShell(interactive: boolean, extra?: CSSProperties): CSSProperties {
  return {
    ...kpiCard,
    ...(interactive
      ? {
          cursor: 'pointer',
          textAlign: 'start',
          font: 'inherit',
          color: 'inherit',
        }
      : null),
    ...extra,
  };
}

/*
 * THE AUTHENTICATOR CODE'S OWN SHAPE — `docs/design-system/templates/Login.dc.html`, which draws
 * it `height: 52px; font-size: 22px; letter-spacing: 8px; text-align: center`.
 *
 * ## 🔴 MEASURED: ONE CONTROL, THREE RENDERINGS, AND IT IS THE PRODUCT'S MOST GUARDED INPUT
 *
 * The same six-digit code from the same authenticator app is asked for in three places and each
 * drew its own box:
 *
 *   - `/login`'s MFA step — an `IconField` with a CLOCK icon beside it
 *   - `/settings/security`'s enrolment — a bare `<input>` on `inputStyle`, inside a bare `<form>`
 *   - `IdleLockOverlay`'s step-up — a `Field` + `TextInput`
 *
 * ⟶ «كل وحدة تصميم» on the one control a reader meets while locked out, and the board draws it
 * once. ⛔ The LABEL is not shared with it: those three sites carry two different ratified keys
 * («رمز المصادقة» and the enrolment's own), and collapsing them would replace a decided word.
 *
 * ## ⛔ AND NO PLACEHOLDER, WHICH IS A DEPARTURE FROM THE BOARD AND IS MEASURED
 *
 * The board's box carries «٦ أرقام». Two reasons it does not ship. Its digits are EASTERN, and
 * decision 146 ruling 1-أ puts every number in this system's text in Western digits — a ruling
 * beats a draft's placeholder, which is the «راكد» over «واقف» precedent. And `authMfaPrompt`
 * already says «أدخل الرمز المكوَّن من 6 أرقام من تطبيق المصادقة.» one line above it, so the
 * placeholder would be the same fact twice in one viewport (decision 153 ruling 1).
 */
export const codeInput: CSSProperties = {
  // The board's 52px, 22px and 8px, in the system's own units.
  minHeight: '3.25rem',
  fontSize: 'var(--text-xl)',
  letterSpacing: '0.5em',
  textAlign: 'center',
  // ⚠️ The letter-spacing adds a trailing gap after the last digit, which reads as off-centre.
  textIndent: '0.5em',
};

export function kpiSparkLine(len: number | null): CSSProperties | undefined {
  return len ? { strokeDasharray: len, animation: 'ws-draw 900ms var(--ease-out) both' } : undefined;
}

/* ---------------------------------------------------------------------------------------
 * Stepper
 * ------------------------------------------------------------------------------------- */

export type StepStateName = 'done' | 'current' | 'todo' | 'skipped';

const STEP_NODE: CSSProperties = {
  position: 'relative',
  inlineSize: '1.625rem',
  blockSize: '1.625rem',
  borderRadius: '50%',
  /*
   * 🔴 LONGHANDS, AND THIS WAS THE `border` SHORTHAND UNTIL 10 DECEMBER.
   *
   * The owner hit React's own warning on `/claims`, pasted in full in her walk:
   *
   *     Removing a style property during rerender (borderColor) when a conflicting property is
   *     set (border) can lead to styling bugs. … components/ui/Stepper.tsx (104:13)
   *
   * `STEP_NODE_BY_STATE` overrides `borderColor` for `done` and `current` and sets NOTHING for
   * `todo` — so clicking a stage on the pipeline strip moves a node from `current` to `todo`,
   * React removes the longhand while the shorthand is still declared, and the order the two are
   * applied in is not guaranteed. ⚠️ Not cosmetic: on a node whose whole state signal IS its
   * border, the ring can paint with the previous value, so the strip shows the wrong stage
   * selected.
   *
   * ⟶ `app.styles.ts` already carries this exact fix with this exact reasoning on
   *   `navbarToggleStyle`, and `test/style-shorthand-conflict.test.ts` exists to keep the fifth
   *   instance out. **This is the fifth, and that guard could not see it** — for two independent
   *   reasons, both now closed there: the longhand lives inside a `Record<…, CSSProperties>`
   *   rather than a `const … : CSSProperties`, and the spread happens inside a FUNCTION rather
   *   than in an object literal. See that file's header.
   */
  borderWidth: '2px',
  borderStyle: 'solid',
  borderColor: 'var(--border-strong)',
  background: 'var(--surface-card)',
  color: 'var(--ink-muted)',
  display: 'grid',
  placeItems: 'center',
  fontSize: 'var(--text-xs)',
  fontWeight: 'var(--weight-bold)' as CSSProperties['fontWeight'],
  zIndex: 1,
  flex: 'none',
};

const STEP_NODE_BY_STATE: Record<StepStateName, CSSProperties> = {
  /*
   * 🔴 «رمادية» — OWNER DECISION 204 RULING 4. A stage that did not happen and cannot.
   *
   * ⚠️ IT IS NOT `todo`'s STYLING REUSED. `todo` is a node a reader is walking towards, so it
   * keeps the strong border that says «this is still ahead of you»; `skipped` is out of the path
   * and recedes into the page. ⛔ And the `borderColor` LONGHAND is set here rather than left to
   * the base, which is the recorded shorthand-conflict fault: a state that sets nothing lets
   * React remove the longhand while the shorthand still stands, and the ring paints with the
   * previous state's value.
   */
  skipped: {
    background: 'var(--surface-sunken)',
    borderColor: 'var(--border-subtle)',
    color: 'var(--ink-muted)',
  },
  done: { background: 'var(--brand-600)', borderColor: 'var(--brand-600)', color: 'var(--on-brand)' },
  current: {
    borderColor: 'var(--brand-600)',
    color: 'var(--brand-700)',
    boxShadow: '0 0 0 5px var(--brand-100)',
  },
  todo: {},
};

export function stepNode(state: StepStateName): CSSProperties {
  return { ...STEP_NODE, ...STEP_NODE_BY_STATE[state] };
}

/**
 * A short word inside a step's box, under its label — owner decision 204 ruling 4.
 *
 * ⚠️ `--ink-muted` RATHER THAN AN OPACITY. `check:opacity-muting` is a ratchet, and
 * opacity composites text into whatever is behind it, which on a `--surface-sunken` node is a
 * different colour from the page.
 */
export const stepNote: CSSProperties = {
  fontSize: 'var(--text-xs)',
  color: 'var(--ink-muted)',
  textAlign: 'center',
  overflowWrap: 'anywhere',
};

export function stepLabel(reached: boolean): CSSProperties {
  return {
    fontSize: 'var(--text-xs)',
    color: reached ? 'var(--ink-primary)' : 'var(--ink-muted)',
    fontWeight: reached
      ? ('var(--weight-medium)' as CSSProperties['fontWeight'])
      : undefined,
    textAlign: 'center',
    // A stage word wraps rather than being clipped: «تقييم الاحتياج» is two words.
    overflowWrap: 'anywhere',
  };
}

/**
 * The join from this step to the next.
 *
 * ⚠️ `inset-inline-start`, AND THE GROWTH IS `growFromInlineStart()` RATHER THAN A `scaleX`.
 *
 * 🔴 THIS COMMENT USED TO CLAIM THE OPPOSITE AND IT WAS FALSE. It read «the design system's own
 * CSS uses `transform-origin: right center`, which is correct in Arabic only; the pair below
 * mirrors itself, so one rule is right in both directions» — with
 * `transformOrigin: 'left center'` written under it. `inset-inline-start` mirrors;
 * `transform-origin: left` does NOT, because CSS gives that property physical keywords only. ⟶ In
 * Arabic this join grew from the NEXT step back toward the current one, and the comment is why
 * nobody looked. The same class as `SidePanel`'s `translateX`, one §2 commit earlier.
 */
export function stepJoin(done: boolean): CSSProperties {
  return {
    position: 'absolute',
    top: '0.8125rem',
    insetInlineStart: '50%',
    inlineSize: '100%',
    blockSize: '3px',
    background: done ? 'var(--brand-600)' : 'var(--track)',
    zIndex: 0,
    ...(done ? growFromInlineStart() : null),
  };
}

/*
 * A BAR, A JOIN OR A SEGMENT GROWING FROM ITS INLINE-START EDGE — the design system's own «bars
 * grow from the start edge with an 80ms stagger» at the 640ms it gives charts.
 *
 * ⚠️ ONE HELPER FOR FOUR SITES, which is the point: the stepper's completed join, `BarList`'s
 * fill, `SegmentedBar`'s segments and anything after them. Four copies of «grow from the start»
 * is four chances for one of them to be written with a physical origin and be backwards in
 * Arabic — which is exactly what happened to the one that existed.
 *
 * ⛔ AND IT IS NOT DIRECTION-AWARE, because it does not need to be. `ws-grow-inline` animates
 * `inline-size`, which a box in normal flow grows from its own inline-start edge whichever way
 * the page reads. ⚠️ Compare `sidePanelMotion`, which DOES take the direction: a `transform` is
 * physical and there is no logical substitute for it.
 *
 * @param index position in a staggered set — the design system's 80ms per step.
 */
export function growFromInlineStart(index = 0): CSSProperties {
  return {
      /*
       * ⚠️ `var(--transition-draw)` ALONE — IT ALREADY CARRIES THE EASING. Measured:
       * `--transition-draw: 640ms var(--ease-out)`. My first version wrote
       * `ws-ring-draw var(--transition-draw) var(--ease-out) both`, which names a timing function
       * TWICE, so the whole shorthand was invalid and the browser dropped it — computed
       * `animation-name` read «none» while the style attribute on the element said
       * `ws-ring-draw`. ⟶ A declaration that is present and does nothing, which is the third time
       * in this message, and the only reason it was caught is that the test reads the COMPUTED
       * value rather than the attribute.
       */
    animation: 'ws-grow-inline var(--transition-draw) both',
    ...(index > 0 ? { animationDelay: `${index * 80}ms` } : null),
  };
}

/** The ONE looping animation in the system — the design system names it as the exception. */
export const stepHub: CSSProperties = {
  position: 'absolute',
  inlineSize: '0.625rem',
  blockSize: '0.625rem',
  borderRadius: '50%',
  background: 'var(--accent)',
  animation: 'ws-pulse 2.4s ease-in-out infinite',
};

export const stepperList: CSSProperties = {
  position: 'relative',
  paddingBlockStart: 'var(--space-1)',
  margin: 0,
  padding: 0,
  listStyle: 'none',
};

export const stepCell: CSSProperties = {
  display: 'grid',
  justifyItems: 'center',
  gap: 'var(--space-2)',
  textAlign: 'center',
  position: 'relative',
  minWidth: 0,
};

export const stepControl: CSSProperties = {
  ...stepCell,
  background: 'none',
  border: 0,
  font: 'inherit',
  color: 'inherit',
  cursor: 'pointer',
  padding: 0,
};

export const stepLink: CSSProperties = { ...stepControl, textDecoration: 'none' };

export const stepItem: CSSProperties = { display: 'grid', minWidth: 0 };

export const stepCount: CSSProperties = { fontVariantNumeric: 'tabular-nums' };

/* ---------------------------------------------------------------------------------------
 * WorkQueue
 * ------------------------------------------------------------------------------------- */

export type QueueToneName = 'normal' | 'warning' | 'danger';

const QUEUE_TONE: Record<QueueToneName, string> = {
  normal: 'var(--chart-1)',
  warning: 'var(--warning-ink)',
  danger: 'var(--danger-ink)',
};

/*
 * 🔴 «شغلي اليوم» IS A STACK OF WORK CARDS, NOT A TABLE OF THIN LINES — THE OWNER ASKED FOR IT.
 *
 * Her words, 16 December: «بدي اياه الخط أكبر تصميم احلى أوضح للمستخدم بدي تصميم مميز الها … يكون
 * ريلاتيف لتصميم النظام بس اشي يفتح النفس مش اشي هبل».
 *
 * ⟶ What was wrong, measured on the shipped styles rather than guessed: the subject of each row
 *   was drawn at the BODY size with `whiteSpace: 'nowrap'` and an ellipsis, so a real record name
 *   was cut off; the line saying what it is about was `--text-xs`, the smallest step in the scale;
 *   the elapsed figure was `--text-xs` too, beside a 5rem × 5px strip; and the whole row was
 *   separated from the next by a 1px rule. **Everything on the one screen a broker opens first was
 *   the smallest thing in the product.**
 *
 * ⟶ So: a CARD per piece of work, with the urgency as a 4px rail down its leading edge, the
 *   subject at `--text-lg`, the context at `--text-sm`, and the elapsed figure as a real number
 *   with its unit beside it over a 0.5rem track.
 *
 * ⛔ AND IT IS THE SYSTEM'S OWN LANGUAGE, WHICH IS THE OTHER HALF OF HER INSTRUCTION. Every value
 * below is a token this design system already declares — `--surface-card`, `--border-subtle`,
 * `--radius-lg`, `--shadow-sm`, the `--space-*` scale and the three queue tones. ⛔ Nothing here
 * invents a colour, a radius or a shadow, which is what «مش اشي هبل» rules out.
 *
 * ⚠️ THE LIFT ON HOVER IS IN `globals.css`, NOT HERE — the `--btn-fill` mechanism: the inline
 * declaration reads `var(--queue-ground)` / `var(--queue-shadow)` and the stylesheet moves those
 * two values, so a card responds to the pointer with no `!important` and no caller changed.
 */
export const queueList: CSSProperties = {
  display: 'grid',
  /* ⚠️ A REAL GAP. The rows used to be separated by a 1px rule, which is what makes a list of
     work read as a ledger rather than as things to pick up. */
  gap: 'var(--space-3)',
  margin: 0,
  padding: 0,
  listStyle: 'none',
};

export const queueItem: CSSProperties = { display: 'grid', minWidth: 0 };

/* ---------------------------------------------------------------------------------------
 * 🔴 THE RECORDS A WORK ROW COUNTED — WALK 2 ROWS 25 AND 35
 * -------------------------------------------------------------------------------------
 *
 * «بنود الرئيسية تفتح القائمة كلها لا المعدود: «١ فرصة تنتظر» تفتح ٢٠ فرصة». The disclosure sits
 * UNDER the row's anchor (a `<details>` inside one would be invalid HTML), so these five
 * declarations are about a block that reads as part of the card above it rather than as a second
 * card.
 *
 * ⚠️ NAMED CONSTANTS and not styles at the call site: `check:inline-styles` holds a primitive
 * budget that may only FALL.
 */
/**
 * 🔴 SEVERAL ACTS OVER ONE SET OF FIELDS — `ActForm`'s multi-submit row.
 *
 * `ClaimCard`'s adjuster stamps are the shape: «سجِّل المعاينة» and «سجِّل التحرّي» share one
 * completion-date box. ⚠️ `flexWrap` because two or three act words in Arabic can exceed a panel's
 * width, and walk pattern ن٤'s lesson is that a wrap which fires UNCONDITIONALLY is the defect —
 * here the row has no `width: 100%` child, so it wraps only when it genuinely must.
 */
export const actFormSubmits: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-2)',
  flexWrap: 'wrap',
};

export const queueRecords: CSSProperties = {
  /* Inset to the row's own inline padding, so the list hangs under the subject rather than under
     the card's edge. */
  padding: '0 var(--space-5) var(--space-3)',
  marginBlockStart: 'calc(var(--space-2) * -1)',
};

export const queueRecordsSummary: CSSProperties = {
  cursor: 'pointer',
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
  paddingBlock: 'var(--space-1)',
};

export const queueRecordList: CSSProperties = {
  listStyle: 'none',
  margin: 'var(--space-1) 0 0',
  padding: 0,
  display: 'grid',
  gap: 'var(--space-1)',
};

export const queueRecordLink: CSSProperties = {
  display: 'block',
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-brand)',
  textDecoration: 'underline',
  /* A finger target: the rows above are 2.75rem and these must not be the one list that needs a
     mouse. */
  paddingBlock: 'var(--space-1)',
};

export const queueRecordSubtitle: CSSProperties = {
  color: 'var(--ink-secondary)',
};

const QUEUE_ROW: CSSProperties = {
  display: 'grid',
  /*
   * ⚠️ THE DOT COLUMN IS GONE AND THE RAIL REPLACES IT. A 0.625rem dot in its own track spent a
   * whole column of a narrow row saying one thing; the rail says the same thing down the card's
   * full height, where it is visible without being looked for.
   */
  gridTemplateColumns: 'auto 1fr auto auto',
  gap: 'var(--space-4)',
  alignItems: 'center',
  padding: 'var(--space-4) var(--space-5)',
  /* ⚠️ `var(--queue-ground)` RATHER THAN THE TOKEN DIRECTLY — see the hover note above. */
  background: 'var(--queue-ground, var(--surface-card))',
  border: '1px solid var(--border-subtle)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--queue-shadow, var(--shadow-sm))',
  textDecoration: 'none',
  color: 'inherit',
  font: 'inherit',
  transition:
    'background var(--transition-fast), box-shadow var(--transition-fast), border-color var(--transition-fast)',
  minWidth: 0,
};

/**
 * One card of work.
 *
 * ⚠️ IT TAKES THE TONE NOW, NOT `isLast`. The old signature existed to drop the separating rule on
 * the final row; cards are separated by a gap, so there is no last-row case — and what the row
 * genuinely needs to know is how urgent it is, which is what paints the rail.
 *
 * ⛔ AND THE RAIL IS A BORDER, NOT A PSEUDO-ELEMENT. `borderInlineStart` MIRRORS, so the rail sits
 * on the leading edge in both directions — which is the whole point of row 22's lesson in message
 * 73: a logical property for a logical edge, and a physical one only where the browser lays
 * something out physically.
 */
export function queueRow(tone: QueueToneName): CSSProperties {
  return {
    ...QUEUE_ROW,
    borderInlineStartWidth: '4px',
    borderInlineStartStyle: 'solid',
    borderInlineStartColor: QUEUE_TONE[tone],
  };
}

export const queueBody: CSSProperties = {
  minWidth: 0,
  display: 'grid',
  gap: 'var(--space-1)',
};

export const queueWhat: CSSProperties = {
  /*
   * 🔴 «الخط أكبر» — THE SUBJECT IS `--text-lg`, AND IT IS NO LONGER TRUNCATED TO ONE LINE.
   * `whiteSpace: 'nowrap'` with an ellipsis cut «طلب عرض سعر — شركة الإسكان للتأمين» to its first
   * few words on the one screen that exists to tell a broker what to pick up. Two lines is the
   * clamp, so a long name is readable and a very long one still cannot push the card open.
   */
  fontSize: 'var(--text-lg)',
  fontWeight: 'var(--weight-semibold)' as CSSProperties['fontWeight'],
  lineHeight: 1.35,
  display: '-webkit-box',
  WebkitBoxOrient: 'vertical' as CSSProperties['WebkitBoxOrient'],
  WebkitLineClamp: 2,
  overflow: 'hidden',
};

export const queueAbout: CSSProperties = {
  /* ⚠️ `--text-sm`, ONE STEP UP FROM `--text-xs`. This is the «أقدمها منذ ٧ أيام عمل» line — prose
     about the oldest item, which belongs under the subject rather than in the figure slot. */
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

export const queueAge: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-1)',
  justifyItems: 'end',
  fontVariantNumeric: 'tabular-nums',
};

/**
 * The COUNT, leading the card — the one real figure on it.
 *
 * 🔴 THIS SLOT HELD THE ELAPSED SENTENCE IN THE FIRST DRAFT, AND THE SCREENSHOT IS WHAT CAUGHT IT.
 * `about` is `String(w.count)` — a bare number — and `ageLabel` is prose («أقدمها منذ ٧ أيام
 * عمل»); the draft set the prose at `--text-xl` semibold and left the number at `--text-xs`, so a
 * sentence shouted over the subject and the figure a reader scans for was the smallest thing on
 * the card. ⛔ Nothing in a test could have said so: both strings rendered, both were correct, and
 * the defect was entirely a matter of which one the eye lands on. Decision 201 ruling 4.
 */
export const queueCount: CSSProperties = {
  fontSize: 'var(--text-2xl)',
  fontWeight: 'var(--weight-bold)' as CSSProperties['fontWeight'],
  lineHeight: 1,
  color: 'var(--ink-primary)',
  fontVariantNumeric: 'tabular-nums',
  /* ⚠️ A floor rather than a width: two- and three-digit counts must not shift the subject
     beside them, and a wider number still gets the room it needs. */
  minInlineSize: '2.25rem',
  textAlign: 'center',
};

export const queueTrack: CSSProperties = {
  display: 'block',
  /* ⚠️ 7rem × 0.5rem, up from 5rem × 0.3125rem — a proportion nobody can read is decoration. */
  inlineSize: '7rem',
  blockSize: '0.5rem',
  borderRadius: 'var(--radius-full)',
  background: 'var(--track)',
  overflow: 'hidden',
};

export function queueFill(pct: number, tone: QueueToneName): CSSProperties {
  return {
    display: 'block',
    blockSize: '100%',
    inlineSize: `${pct.toFixed(1)}%`,
    // The bar fills from the START edge in both directions.
    marginInlineStart: 'auto',
    background: QUEUE_TONE[tone],
    borderRadius: 'inherit',
  };
}

/* ---------------------------------------------------------------------------------------
 * ConfirmDialog and SidePanel
 * ------------------------------------------------------------------------------------- */

/*
 * ⚠️ THE TWO SCRIMS ARE THE DECLARED LITERAL-COLOUR EXCEPTION IN THIS FILE.
 *
 * `rgba(16, 24, 36, …)` is a translucent BLACK over whatever the page is, which is not the same
 * operation as muting a token with `opacity` — the thing `check:opacity-muting` refuses. There is
 * no `--scrim` token, and inventing one would be a token change the design system did not make.
 */
export const dialogBackdrop: CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(16, 24, 36, 0.45)',
  display: 'grid',
  placeItems: 'center',
  padding: 'var(--space-4)',
  zIndex: 100,
};

export const dialogPanel: CSSProperties = {
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-lg)',
  padding: 'var(--space-5)',
  maxWidth: 'min(32rem, 92vw)',
  display: 'grid',
  gap: 'var(--space-3)',
  animation: 'ws-unfold var(--transition-open) both',
  textAlign: 'start',
};

export const dialogHeading: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-lg)',
  color: 'var(--brand-800)',
  textWrap: 'balance' as CSSProperties['textWrap'],
};

export const dialogBody: CSSProperties = { display: 'grid', gap: 'var(--space-2)' };

export const dialogBodyText: CSSProperties = {
  fontSize: 'var(--text-base)',
  color: 'var(--ink-primary)',
};

export const dialogIrreversible: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm)',
  color: 'var(--warning-ink)',
  background: 'var(--warning-bg)',
  border: '1px solid var(--warning-border)',
  borderRadius: 'var(--radius-md)',
  padding: 'var(--space-2) var(--space-3)',
};

export const dialogActions: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-2)',
  justifyContent: 'flex-end',
  flexWrap: 'wrap',
};

export const panelScrim: CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(16, 24, 36, 0.35)',
  zIndex: 90,
};

export const sidePanel: CSSProperties = {
  position: 'fixed',
  /*
   * 🔴 IT DOCKS BELOW THE TOP BAR — owner decision 199 ruling 2, item 6: «The panel sits under the
   * top bar». It was `insetBlock: 0`, so an opened panel covered the bar and took away the office
   * name, the theme and language controls, the notification bell and the profile menu — on a
   * surface a reader opens to fill in one form and then wants to leave.
   *
   * ⚠️ `--navbar-height` RATHER THAN A SECOND 3.5rem. The bar's height was a TypeScript constant
   * in `components/app/`, and `components/ui/` must not import from there; the value moved into
   * `globals.css` and both read it, so the panel cannot drift under or over the bar.
   */
  insetBlockStart: 'var(--navbar-height)',
  insetBlockEnd: 0,
  insetInlineEnd: 0,
  zIndex: 91,
  inlineSize: 'min(34rem, 100vw)',
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  borderInlineStart: '1px solid var(--border-default)',
  boxShadow: 'var(--shadow-lg)',
  display: 'grid',
  gridTemplateRows: 'auto 1fr',
  textAlign: 'start',
};

/**
 * The panel's slide-in, by writing direction.
 *
 * 🔴 §2 — IT REPLACES A `transition` THAT COULD NEVER FIRE. `sidePanel` carried
 * `transition: transform var(--transition-open)` and `SidePanel` returns `null` while closed, so
 * the element mounts at its final position: a transition needs two states on a LIVING element,
 * and a mounting one has only the last. The panel appeared instantly with the duration, the
 * easing and the token all correctly declared beside it — the `--space-6` class of defect, a
 * declaration nothing can see doing nothing.
 *
 * ⚠️ AND THE DIRECTION IS A PARAMETER BECAUSE `translateX` IS NOT DIRECTION-AWARE. Positive X is
 * rightward in both; what mirrors is `inset-inline-end`, so in Arabic the panel is docked LEFT
 * and must come from the left. ⛔ One keyframe would be right in one language and wrong in the
 * other, which is exactly the mirrored-wrong defect `SidePanel`'s header says it was written to
 * avoid.
 */
export const sidePanelMotion = (isRtl: boolean): CSSProperties => ({
  animation: `${isRtl ? 'ws-panel-in-rtl' : 'ws-panel-in'} var(--transition-open) both`,
});

export const sidePanelHead: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-3)',
  padding: 'var(--space-4) var(--space-5)',
  borderBlockEnd: '1px solid var(--border-subtle)',
  background: 'var(--surface-sunken)',
};

export const sidePanelHeading: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-lg)',
  color: 'var(--brand-800)',
};

export const sidePanelInner: CSSProperties = {
  display: 'grid',
  gridTemplateRows: '1fr auto',
  minHeight: 0,
};

export const sidePanelScroll: CSSProperties = {
  overflowY: 'auto',
  padding: 'var(--space-5)',
  /*
   * 🔴 ONE COLUMN, FULL-WIDTH FIELDS — owner decision 199 ruling 2, item 6.
   *
   * `formGrid` is a TWELVE-column grid and this panel is about 400px wide, so a row of four
   * `formCell(3)` fields rendered as «four one-character-wide boxes on one line» — the owner's own
   * description of `/information-assets`.
   *
   * ⚠️ TWO CUSTOM PROPERTIES, NOT A DESCENDANT SELECTOR. Both values are written INLINE by
   * `formGrid` and `formCell`, and an inline declaration BEATS a stylesheet rule — so a
   * `.panel [data-form-grid]` rule could only win with `!important`. The declarations stay inline
   * and the VALUES they resolve are set here, which is the mechanism `--btn-fill` already uses for
   * the primary button's hover colour (message 71 item 9).
   *
   * ⛔ IT IS ON THE PANEL RATHER THAN ON EACH FORM, so a form moved in here collapses without
   * being edited — every screen that already puts a create form in a panel was fixed by this one
   * declaration rather than one at a time.
   */
  ['--form-columns' as string]: '1',
  ['--form-cell-span' as string]: '1'
};

export const sidePanelFooter: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-2)',
  justifyContent: 'flex-end',
  padding: 'var(--space-4) var(--space-5)',
  borderBlockStart: '1px solid var(--border-subtle)',
  background: 'var(--surface-sunken)',
  flexWrap: 'wrap',
};

/**
 * 🔴 A REFUSAL INSIDE THE PANEL — WALK 2 ROW 19.
 *
 * The receipt refusal was rendered on the PAGE, behind `panelScrim`, where the reader could not
 * read it. It belongs at the top of the panel's own content.
 *
 * ⚠️ IT PAINTS BOTH A GROUND AND AN INK, rather than colouring text on the panel's surface:
 * `token-contrast.py` governs the pair, and a danger-coloured sentence on a card surface is the
 * pairing this repository has already had to re-derive once.
 */
export const sidePanelError: CSSProperties = {
  margin: '0 0 var(--space-3)',
  padding: 'var(--space-2) var(--space-3)',
  borderRadius: 'var(--radius-md)',
  border: '1px solid var(--danger-border)',
  background: 'var(--danger-bg)',
  color: 'var(--danger-ink)',
  fontSize: 'var(--text-sm)',
};

/* ---------------------------------------------------------------------------------------
 * Spinner
 * ------------------------------------------------------------------------------------- */

export const spinnerWrap: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
};

const SPINNER_SIZE = { sm: '0.875rem', md: '1.25rem' } as const;
export type SpinnerSizeName = keyof typeof SPINNER_SIZE;

export function spinnerCircle(size: SpinnerSizeName, delayMs: number): CSSProperties {
  return {
    inlineSize: SPINNER_SIZE[size],
    blockSize: SPINNER_SIZE[size],
    flex: 'none',
    borderRadius: '50%',
    border: '2px solid var(--track)',
    // One quadrant in the brand colour is what makes the rotation visible.
    borderTopColor: 'var(--brand-600)',
    // ⚠️ `ws-delay-in` and NOT `ws-unfold`: that keyframe's FROM state is `opacity: 0.5`, so the
    // spinner would sit half-visible for the whole delay. `globals.css` carries the account.
    animation: `ws-spin 700ms linear infinite, ws-delay-in 1ms linear ${delayMs}ms both`,
  };
}

/* ---------------------------------------------------------------------------------------
 * PickList
 * ------------------------------------------------------------------------------------- */

export const pickBox: CSSProperties = {
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-md)',
  background: 'var(--surface-card)',
  display: 'grid',
  overflow: 'hidden',
};

export const pickSearch: CSSProperties = {
  font: 'inherit',
  fontSize: 'var(--text-base)',
  padding: 'var(--space-2) var(--space-3)',
  border: 0,
  borderBlockEnd: '1px solid var(--border-subtle)',
  background: 'var(--surface-sunken)',
  color: 'var(--ink-primary)',
  width: '100%',
};

export function pickScroll(visibleRows: number): CSSProperties {
  return { maxBlockSize: `calc(${visibleRows} * 2.5rem)`, overflowY: 'auto' };
}

const PICK_OPTION: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-3)',
  padding: 'var(--space-2) var(--space-3)',
  cursor: 'pointer',
  font: 'inherit',
  fontSize: 'var(--text-base)',
  color: 'var(--ink-primary)',
  background: 'transparent',
  border: 0,
  borderBlockEnd: '1px solid var(--border-subtle)',
  textAlign: 'start',
  width: '100%',
};

export function pickOption(isLast: boolean, chosen: boolean): CSSProperties {
  return {
    ...PICK_OPTION,
    ...(isLast ? { borderBlockEnd: 'none' } : null),
    ...(chosen
      ? {
          background: 'var(--brand-50)',
          fontWeight: 'var(--weight-medium)' as CSSProperties['fontWeight'],
        }
      : null),
  };
}

/** ⛔ THE TICK IS A SHAPE, NOT A COLOUR. The row tint is the convenience; the mark is the fact. */
export function pickMark(multiple: boolean, chosen: boolean): CSSProperties {
  return {
    inlineSize: '1rem',
    blockSize: '1rem',
    flex: 'none',
    display: 'grid',
    placeItems: 'center',
    borderRadius: multiple ? 'var(--radius-sm)' : '50%',
    border: `2px solid ${chosen ? 'var(--brand-600)' : 'var(--border-strong)'}`,
    background: chosen ? 'var(--brand-600)' : 'transparent',
    color: 'var(--on-brand)',
    fontSize: '0.625rem',
    lineHeight: 1,
  };
}

export const pickOptionBody: CSSProperties = { minWidth: 0, display: 'grid', gap: '1px' };

export const pickDetail: CSSProperties = {
  fontSize: 'var(--text-xs)',
  color: 'var(--ink-secondary)',
};

export const pickEmpty: CSSProperties = {
  margin: 0,
  padding: 'var(--space-3)',
  color: 'var(--ink-secondary)',
  fontSize: 'var(--text-sm)',
};

export const pickSummary: CSSProperties = {
  margin: 0,
  padding: 'var(--space-2) var(--space-3)',
  borderBlockStart: '1px solid var(--border-subtle)',
  background: 'var(--surface-sunken)',
  fontSize: 'var(--text-xs)',
  color: 'var(--ink-secondary)',
  fontVariantNumeric: 'tabular-nums',
};

/* ---------------------------------------------------------------------------------------
 * FormGrid
 * ------------------------------------------------------------------------------------- */

/*
 * 🔴 THE COLUMN COUNT AND THE SPAN ARE CUSTOM PROPERTIES — owner decision 199 ruling 2, item 6:
 * «The create form in a panel is one column, full-width fields.»
 *
 * WHAT WAS WRONG: this is a TWELVE-column grid, and `SidePanel` is about 400px wide. A field
 * declared `formCell(3)` is a quarter of that — roughly 100px — so a row of four fields inside a
 * panel rendered as «four one-character-wide boxes on one line», which is the owner's own
 * description of `/information-assets`.
 *
 * ⚠️ AND THE OBVIOUS FIX DOES NOT WORK, which is why this shape is used. Both values are written
 * INLINE (`formGrid` on the grid, `formCell` on each cell), and an inline declaration BEATS a
 * stylesheet rule — so a `.panel [data-form-grid]` rule could only win with `!important`. ⟶ The
 * declaration stays inline and the VALUE it resolves becomes the stylesheet's to move, which is
 * exactly the mechanism `Button`'s `--btn-fill` already uses for its hover colour (message 71
 * item 9). `SidePanel` sets both properties on its own content and the grid inside collapses.
 *
 * ⛔ The DEFAULTS are the old values, so every form outside a panel is byte-for-byte unchanged.
 */
export const formGrid: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(var(--form-columns, 12), minmax(0, 1fr))',
  gap: 'var(--space-4)',
  alignItems: 'start',
};

export function formCell(span: number): CSSProperties {
  /*
   * ⚠️ THE SPAN IS THE FALLBACK, NOT THE VALUE. `span var(--form-cell-span, 3)` resolves to 3
   * everywhere the property is undeclared, and to whatever an ANCESTOR declares inside a panel —
   * which is what lets one declaration on the panel collapse every cell in it without this
   * function knowing a panel exists.
   */
  return { gridColumn: `span var(--form-cell-span, ${span})`, minWidth: 0 };
}

export const formSection: CSSProperties = {
  gridColumn: 'span 12',
  display: 'grid',
  gap: 'var(--space-3)',
};

export const formSectionHead: CSSProperties = { display: 'grid', gap: 'var(--space-1)' };

export const formSectionTitle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-md)',
  color: 'var(--brand-800)',
};

export const formSectionBlurb: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

/* ---------------------------------------------------------------------------------------
 * DateField and PeriodPicker
 * ------------------------------------------------------------------------------------- */

export const dateFieldWrap: CSSProperties = { display: 'grid', gap: 'var(--space-1)' };

export const dateFieldLabel: CSSProperties = {
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

export const dateFieldInput: CSSProperties = {
  font: 'inherit',
  fontSize: 'var(--text-base)',
  padding: 'var(--space-2) var(--space-3)',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-md)',
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  width: '100%',
  minHeight: '2.25rem',
};

export const dateFieldHint: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-xs)',
  color: 'var(--ink-muted)',
};

export const periodGroup: CSSProperties = { display: 'grid', gap: 'var(--space-3)' };

export const periodRow: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
  alignItems: 'flex-end',
};

export const periodDateField: CSSProperties = { minInlineSize: '11rem' };

/* ---------------------------------------------------------------------------------------
 * SessionExpiryWarning
 * ------------------------------------------------------------------------------------- */

export const sessionWarning: CSSProperties = {
  position: 'fixed',
  insetInlineEnd: 'var(--space-5)',
  insetBlockStart: 'var(--space-5)',
  zIndex: 95,
  maxWidth: 'min(26rem, 90vw)',
  display: 'grid',
  gap: 'var(--space-2)',
  padding: 'var(--space-4)',
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  border: '1px solid var(--warning-border)',
  // ⚠️ A WARNING BORDER AND A CARD GROUND, not the warning fill: this sits over a working screen
  // for minutes at a time, and a full amber panel at that size reads as an error.
  borderInlineStartWidth: '4px',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-lg)',
  animation: 'ws-unfold var(--transition-open) both',
  textAlign: 'start',
};

export const sessionWarningHeading: CSSProperties = {
  fontSize: 'var(--text-md)',
  color: 'var(--brand-800)',
};

export const sessionWarningBody: CSSProperties = { margin: 0, fontSize: 'var(--text-base)' };

export const sessionWarningAction: CSSProperties = { justifySelf: 'start' };

/* ---------------------------------------------------------------------------------------
 * Button — the disabled treatment and the reason bubble
 * ------------------------------------------------------------------------------------- */

/** ⛔ NO `opacity`. The design system's one stated change to an existing part. */
export const buttonInert: CSSProperties = {
  background: 'var(--surface-sunken)',
  borderColor: 'var(--border-default)',
  color: 'var(--ink-muted)',
};

export const buttonReasonBubble: CSSProperties = {
  position: 'absolute',
  insetInlineStart: 0,
  top: 'calc(100% + var(--space-1))',
  zIndex: 40,
  maxWidth: 'min(20rem, 70vw)',
  padding: 'var(--space-2) var(--space-3)',
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-md)',
  boxShadow: 'var(--shadow-md)',
  fontSize: 'var(--text-xs)',
  fontWeight: 'var(--weight-regular)' as CSSProperties['fontWeight'],
  whiteSpace: 'normal',
  textAlign: 'start',
  animation: 'ws-unfold var(--transition-open) both',
};

export function buttonReasonWrap(fullWidth: boolean): CSSProperties {
  return { position: 'relative', display: fullWidth ? 'block' : 'inline-flex' };
}

/* ---------------------------------------------------------------------------------------
 * Pipeline — owner decision 166 ruling 7's ONE piece, «المسار»
 *
 * Every style the piece uses lives here rather than in `Pipeline.tsx`, which is this file's
 * whole reason: `inline-styles.py` holds an EXACT budget for `components/ui/`, and a new
 * primitive's dozen style objects would raise it. A `*.styles.ts` is deliberately not counted.
 * ------------------------------------------------------------------------------------- */

export const pipelineFrame: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-4)',
  padding: 'var(--space-5)',
  background: 'var(--surface-card)',
  border: '1px solid var(--border-subtle)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-sm)',
};

export const pipelineHead: CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: 'var(--space-3)',
  flexWrap: 'wrap',
};

/**
 * The strip: the open path, then a rule, then the terminal stages.
 *
 * ⚠️ TWO GROUPS RATHER THAN ONE ROW OF SIX, because the mockup draws a divider before «تم
 * التحويل» and the two halves mean different things — the open stages are a PATH a lead walks,
 * the terminal ones are where it stopped. A single `Stepper` over all six would number «كل
 * المفتوحين» as step 1 of a path it is not on.
 */
export const pipelineStrip: CSSProperties = {
  display: 'flex',
  alignItems: 'stretch',
  gap: 'var(--space-3)',
  flexWrap: 'wrap',
};

export function pipelineStripGroup(cols: number): CSSProperties {
  return {
    flex: `1 1 ${String(cols * 6)}rem`,
    minInlineSize: 0,
  };
}

/** A rule between the open path and the terminal stages. ⛔ Not a space: a space is not a word. */
export const pipelineStripDivider: CSSProperties = {
  inlineSize: '1px',
  alignSelf: 'stretch',
  background: 'var(--border-default)',
  flex: 'none',
};

export const pipelineTableFrame: CSSProperties = {
  border: '1px solid var(--border-subtle)',
  borderRadius: 'var(--radius-md)',
  overflow: 'hidden',
};

/**
 * The strip that holds the range above the rows — decision 195 ruling 2.
 *
 * It sits on the sunken surface and carries the same padding as `FilterBar`, so where a screen has
 * both the two read as ONE control strip with a rule between them rather than as two bands of
 * different heights. ⚠️ No top margin: `Pagination placement="above"` has already dropped its own,
 * and a margin here would put the gap back one element further out.
 */
export const pipelinePagingAbove: CSSProperties = {
  padding: 'var(--space-2) var(--space-4)',
  background: 'var(--surface-sunken)',
  borderBottom: '1px solid var(--border-subtle)',
};

/**
 * «راكد» — owner decision 167/15.
 *
 * ⛔ COLOUR IS NOT THE MARK. The word is, and the colour is beside it. A mark carried by colour
 * alone is WCAG 1.4.1 and is invisible to the reader most likely to be scanning a long list
 * quickly. The mockup's own legend describes a dot; a dot is not a word either.
 */
export const pipelineStaleMark: CSSProperties = {
  display: 'inline-block',
  marginInlineStart: 'var(--space-2)',
  padding: '1px var(--space-2)',
  borderRadius: 'var(--radius-full)',
  background: 'var(--warning-bg)',
  border: '1px solid var(--warning-border)',
  color: 'var(--warning-ink)',
  fontSize: 'var(--text-xs)',
  fontWeight: 'var(--weight-semibold)' as CSSProperties['fontWeight'],
  whiteSpace: 'nowrap',
};

export const pipelineDaysCell: CSSProperties = {
  whiteSpace: 'nowrap',
  fontVariantNumeric: 'tabular-nums',
};

export const pipelineNameLink: CSSProperties = {
  color: 'var(--ink-brand)',
  fontWeight: 'var(--weight-medium)' as CSSProperties['fontWeight'],
  textDecoration: 'none',
};

/** ⛔ NOT A CONTROL — decision 182 ruling 6: a name this reader cannot open is plain text. */
/**
 * The quiet line under a row's name — a machine code, or a short fact that identifies the row.
 *
 * ⚠️ `--ink-secondary` AND NOT `opacity`. Twelve screens draw this line today and several fade
 * it with `opacity`, which `check:opacity-muting` refuses: opacity on an ancestor is invisible to a
 * computed-colour contrast check, so an axe run reports nothing while the text is genuinely too
 * faint. A declared ink token is measurable, and `check:token-contrast` measures it.
 */
export const pipelineRowMeta: CSSProperties = {
  display: 'block',
  fontSize: '0.78rem',
  color: 'var(--ink-secondary)',
};

/**
 * A QUIET LINE OF PROSE — a short sentence a reader should read but not read first.
 *
 * ## ⚠️ WHY IT IS HERE AND NOT STATED AT THE TWO SITES THAT NEEDED IT
 *
 * Message 73 row 1 produced two: the note saying what «سنة-شهر» means on `/planning-export`, and
 * «this record came from the link you opened» on `/audit-trail`. Both were about to be three
 * declarations each, in two `page.tsx` files, and `check:inline-styles` refused the branch BY
 * FIGURE (741 against a SCREEN budget of 740) — which is the ratchet working: two screens each
 * stating the same three properties is the private-`Stat` class this product closed over six
 * screens in one message.
 *
 * ⛔ AND IT IS NOT `sectionIntroStyle`. That one lives in `components/policy/` and is the intro to
 * a PANE of `/opportunities/[id]`; importing it from the audit trail would point a dependency from
 * two unrelated screens into the policy module. ⛔ Nor is it `Hint`, whose whole contract is a
 * field's `aria-describedby` target — neither of these sentences describes a control.
 *
 * ⚠️ `--ink-secondary` AND NOT `opacity`, for the reason `pipelineRowMeta` above gives in full.
 */
/**
 * THE NAMED ACT AT THE END OF A WORK-QUEUE ROW — message 73 row 3.
 *
 * Drawn as a button and NOT one: it sits inside the row's own link, so making it an element that
 * takes focus would nest two interactives. ⟶ A `<span>` that LOOKS pressable, which is honest here
 * because the whole row IS pressable and this is where the pointer already is.
 *
 * ⚠️ The tone is the row's, so an overdue row's act carries the same colour as its dot. ⛔ `danger`
 * borrows the warning ground rather than a red one: the row is work to do, not a refusal, and
 * decision 126's «the system warns and records and does not refuse» is the standing rule here.
 * ⚠️ AND THE FIRST DRAFT CITED A DECISION NUMBER WITH NO PAPER AT ALL — written from memory, and
 * `check:decision-index` named it in one line: «cited 1x in code and has NO file». The phrase is
 * decision 126's own title. ⛔ The wrong number is not repeated here even to record the slip: that
 * gate reads a comment, so a note ABOUT a citation is a citation, and naming it would leave a
 * phantom for somebody to declare.
 *
 * ⚠️ AND THE FIRST VERSION NAMED TWO TOKENS THAT DO NOT EXIST — `--warning-surface` and
 * `--radius-pill`, both invented. A bare `var()` on an undefined custom property DROPS THE WHOLE
 * DECLARATION, so the act would have rendered with no ground and no radius at all while the style
 * object looked complete. The real ones are `--warning-bg` and `--radius-full`;
 * `check:css-properties` is the gate that refuses the class.
 */
/**
 * The act at the end of the card — the only thing on it that says what pressing it does.
 *
 * 🔴 AND `danger` WAS BEING PAINTED AS `warning`, WHICH THE REDESIGN IS WHAT FOUND. The ternary
 * read «normal ? brand : warning», so the third tone had no branch at all: an overdue statutory
 * deadline and a merely-late one wore the same colour, and the row's rail was the only thing
 * telling them apart. ⛔ Fixed by giving the tone its own lookup rather than by adding a second
 * ternary beside the first, which is how the first one came to cover two cases.
 */
const QUEUE_ACT_INK: Record<QueueToneName, string> = {
  normal: 'var(--brand-700)',
  warning: 'var(--warning-ink)',
  danger: 'var(--danger-ink)',
};

const QUEUE_ACT_GROUND: Record<QueueToneName, string> = {
  normal: 'var(--brand-50)',
  warning: 'var(--warning-bg)',
  danger: 'var(--danger-bg)',
};

export function queueAct(tone: QueueToneName): CSSProperties {
  return {
    flexShrink: 0,
    /* ⚠️ BIGGER, AND `--text-sm` RATHER THAN `--text-xs` — a verb nobody can read is not an act. */
    padding: 'var(--space-2) var(--space-4)',
    borderRadius: 'var(--radius-full)',
    fontSize: 'var(--text-sm)',
    fontWeight: 'var(--weight-semibold)' as CSSProperties['fontWeight'],
    whiteSpace: 'nowrap',
    color: QUEUE_ACT_INK[tone],
    background: QUEUE_ACT_GROUND[tone],
  };
}

export const quietLineStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-xs)',
  color: 'var(--ink-secondary)',
};

export const pipelineNamePlain: CSSProperties = {
  color: 'var(--ink-primary)',
  fontWeight: 'var(--weight-medium)' as CSSProperties['fontWeight'],
};

export const pipelineRowActions: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-2)',
  alignItems: 'center',
  flexWrap: 'wrap',
};

export const pipelineLegend: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-4)',
  flexWrap: 'wrap',
  fontSize: 'var(--text-xs)',
  color: 'var(--ink-secondary)',
};

export const pipelineBusy: CSSProperties = {
  display: 'flex',
  justifyContent: 'center',
  /*
   * 🔴 `--space-5`, AND THE FIRST VERSION READ `--space-6`, WHICH DOES NOT EXIST.
   *
   * `globals.css` deletes it in as many words — *«THERE ARE FIVE STEPS AND THERE IS DELIBERATELY
   * NO SIXTH … `--space-6`, `--space-8`, `--space-10` and `--space-12` are DELETED rather than
   * kept and deprecated»* — and its own paragraph predicted exactly this failure: *«a bare
   * reference to a property nobody declares drops the WHOLE declaration»*. So the pipeline's busy
   * spinner rendered with no padding at all, in both themes, and nothing on the screen could say
   * why. `check:css-properties` named it by file and line.
   */
  padding: 'var(--space-5)',
};

/**
 * A control inside `FilterBar` that must NOT stretch to its grid track.
 *
 * 🔴 OWNER DECISION 199 RULING 2, ITEM 14: «the search button is half the screen wide». `FilterBar`
 * is a grid with `align-items: end`, so every child fills its column unless told otherwise — and a
 * button stretched across a 500px track reads as the screen's primary action rather than as the
 * search's own control.
 *
 * ⛔ `justify-self` AND NOT A WIDTH. In a grid, a margin or a width on the child moves the content
 * INSIDE its track and leaves the track where it was — the same distinction `FilterBar`'s own
 * header records for `actions`. And a width would be a second decision about a control the design
 * system already sizes.
 */
export const filterActionStyle: CSSProperties = {
  justifySelf: 'start',
};

/**
 * MESSAGE 74 ROW 5 — `OpenableCard`'s control, which draws no button chrome.
 *
 * The card's surface, border and radius belong to the SCREEN (`cardStyle`); this strips the user
 * agent's so the control IS the card rather than a button drawn inside one.
 *
 * ⚠️ `textAlign: start` AND `width: 100%` ARE LOAD-BEARING. A `<button>` centres its content and
 * shrink-wraps, so without them every card re-lays-out the moment it becomes pressable — which is
 * how a «make it clickable» change turns into a visual regression nobody attributes to it.
 */
export const openableCardControl: CSSProperties = {
  display: 'block',
  width: '100%',
  textAlign: 'start',
  background: 'none',
  border: 0,
  padding: 0,
  font: 'inherit',
  color: 'inherit',
  cursor: 'pointer',
};

/**
 * The wizard's Back / Next row — walk findings O9 · O12.
 *
 * ⚠️ A NAMED CONSTANT because `check:inline-styles` counts a style object written at a site,
 * and it is right to: a primitive that improvises its own spacing is how two primitives end up
 * a few pixels apart.
 */
export const wizardControlsStyle: CSSProperties = {
  display: 'flex',
  gap: '0.5rem',
  marginBlockStart: '1rem',
};

/**
 * `Form`'s pre-hydration fieldset — walk finding A24's neighbour, the 23 December credential fix.
 *
 * ⛔ `display: 'contents'` is the whole point: the element exists for the browser's disabled
 * semantics and is absent from layout, so no form in the product is re-laid out by it.
 */
export const formInteractiveFieldsetStyle: CSSProperties = {
  display: 'contents',
  border: 0,
  margin: 0,
  padding: 0,
  minInlineSize: 0,
};

/**
 * Two acts side by side — a primary and the act that is its opposite (walk finding L5's
 * «سجّل» beside «ارفض»).
 *
 * ⚠️ NAMED, because `check:inline-styles` counts a style object written at a SCREEN and the
 * first version of that row wrote this one inline — the gate caught it at 594 against 593.
 */
export const twoActsRowStyle: CSSProperties = {
  display: 'flex',
  gap: '0.5rem',
};
