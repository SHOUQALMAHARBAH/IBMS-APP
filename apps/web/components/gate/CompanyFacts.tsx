import type { ReactNode } from 'react';
import {
  cgQuietStyle,
  cgPlainTextStyle,
  ciFactsStyle,
} from './company-gate.styles';

/** Short facts side by side: the word above its value, two or more to a line where there is room. */
export function CompanyFacts({
  rows,
}: {
  rows: readonly { term: string; value: ReactNode }[];
}) {
  return (
    <dl style={ciFactsStyle}>
      {rows.map((row) => (
        <div key={row.term}>
          <dt style={cgQuietStyle}>{row.term}</dt>
          <dd style={cgPlainTextStyle}>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
