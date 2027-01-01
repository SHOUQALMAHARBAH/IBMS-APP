import type { CSSProperties, ReactNode } from 'react';

import type { DataAttributes } from './data-attributes';
import {
  formCell,
  formGrid,
  formSection,
  formSectionBlurb,
  formSectionHead,
  formSectionTitle,
} from './design-system.styles';

/*
 * A FORM ON A FIXED GRID. Owner message 65 §2: *«Form on a fixed grid: label above the field,
 * always; errors under the field (decisions 172/176 keep working).»*
 *
 * ## ⛔ IT DOES NOT TOUCH THE FIELD, THE LABEL OR THE ERROR
 *
 * That parenthetical is the whole specification of what this must NOT do. Decision 172 put every
 * validation failure on a rule CODE and `useFieldErrors` owns a form's four facts; decision 176
 * ruling 2 put «بعض الخانات تحتاج تصحيحاً.» above a form with two or more wrong fields, beside
 * each field's own sentence, with focus moving to the first wrong one. `Field.tsx` already
 * renders the label above its control and the error under it, with `aria-invalid` and
 * `aria-describedby` wired.
 *
 * ⟶ So this is LAYOUT AND NOTHING ELSE: it decides where fields sit relative to each other.
 *   Every field inside it is still a `Field`, every error is still that field's own, and ⛔ a
 *   second error-rendering path here would be a second home for decision 172's work.
 *
 * ## WHY A GRID RATHER THAN A STACK
 *
 * The design system's layout rule: *«Content sits on a 12-column grid up to `content-max`»* and
 * *«Lay out with grid/flex `gap`, never per-element margins»*. A form built as a stack of
 * full-width rows wastes two thirds of a desktop width on a date field, and a form built with
 * per-element margins drifts off the spacing scale the moment somebody adds a field.
 *
 * `span` is in twelfths. A field that must not share its row takes 12; a date takes 4; a pair of
 * names takes 6 each. ⚠️ Below 720px everything collapses to one column — the design system's
 * own breakpoint — because a 4-wide field on a phone is four characters wide.
 */

/** Twelfths. The design system's grid, so a form lines up with the page it sits on. */
export type FormSpan = 3 | 4 | 6 | 8 | 12;

export interface FormGridProps extends DataAttributes {
  children: ReactNode;
  style?: CSSProperties;
}

export function FormGrid({
  children,
  style,
  ...dataAttributes
}: FormGridProps) {
  return (
    <div
      style={style ? { ...formGrid, ...style } : formGrid}
      data-form-grid="true"
      {...dataAttributes}
    >
      {children}
    </div>
  );
}

export interface FormCellProps extends DataAttributes {
  span?: FormSpan;
  children: ReactNode;
  style?: CSSProperties;
}

/**
 * One field's place on the grid.
 *
 * ⚠️ THE COLLAPSE IS A `min()` RATHER THAN A MEDIA QUERY, and that is deliberate: a media query
 * inside an inline style is not expressible, and moving this to a stylesheet would put the span —
 * which is per-field data — into CSS. `min(100%, …)` cannot express a breakpoint, so the
 * responsive rule lives in `globals.css` keyed on `[data-form-grid]`, where one rule covers every
 * form in the product instead of one rule per form.
 */
export function FormCell({
  span = 12,
  children,
  style,
  ...dataAttributes
}: FormCellProps) {
  return (
    <div
      style={style ? { ...formCell(span), ...style } : formCell(span)}
      data-form-cell={String(span)}
      {...dataAttributes}
    >
      {children}
    </div>
  );
}

/**
 * A titled group of fields, spanning the whole grid and holding its own grid inside.
 *
 * A long form needs sections or it is a wall; `SidePanel` is where a long one usually lives.
 */
export function FormSection({
  title,
  description,
  children,
  style,
  ...dataAttributes
}: {
  title: string;
  description?: string;
  children: ReactNode;
  style?: CSSProperties;
} & DataAttributes) {
  return (
    <div
      style={style ? { ...formSection, ...style } : formSection}
      {...dataAttributes}
    >
      <div style={formSectionHead}>
        <h3 style={formSectionTitle}>{title}</h3>
        {description ? <p style={formSectionBlurb}>{description}</p> : null}
      </div>
      <FormGrid>{children}</FormGrid>
    </div>
  );
}
