import { UnprocessableEntityException } from '@nestjs/common';
import { refusal } from './domain-refusal-codes';
import { uploadedName } from './content-disposition.util';
import { signedCopyContentType } from '../modules/insurer/insurer-agreement.config';
import { STORED_FILE_MAX_BYTES } from '../repositories/document.repository';

/**
 * MODULE 12 — the one check every paper of this module passes before it is stored: a certificate
 * of a course, the paper a complaint went up a level with, a file sent to the Central Bank, a
 * letter to or from it. The file is read by its CONTENT, never by its name, and is capped by the
 * certificate store's own 2 MiB (one store, its limit not raised).
 */
export interface RecordPaper {
  fileName: string;
  contentType: string;
  bytes: Buffer;
}

export function recordPaperFrom(
  file: Express.Multer.File | undefined,
  fallbackStem: string,
): RecordPaper | null {
  if (!file || file.buffer.byteLength === 0) return null;
  if (file.buffer.byteLength > STORED_FILE_MAX_BYTES) {
    throw new UnprocessableEntityException(
      refusal(
        'RECORD_PAPER_TOO_LARGE',
        'The file is larger than 2 MB, which is the most a stored paper may be.',
      ),
    );
  }
  const contentType = signedCopyContentType(file.buffer);
  if (contentType === null) {
    throw new UnprocessableEntityException(
      refusal(
        'RECORD_PAPER_NOT_PDF_OR_IMAGE',
        'The paper must be a PDF or an image (PNG or JPEG). The file is read by its content, not by its name.',
      ),
    );
  }
  const extension =
    contentType === 'application/pdf'
      ? 'pdf'
      : contentType === 'image/png'
        ? 'png'
        : 'jpg';
  return {
    fileName: uploadedName(file.originalname) || `${fallbackStem}.${extension}`,
    contentType,
    bytes: file.buffer,
  };
}

export interface ServedPaper {
  contentType: string;
  byteSize: number;
  sha256: string;
  fileName: string;
  bytes: Uint8Array;
}
