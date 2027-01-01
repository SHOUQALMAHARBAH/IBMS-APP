const EXTENSION: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    '.docx',
};

/** The name of a file whose kind is known only once it arrived: a form, or the signed copy of one. */
export const nameWithKind = (blob: Blob, name: string): string =>
  `${name}${EXTENSION[blob.type.split(';')[0]] ?? ''}`;

/**
 * Hands a fetched file to the browser under its own name.
 *
 * The same five lines stood in four screens (policy schedule, certificate, comparison, invoice);
 * the two module 5 added are the fifth and sixth, so they share one. The object URL is revoked
 * on the spot — the click has already taken the bytes.
 */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
