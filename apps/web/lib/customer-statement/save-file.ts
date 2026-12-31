/** Hands a PDF the page already holds to the reader's own device. `name` is without its ending. */
export function savePdf(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function saveBase64Pdf(base64: string, name: string): void {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  savePdf(new Blob([bytes], { type: 'application/pdf' }), name);
}
