import { saveBlob } from './download-blob';

/** ط٢٠٢ — a locked package, as the api answers it ONCE. ⛔ Never kept beyond the window that shows it. */
export interface HandedPackage {
  fileName: string;
  contentBase64: string;
  password: string;
}

/** What the window after the download shows. */
export type PackagePassword = Pick<HandedPackage, 'fileName' | 'password'> & {
  /** It left from the office's mailbox (ط٥٩) instead of being saved here. */
  mailed?: { to: string; mayHaveArrived: boolean };
};

/** Gives the file to the browser and returns only what the employee still has to read. */
export function saveHandedPackage(handed: HandedPackage): PackagePassword {
  const bytes = Uint8Array.from(atob(handed.contentBase64), (c) =>
    c.charCodeAt(0),
  );
  saveBlob(new Blob([bytes], { type: 'application/zip' }), handed.fileName);
  return { fileName: handed.fileName, password: handed.password };
}
