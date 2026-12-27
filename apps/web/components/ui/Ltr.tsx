import type { CSSProperties, ReactNode } from 'react';
import type { DataAttributes } from './data-attributes';

/**
 * A value that reads LEFT TO RIGHT whatever language surrounds it: a phone number, an e-mail
 * address, a reference, a registration number.
 *
 * MODULE 13 PART 0 ITEM 6. In an Arabic line a phone number's plus sign is a NEUTRAL character:
 * it takes the direction of the paragraph, so «+962795469413» is drawn «962795469413+» unless
 * the value is isolated. Each screen had answered this for itself — `<bdi>`, `<bdi dir="ltr">`,
 * or nothing — and the ones that answered «nothing» are the defect.
 *
 * ⚠️ `dir="ltr"` AND NOT `<bdi>` ALONE. A bare `<bdi>` takes its direction from the first STRONG
 * character, and a phone number has none, so what it does is left to the browser's fallback.
 *
 * ⚠️ AN INLINE BLOCK, so a long e-mail that wraps on a phone wraps INSIDE a left-to-right box:
 * its second line continues the first rather than being re-ordered against the Arabic around it.
 */
const ltrStyle: CSSProperties = {
  direction: 'ltr',
  unicodeBidi: 'isolate',
  display: 'inline-block',
  maxInlineSize: '100%',
  overflowWrap: 'anywhere',
  textAlign: 'start',
  verticalAlign: 'top',
};

export function Ltr({
  children,
  ...dataAttributes
}: { children: ReactNode } & DataAttributes) {
  return (
    <bdi dir="ltr" data-ltr="true" style={ltrStyle} {...dataAttributes}>
      {children}
    </bdi>
  );
}

/**
 * The same, for a value that may be ABSENT: the value reads left to right, and the sentence that
 * stands in for a missing one is drawn as the Arabic it is — never inside a left-to-right box,
 * which would put its full stop on the wrong side.
 *
 * The data attributes go on whichever of the two is drawn, so a test that finds the cell by its
 * hook finds it whether or not the record has the value yet.
 */
export function LtrOr({
  value,
  fallback,
  ...dataAttributes
}: {
  value: string | null | undefined;
  fallback: ReactNode;
} & DataAttributes) {
  if (value === null || value === undefined || value === '') {
    return <bdi {...dataAttributes}>{fallback}</bdi>;
  }
  return <Ltr {...dataAttributes}>{value}</Ltr>;
}
