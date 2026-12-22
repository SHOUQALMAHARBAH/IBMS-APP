import { Injectable } from '@nestjs/common';
import type { MfaCredential, MfaCredentialType } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MfaCredentialRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<MfaCredential | null> {
    return this.prisma.client.mfaCredential.findUnique({ where: { id } });
  }

  findActiveByUserAndType(
    userId: string,
    type: MfaCredentialType,
  ): Promise<MfaCredential | null> {
    return this.prisma.client.mfaCredential.findFirst({
      where: { userId, type, isActive: true },
    });
  }

  findActiveByUser(userId: string): Promise<MfaCredential[]> {
    return this.prisma.client.mfaCredential.findMany({
      where: { userId, isActive: true },
    });
  }

  create(data: {
    userId: string;
    type: MfaCredentialType;
    secretEnc?: string;
    label?: string;
    isActive?: boolean;
  }): Promise<MfaCredential> {
    return this.prisma.client.mfaCredential.create({ data });
  }

  activate(id: string): Promise<MfaCredential> {
    return this.prisma.client.mfaCredential.update({
      where: { id },
      data: { isActive: true, lastUsedAt: new Date() },
    });
  }

  /**
   * 🔴 THE TIME-STEP THIS CREDENTIAL JUST SPENT — walk finding A0.
   *
   * ⛔ A plain assignment and not a `max(existing, step)`: `MfaService.verifyCodeOnce` has already
   * refused anything at or below the stored value, so by the time this runs `step` is strictly
   * greater. Guarding again here would be a second answer to a question one layer owns.
   */
  recordAcceptedTotpStep(id: string, step: number): Promise<MfaCredential> {
    return this.prisma.client.mfaCredential.update({
      where: { id },
      data: { lastAcceptedTotpStep: step, lastUsedAt: new Date() },
    });
  }

  touchLastUsed(id: string): Promise<MfaCredential> {
    return this.prisma.client.mfaCredential.update({
      where: { id },
      data: { lastUsedAt: new Date() },
    });
  }

  deactivate(id: string): Promise<MfaCredential> {
    return this.prisma.client.mfaCredential.update({
      where: { id },
      data: { isActive: false },
    });
  }
}
