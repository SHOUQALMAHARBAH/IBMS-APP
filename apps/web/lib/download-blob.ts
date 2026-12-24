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
