import type { CSSProperties, ReactNode } from 'react';
import type { DataAttributes } from './data-attributes';

/*
 * The standard content container. A Card carries a title only when the title
 * says something the content does not — frontend directive §3, nothing on a
 * page that is not earning its place.
 *
 * It forwards `data-*` — see `data-attributes.ts` for why a named `data-testid` was not enough.
 * `/retention-disposal` hangs `data-testid` on two of its sections, and before this those two
 * hooks type-checked and went nowhere.
 *
 * `style` IS THE BOX, `contentStyle` IS WHAT IS IN IT. The children sit in the card's own inner
 * block, so a grid or a gap written in `style` lays out one child — the block — and the children
 * themselves run together in one line: the customer wizard's first step read «فردله رقم وطني».
 * A caller that wants its children in a column or a grid says so in `contentStyle`;
 * `card-layout.guard.test.ts` refuses a `display` in `style`.
 */
export function Card({
  title,
  description,
  actions,
  children,
  padded = true,
  style,
  contentStyle,
  ...dataAttributes
}: {
  title?: ReactNode;
  description?: ReactNode;
  /** Right-aligned (inline-end) controls in the header, e.g. an Export button. */
  actions?: ReactNode;
  children?: ReactNode;
  padded?: boolean;
  /** The card's own box: its width, its border, its place in the page. */
  style?: CSSProperties;
  /** How the children are laid out inside the card. */
  contentStyle?: CSSProperties;
} & DataAttributes) {
  const hasHeader = Boolean(title || description || actions);
  return (
    <section
      {...dataAttributes}
      style={{
        background: 'var(--surface-card)',
        border: '1px solid var(--border-default)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: 'var(--shadow-sm)',
        overflow: 'hidden',
        ...style,
      }}
    >
      {hasHeader ? (
        <header
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 'var(--space-4)',
            padding: 'var(--space-4) var(--space-5)',
            borderBottom: children ? '1px solid var(--border-subtle)' : 'none',
          }}
        >
          <div style={{ minWidth: 0 }}>
            {title ? (
              <h3
                style={{
                  fontSize: 'var(--text-md)',
                  fontWeight:
                    'var(--weight-semibold)' as CSSProperties['fontWeight'],
                }}
              >
                {title}
              </h3>
            ) : null}
            {description ? (
              <p
                style={{
                  marginTop: 'var(--space-1)',
                  fontSize: 'var(--text-sm)',
                  color: 'var(--ink-secondary)',
                }}
              >
                {description}
              </p>
            ) : null}
          </div>
          {actions ? (
            <div
              style={{ display: 'flex', gap: 'var(--space-2)', flexShrink: 0 }}
            >
              {actions}
            </div>
          ) : null}
        </header>
      ) : null}
      {children ? (
        <div
          style={
            padded
              ? { padding: 'var(--space-5)', ...contentStyle }
              : contentStyle
          }
        >
          {children}
        </div>
      ) : null}
    </section>
  );
}

/** Page title block. One per screen, above the content. */
export function PageHeader({
  title,
  description,
  actions,
  ...dataAttributes
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
} & DataAttributes) {
  return (
    <header
      {...dataAttributes}
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 'var(--space-4)',
        flexWrap: 'wrap',
        /*
         * NO BOTTOM MARGIN. `pageStackStyle` spaces a page's children with one gap, so a margin
         * here is a second answer to the same question — and it was 22px against the page's own
         * step, which is how a heading ends up fractionally further from its content on every
         * screen than the sections below it are from each other.
         */
      }}
    >
      <div style={{ minWidth: 0 }}>
        <h1 style={{ fontSize: 'var(--text-2xl)' }}>{title}</h1>
        {description ? (
          <p
            style={{
              marginTop: 'var(--space-2)',
              fontSize: 'var(--text-base)',
              color: 'var(--ink-secondary)',
              maxWidth: '60ch',
            }}
          >
            {description}
          </p>
        ) : null}
      </div>
      {/*
        ⚠️ THE SLOT IS NAMED — `data-page-actions`, the same shape `data-record-head` already uses
        one component over. A screen's create control lives here (195/2: «+ مطالبة جديدة», on the
        far edge), and every screen names its own act in its own Arabic — so a test that wanted
        «the create control» had to match thirteen different strings, which is exactly the
        label-taking locator that fails an Arabic run with «element(s) not found» and reads like a
        missing control rather than like a wrong locator.
      */}
      {actions ? (
        <div
          data-page-actions=""
          style={{ display: 'flex', gap: 'var(--space-2)', flexShrink: 0 }}
        >
          {actions}
        </div>
      ) : null}
    </header>
  );
}
