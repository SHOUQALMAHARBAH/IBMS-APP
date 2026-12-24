/**
 * `Content-Disposition: attachment` for a file whose name a person typed.
 *
 * An insurer's form is called «نموذج طلب تأمين مركبة.docx», and an HTTP header is ASCII: written
 * raw, the name is either mangled by the browser or refuses to be a header at all. RFC 6266 §4.3
 * gives both spellings — an ASCII `filename` for an old client and `filename*` carrying the real
 * name in UTF-8 — and a browser that understands the second prefers it.
 *
 * ⛔ The name is also what an uploader controls, so nothing of it reaches the header unescaped:
 * the fallback keeps letters, digits, dot, dash and underscore only, and the real name is
 * percent-encoded whole.
 */
export function attachmentDisposition(fileName: string): string {
  const extension = /\.[A-Za-z0-9]{1,8}$/.exec(fileName)?.[0] ?? '';
  const stem = fileName
    .slice(0, fileName.length - extension.length)
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const fallback = `${stem === '' ? 'file' : stem}${extension}`;
  // A lone surrogate — half of an emoji a truncation once split — makes `encodeURIComponent`
  // THROW, which would be a 500 on every download of that file. It is replaced, not refused.
  const encoded = encodeURIComponent(wellFormed(fileName)).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

/**
 * A file name as it is STORED: the last path segment, control characters removed, at most 200
 * characters. A browser sends a bare name; this is for the client that sends `..\..\x.docx`.
 */
export function storedFileName(raw: string, fallback: string): string {
  const last = uploadedName(raw).split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const clean = last.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (clean === '') return fallback;
  // BY CODE POINT. `slice(0, 200)` counts UTF-16 units and can cut an emoji in half, storing a
  // lone surrogate that no later encoder accepts (found by review, 24 December, before merge).
  return wellFormed([...clean].slice(0, 200).join(''));
}

/** The string with any unpaired surrogate replaced by U+FFFD. */
function wellFormed(value: string): string {
  return value.replace(
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
    '\uFFFD',
  );
}

/**
 * The name as the person typed it.
 *
 * ⚠️ MEASURED 24 December: the multipart parser hands a file name over as LATIN-1, one character
 * per byte, so «نموذج.docx» arrived as mojibake and was stored and served back that way. A
 * browser sends the name in UTF-8, so the bytes are right and only the reading is wrong: when
 * every character fits in a byte AND those bytes are valid UTF-8, they are read as UTF-8.
 * A name that really is Latin-1 («résumé.docx» sent by an old client) is not valid UTF-8 in that
 * form and is left exactly as it came.
 */
export function uploadedName(raw: string): string {
  // eslint-disable-next-line no-control-regex
  if (!/[\u0080-\u00ff]/.test(raw) || /[^\u0000-\u00ff]/.test(raw)) return raw;
  const decoded = Buffer.from(raw, 'latin1').toString('utf8');
  return decoded.includes('\uFFFD') ? raw : decoded;
}
