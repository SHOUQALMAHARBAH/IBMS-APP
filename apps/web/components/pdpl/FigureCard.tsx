import type { ReactNode } from 'react';
import {
  cfCardStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';
import { moneyFigureStyle } from '../finance/money.styles';

/** One figure above a register: what it counts, the figure, and what stands beside it. */
export function FigureCard({
  title,
  figure,
  beside,
  testId,
}: {
  title: string;
  figure: string;
  beside: ReactNode;
  testId: string;
}) {
  return (
    <section style={cfCardStyle} data-testid={testId}>
      <span style={cfQuietStyle}>{title}</span>
      <div style={cfRowStyle}>
        <span style={moneyFigureStyle}>{figure}</span>
        {typeof beside === 'string' ? (
          <span style={cfQuietStyle}>{beside}</span>
        ) : (
          beside
        )}
      </div>
    </section>
  );
}
