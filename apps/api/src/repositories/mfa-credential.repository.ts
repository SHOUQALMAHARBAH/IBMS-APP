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

  /**
   * 🔴 EVERY SECOND-FACTOR CREDENTIAL THIS ACCOUNT HOLDS — WALK FINDING S7's RESET.
   *
   * ⛔ `deleteMany`, NOT `deactivate`. A reset exists because the person cannot reach their
   * authenticator at all, and the next sign-in must land on the ordinary forced-enrolment step —
   * which `findActiveByUser` decides by the ABSENCE of a credential. ⚠️ A deactivated row still
   * sits there, and the first reader who adds «or re-activate the old one» has a path back into an
   * app on a phone nobody has. It is also exactly what `operator:release` does, and one product
   * must not have two meanings for the same repair.
   *
   * ⚠️ IT RETURNS WHAT IT REMOVED, as a count and a TYPE and nothing else. The audit row needs to
   * say what was taken off the account; ⛔ a secret, a device label or an `otpauth` URI must never
   * reach a table nothing can edit or delete.
   */
  async deleteAllForUser(
    userId: string,
  ): Promise<{ count: number; types: string[] }> {
    return this.prisma.client.$transaction(async (tx) => {
      const held = await tx.mfaCredential.findMany({
        where: { userId },
        select: { type: true },
        orderBy: { createdAt: 'asc' },
      });
      const removed = await tx.mfaCredential.deleteMany({ where: { userId } });
      return { count: removed.count, types: held.map((row) => row.type) };
    });
  }
}
