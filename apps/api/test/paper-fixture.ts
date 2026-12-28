import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { prisma as rawPrisma } from '@ibms/db';

/** Small, and a PDF by its bytes — which is what the store reads. */
export const PAPER_PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
);

/** Uploads one paper as this person and answers its id, for the act that files it. */
export async function uploadPaper(
  app: INestApplication<App>,
  accessToken: string,
  fileName = 'paper.pdf',
  bytes: Buffer = PAPER_PDF,
): Promise<string> {
  const response = await request(app.getHttpServer())
    .post('/papers')
    .set('Authorization', `Bearer ${accessToken}`)
    .attach('file', bytes, fileName);
  if (response.status !== 201) {
    throw new Error(
      `the paper was not stored (${response.status}): ${JSON.stringify(response.body)}`,
    );
  }
  return (response.body as { id: string }).id;
}

/**
 * Every document of an organization this run registered, with its bytes.
 *
 * The database refuses to delete a stored file, which is the product's rule and not one a teardown
 * may have changed: the triggers are set aside for this one transaction, the way the other sweeps
 * in this folder do it. The organization's own pointers must be cleared first.
 */
export async function deleteDocumentsOf(organizationId: string): Promise<void> {
  await rawPrisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = replica`);
    await tx.documentContent.deleteMany({ where: { organizationId } });
    await tx.document.deleteMany({ where: { organizationId } });
  });
}
