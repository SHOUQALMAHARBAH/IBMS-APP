import { StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { attachmentDisposition } from '../../common/content-disposition.util';
import type { OpenedPaper } from '../paper/paper.service';

/** A paper on its way out: saved, never opened in the page, and with its own fingerprint. */
export function fileAnswer(
  paper: OpenedPaper & { fileName: string },
  response: Response,
): StreamableFile {
  response.set({
    'Content-Type': paper.contentType,
    'Content-Length': String(paper.byteSize),
    'Content-Disposition': attachmentDisposition(paper.fileName),
    'X-Content-Sha256': paper.sha256,
    'X-Content-Type-Options': 'nosniff',
  });
  return new StreamableFile(paper.bytes);
}
