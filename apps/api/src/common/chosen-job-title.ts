import { UnprocessableEntityException } from '@nestjs/common';
import { refusal } from './domain-refusal-codes';

interface JobTitleReader {
  findJobTitle(
    id: string,
  ): Promise<{ id: string; nameAr: string; retiredAt: Date | null } | null>;
}

/**
 * MODULE 16 item 1 — the title chosen from the office's list: one that is there and in use, or a
 * refusal. Shared by the two ways a person is recorded, `POST /employees` and `POST /admin/users`.
 */
export async function chosenJobTitle(
  titles: JobTitleReader,
  id: string | null | undefined,
): Promise<{ id: string; nameAr: string } | null> {
  if (id === undefined || id === null) return null;
  const title = await titles.findJobTitle(id);
  if (title === null || title.retiredAt !== null) {
    throw new UnprocessableEntityException(
      refusal(
        'JOB_TITLE_UNKNOWN',
        'This job title is not on the office’s list, or is retired.',
      ),
    );
  }
  return title;
}
