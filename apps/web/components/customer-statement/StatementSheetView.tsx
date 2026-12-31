import type {
  StatementSheet,
  StatementTable,
} from '../../lib/mandate/customer-page-api';

/**
 * MODULE 17 — the statement as the customer reads it, on his page and on the employee's screen. Every
 * word and figure is the api's, and the paper is made of the same sheet.
 *
 * ⚠️ THE ROLES ARE WRITTEN OUT ON PURPOSE. Where the sheet is narrow, or its type large, `globals.css`
 * stands each row on its own as a card; a browser that lays a table out as blocks stops telling a
 * screen reader that it is one, unless it is told.
 */
export function StatementSheetView({
  sheet,
  topHeading,
  largeType,
}: {
  sheet: StatementSheet;
  /** The page's own first heading is `h1` where the sheet is the page. */
  topHeading: 1 | 2;
  largeType: boolean;
}) {
  const Title = topHeading === 1 ? 'h1' : 'h2';
  const Section = topHeading === 1 ? 'h2' : 'h3';
  const Table = topHeading === 1 ? 'h3' : 'h4';
  return (
    <article
      lang={sheet.language}
      dir={sheet.language === 'ar' ? 'rtl' : 'ltr'}
      data-statement={largeType ? 'large' : 'regular'}
      data-testid="statement-sheet"
    >
      <header>
        <p data-statement-office="">
          <strong>
            <bdi>{sheet.office.name}</bdi>
          </strong>
        </p>
        <Lines of={sheet.office.lines} quiet />
        <Title>{sheet.title}</Title>
        <Lines of={[...sheet.customer, sheet.period, sheet.preparedOn]} />
      </header>

      <section aria-label={sheet.summary.heading}>
        <Section>{sheet.summary.heading}</Section>
        {sheet.summary.groups.map((group) => (
          <table key={group.caption} data-statement-summary="">
            <caption>{group.caption}</caption>
            <tbody>
              {group.lines.map((line) => (
                <tr key={line.label} data-strong={line.strong ? '' : undefined}>
                  <th scope="row">{line.label}</th>
                  <td data-numeric="">{line.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </section>

      {sheet.sections.map((section) => (
        <section key={section.key} aria-label={section.heading}>
          <Section>{section.heading}</Section>
          {section.tables.length === 0 ? <p>{section.empty}</p> : null}
          {section.tables.map((table) => (
            <div key={table.key}>
              {table.rows.length === 0 ? (
                <Table>{table.caption}</Table>
              ) : (
                <Rows table={table} />
              )}
              <Lines of={table.notes} quiet />
            </div>
          ))}
        </section>
      ))}

      <section aria-label={sheet.complaints.title}>
        <Section>{sheet.complaints.title}</Section>
        <p>{sheet.complaints.lead}</p>
        {sheet.complaints.levels.map((level) => (
          <div key={level.level} data-complaint-level={level.level}>
            <Table>{level.heading}</Table>
            <Lines of={level.lines} quiet />
          </div>
        ))}
      </section>
    </article>
  );
}

function Lines({ of, quiet }: { of: string[]; quiet?: boolean }) {
  return of.map((line) => (
    <p key={line} data-quiet={quiet ? '' : undefined}>
      {line}
    </p>
  ));
}

function Rows({ table }: { table: StatementTable }) {
  return (
    <table role="table" data-statement-rows="">
      <caption>{table.caption}</caption>
      <thead role="rowgroup">
        <tr role="row">
          {table.heads.map((head, i) => (
            <th
              key={head}
              role="columnheader"
              scope="col"
              data-numeric={table.figures[i] ? '' : undefined}
            >
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {table.rows.map((row, at) => (
          <tr key={at} role="row">
            {row.map((value, i) =>
              i === 0 ? (
                <th key={i} role="rowheader" scope="row">
                  <bdi>{value}</bdi>
                </th>
              ) : (
                <td
                  key={i}
                  role="cell"
                  data-numeric={table.figures[i] ? '' : undefined}
                  data-head={table.heads[i]}
                >
                  <bdi>{value}</bdi>
                </td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
