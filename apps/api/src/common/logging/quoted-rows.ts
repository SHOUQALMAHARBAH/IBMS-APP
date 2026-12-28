/**
 * WALK 3 PART 2 ROW 2, DECISION 237 — a database error quotes the row it refused.
 *
 * `scrubbed` cuts an e-mail, a telephone and a national number out of any sentence; a name has no
 * shape of its own to be cut by. Here the whole quotation goes: Prisma prints the call with its data,
 * and the database prints the row («Failing row contains (…)») or the key it refused.
 */
const QUOTED: readonly [RegExp, string][] = [
  [
    /(Invalid `[^`]*` invocation[^\n]*\n)[\s\S]*?(\n\n(?:Argument|Unknown|Invalid value)[^\n]*)/g,
    '$1[values removed]$2',
  ],
  [/Failing row contains \((?:[^()]|\([^()]*\))*\)/g, 'Failing row [removed]'],
  [/Key \(([^)]*)\)=\((?:[^()]|\([^()]*\))*\)/g, 'Key ($1)=[removed]'],
];

export function withoutQuotedRows(text: string): string {
  return QUOTED.reduce((left, [what, mark]) => left.replace(what, mark), text);
}
