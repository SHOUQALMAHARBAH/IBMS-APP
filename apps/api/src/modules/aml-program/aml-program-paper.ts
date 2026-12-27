import { UnprocessableEntityException } from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { uploadedName } from '../../common/content-disposition.util';
import { signedCopyContentType } from '../insurer/insurer-agreement.config';
import { STORED_FILE_MAX_BYTES } from '../../repositories/document.repository';
import type { StoredPaperInput } from '../../repositories/aml-program.repository';

/**
 * An uploaded paper of the anti-money-laundering programme, checked BY ITS CONTENT: a PDF or an
 * image, no larger than the store's own limit. `null` when no file (or an empty one) was sent —
 * whether that is acceptable is the caller's question.
 *
 * One function for the three kinds of paper (the non-objection, the risk assessment, the filled
 * copy of the Unit's form), so each refusal has ONE throw site.
 */
export function storedPaperFrom(
  file: Express.Multer.File | undefined,
  fallbackStem: string,
): StoredPaperInput | null {
  if (!file || file.buffer.byteLength === 0) return null;
  if (file.buffer.byteLength > STORED_FILE_MAX_BYTES) {
    throw new UnprocessableEntityException(
      refusal(
        'AML_PROGRAM_FILE_TOO_LARGE',
        'The file is larger than 2 MB, which is the most a stored paper may be.',
      ),
    );
  }
  const contentType = signedCopyContentType(file.buffer);
  if (contentType === null) {
    throw new UnprocessableEntityException(
      refusal(
        'AML_PROGRAM_FILE_NOT_PDF_OR_IMAGE',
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
