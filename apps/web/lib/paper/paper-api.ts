import { apiDelete, apiPostFormData } from '../auth/api-client';
import { shrinkImage } from '../shrink-image';

/** The api's own limit (`STORED_FILE_MAX_BYTES`); an image above it is shrunk before it is sent. */
const PAPER_MAX_BYTES = 2 * 1024 * 1024;

/** A paper that is stored and waits for the act that files it. */
export interface UploadedPaper {
  id: string;
  fileName: string;
}

export async function uploadPaper(file: File): Promise<UploadedPaper> {
  const form = new FormData();
  const sent = await shrinkImage(file, PAPER_MAX_BYTES);
  form.append('file', sent, file.name);
  return apiPostFormData('/papers', form);
}

/** Removes a paper this person sent and filed nowhere. A filed one is left alone by the api. */
export function discardPaper(id: string): Promise<{ removed: number }> {
  return apiDelete(`/papers/${encodeURIComponent(id)}`);
}

/** Whether a document row has a file behind it, or only a reference typed before uploading. */
export const isFileStored = (doc: { storageRef: string }): boolean =>
  doc.storageRef.startsWith('db:documentContent/');
