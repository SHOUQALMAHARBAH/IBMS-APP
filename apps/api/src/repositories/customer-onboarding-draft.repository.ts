import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { CustomerOnboardingDraft, CustomerType } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

export interface UpsertCustomerOnboardingDraftInput {
  createdByUserId: string;
  customerType: CustomerType | null;
  payloadEnc: string;
}

/**
 * MESSAGE 74 ROW 1 — the onboarding wizard's half-filled form.
 *
 * ⚠️ EVERY METHOD HERE IS SCOPED BY `createdByUserId` AS WELL AS BY THE TENANT EXTENSION.
 * `organizationId` is supplied by `tenantScopeExtension` and enforced by the table's RLS policy, so
 * the office boundary is not this file's job. The PERSON boundary is: a half-filled customer is
 * personal work in progress, and two officers onboarding two customers must not meet each other's
 * typing.
 */
@Injectable()
export class CustomerOnboardingDraftRepository {
  constructor(private readonly prisma: PrismaService) {}

  findForUser(
    createdByUserId: string,
  ): Promise<CustomerOnboardingDraft | null> {
    return this.prisma.client.customerOnboardingDraft.findFirst({
      where: { createdByUserId },
    });
  }

  /**
   * One draft per person per office, with the DATABASE as the arbiter rather than a prior read.
   *
   * 🔴 WHY NOT `prisma.upsert`, WHICH IS THE OBVIOUS SHAPE. `upsert` needs a `WhereUniqueInput`,
   * and this table's unique index is the PAIR `(organizationId, createdByUserId)` — so addressing
   * a row through it means naming `organizationId` by hand, which is the one thing every
   * tenant-scoped model in this schema says not to do («Supplied by `tenantScopeExtension`, never
   * by hand»). A second, hand-maintained copy of the office boundary is a copy that can disagree.
   *
   * ⟶ So the write is `updateMany` first, and a `create` only when it matched nothing. ⚠️ AND THE
   *   RACE IS CLOSED BY THE CONSTRAINT, NOT BY THE ORDER: two tabs autosaving the same draft is
   *   the ordinary case here, so if the `create` loses it comes back as P2002 and the update is
   *   retried. `meta/lex/race-safe-invariants.md` asks for exactly this — a «only one of these»
   *   invariant held by a database constraint or a status-conditional write, never by a
   *   `findMany().find()` check-then-act. The prior read here decides which STATEMENT to run; it
   *   is not what makes the invariant true.
   */
  async upsertForUser(
    input: UpsertCustomerOnboardingDraftInput,
  ): Promise<CustomerOnboardingDraft> {
    const data = {
      customerType: input.customerType,
      payloadEnc: input.payloadEnc,
    };

    const updated = await this.prisma.client.customerOnboardingDraft.updateMany(
      {
        where: { createdByUserId: input.createdByUserId },
        data,
      },
    );

    if (updated.count === 0) {
      try {
        return await this.prisma.client.customerOnboardingDraft.create({
          data: { createdByUserId: input.createdByUserId, ...data },
        });
      } catch (err) {
        // P2002 = unique constraint. Another tab created the draft between the `updateMany` above
        // and this `create`. The row exists and carries the other tab's payload; this one is the
        // later write, so it wins by updating rather than by failing the save.
        if (
          !(err instanceof Prisma.PrismaClientKnownRequestError) ||
          err.code !== 'P2002'
        ) {
          throw err;
        }
        await this.prisma.client.customerOnboardingDraft.updateMany({
          where: { createdByUserId: input.createdByUserId },
          data,
        });
      }
    }

    const draft = await this.findForUser(input.createdByUserId);
    if (!draft) {
      // Only reachable if the row was deleted between the write and this read -- another tab
      // pressing «ابدأ من جديد». Saving a draft that no longer exists is not an error the person
      // filling the form can act on, so it is re-created rather than reported.
      return this.prisma.client.customerOnboardingDraft.create({
        data: { createdByUserId: input.createdByUserId, ...data },
      });
    }
    return draft;
  }

  /** Returns how many rows went, so a caller can tell «discarded» from «there was nothing». */
  async deleteForUser(createdByUserId: string): Promise<number> {
    const { count } =
      await this.prisma.client.customerOnboardingDraft.deleteMany({
        where: { createdByUserId },
      });
    return count;
  }
}
