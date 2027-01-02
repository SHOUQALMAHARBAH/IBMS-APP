import type { PrismaService } from '../../prisma/prisma.service';
import { DeadlineExtensionService } from './deadline-extension.service';

/** For a unit test that is about something else: the office declared no holiday of its own. */
export function noOfficeHolidayMovedAnything(): DeadlineExtensionService {
  return new DeadlineExtensionService({
    client: { slaTimer: { findMany: () => Promise.resolve([]) } },
  } as unknown as PrismaService);
}
