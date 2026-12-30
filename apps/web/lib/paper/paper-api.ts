import { apiDelete, apiGet, apiPostFormData } from '../auth/api-client';
import { shrinkImage } from '../shrink-image';

/** The api's own limit (`STORED_FILE_MAX_BYTES`); an image above it is shrunk before it is sent. */
const PAPER_MAX_BYTES = 2 * 1024 * 1024;

/** A paper that is stored and waits for the act that files it. */
export interface UploadedPaper {
  id: string;
  fileName: string;
}

/**
 * Where a paper was chosen: the form's own address inside the app and the name of its box, so that a
 * paper left behind can be offered again in the same place (owner decision 241/5).
 *
 * ⛔ The address is built by the screen from ids and fixed words. Never from the address bar: a search
 * may stand there, and what a person typed is not kept with a file.
 */
export interface PaperOrigin {
  formPath?: string;
  boxName?: string;
}

export async function uploadPaper(
  file: File,
  from: PaperOrigin = {},
): Promise<UploadedPaper> {
  const form = new FormData();
  const sent = await shrinkImage(file, PAPER_MAX_BYTES);
  if (from.formPath) form.append('formPath', from.formPath);
  if (from.boxName) form.append('boxName', from.boxName);
  form.append('file', sent, file.name);
  return apiPostFormData('/papers', form);
}

/** A paper of this person's that still waits, with the box it was chosen in. */
export interface WaitingPaper extends UploadedPaper {
  boxName: string | null;
}
export interface UnsavedPapersAnswer {
  waiting: WaitingPaper[];
  /** Saved, removed, deleted, or never this person's: the api does not say which. */
  gone: string[];
}

export function listUnsavedPapers(
  ids: readonly string[],
): Promise<UnsavedPapersAnswer> {
  const query = ids.map((id) => `ids=${encodeURIComponent(id)}`).join('&');
  return apiGet(`/papers/unsaved?${query}`);
}

/** Removes a paper this person sent and filed nowhere. A filed one is left alone by the api. */
export function discardPaper(id: string): Promise<{ removed: number }> {
  return apiDelete(`/papers/${encodeURIComponent(id)}`);
}

/** Whether a document row has a file behind it, or only a reference typed before uploading. */
export const isFileStored = (doc: { storageRef: string }): boolean =>
  doc.storageRef.startsWith('db:documentContent/');
