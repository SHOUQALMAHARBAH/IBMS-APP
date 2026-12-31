/**
 * What a paper is saved under when it is handed to a customer: its own name in his reader's language and
 * its own number, never an id. A mark a file name may not hold, «2026/14», becomes a dash.
 */
export function paperFileName(name: string, number?: string | null): string {
  const words = [name, number ?? ''].join(' ');
  return `${words
    .replace(/\p{Cf}/gu, '')
    .replace(/[\\/:*?"<>|]+/gu, '-')
    .replace(/\s+/gu, ' ')
    .trim()}.pdf`;
}
