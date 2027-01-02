import type { CSSProperties } from 'react';

/**
 * THE WORKING-CALENDAR SCREEN'S OWN STYLES — message 73, owner decision 200.
 *
 * ⚠️ A ROW, NOT A `Field`. A `Field` draws its label ABOVE its control, and a checkbox reads as
 * its label's subject only when the words sit beside it — the `/employees` call, where twenty
 * fields and a «give them a login» box settled the same question.
 *
 * ⛔ And the shape is COPIED rather than imported from `/communications`, which declares an
 * identical one: that file's lives under `components/customer-service/`, and a calendar screen
 * importing from the customer-service module would point a dependency between two features that
 * have nothing to do with each other. ⚠️ Two copies of a four-line layout object is the cheaper
 * mistake; a dependency between unrelated features is the one this repository keeps paying for.
 */
/**
 * The two blocks of the week tab, with air between them.
 *
 * ⚠️ FOUND IN THE SCREENSHOT, NOT IN A TEST — decision 201 ruling 4's whole point. «الأسبوع
 * السارية أيامه الآن» ended and «سجلّ الإعلانات» began on the next line with nothing between
 * them, which every assertion in the spec was satisfied by.
 */
export const calendarStackStyle: CSSProperties = {
  display: 'grid',
  // Without it a phone gives the column the table's width, and the sentences above it are cut.
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: 'var(--space-5)',
};

/** The week in force: its heading and its two facts, each line clear of the next. */
export const inForceBlockStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
};

export const checkboxRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  padding: 'var(--space-1) 0',
};
