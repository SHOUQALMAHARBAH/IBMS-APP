import { Injectable } from '@nestjs/common';
import type { CentralBankComplaintsContact } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

/** OWNER DECISION 236 (M12/4) — rows are only added; the newest is the one in force. */
@Injectable()
export class CentralBankComplaintsContactRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Newest first. */
  history(): Promise<CentralBankComplaintsContact[]> {
    return this.prisma.client.centralBankComplaintsContact.findMany({
      orderBy: [{ recordedAt: 'desc' }, { id: 'desc' }],
    });
  }

  /** What is printed today, or null when nothing is. */
  async currentText(): Promise<string | null> {
    const row = await this.prisma.client.centralBankComplaintsContact.findFirst(
      {
        orderBy: [{ recordedAt: 'desc' }, { id: 'desc' }],
        select: { text: true },
      },
    );
    return row?.text ?? null;
  }

  add(data: {
    text: string | null;
    source: string;
    sourceDate: Date;
    recordedByUserId: string;
    recordedByNameShown: string;
  }): Promise<CentralBankComplaintsContact> {
    return this.prisma.client.centralBankComplaintsContact.create({ data });
  }
}
