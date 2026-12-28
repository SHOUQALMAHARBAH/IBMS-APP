/**
 * WALK 3 PART 2 ROW 2, DECISION 237 — nothing about a customer reaches the operational log.
 *
 * Bodies were never logged; two other ways in were open. An ADDRESS carries whatever a screen
 * searches for (`?legalName=…`), and an ERROR carries what the database said, which on a refused row
 * is the row itself («Failing row contains (…)»). Both pass through here.
 */

/** The path alone. The query's NAMES are kept beside it, never a value. */
export function addressForLog(url: string | undefined): {
  url: string | undefined;
  query?: string[];
} {
  if (url === undefined) return { url };
  const at = url.indexOf('?');
  if (at === -1) return { url };
  const names = [...new URLSearchParams(url.slice(at + 1)).keys()];
  return { url: url.slice(0, at), query: [...new Set(names)] };
}

const VALUES: readonly [RegExp, string][] = [
  // Prisma prints the whole call, its data included, when it refuses one before sending it.
  [
    /(Invalid `[^`]*` invocation[^\n]*\n)[\s\S]*?(\n\n(?:Argument|Unknown|Invalid value)[^\n]*)/g,
    '$1[values removed]$2',
  ],
  [/Failing row contains \((?:[^()]|\([^()]*\))*\)/g, 'Failing row [removed]'],
  [/Key \(([^)]*)\)=\((?:[^()]|\([^()]*\))*\)/g, 'Key ($1)=[removed]'],
  [/[^\s"'<>(),;:=/]+@[^\s"'<>(),;:=/]+\.[^\s"'<>(),;:=/]+/g, '[e-mail]'],
  [/(?<!\d)(?:\+?962|0)?7[789]\d{7}(?!\d)/g, '[phone]'],
  [/(?<![\w-])\d{10}(?![\w-])/g, '[number]'],
];

export function withoutPersonalData(text: string): string {
  return VALUES.reduce((left, [what, mark]) => left.replace(what, mark), text);
}
