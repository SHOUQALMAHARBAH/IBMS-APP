import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import type {
  ContractContentInput,
  ContractContentKey,
  PolicyPartyInput,
} from '../modules/policy/policy-content.config';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';
import { INSURANCE_LINE_NAME_INCLUDE } from './insurance-line-names';

export interface PolicyDeclarationInput {
  kind: 'MISSING_CONTENT' | 'SIMILAR_POLICY';
  missing: ContractContentKey[];
  otherPolicyIds: string[];
  reason: string;
}

export interface PolicyContractInput {
  content: ContractContentInput;
  parties: PolicyPartyInput[];
  partiesFrom: Date;
  declarations: PolicyDeclarationInput[];
  recordedByUserId: string;
}

const RESEMBLING_SELECT = {
  id: true,
  policyNumber: true,
  customerId: true,
  insurerId: true,
  insuranceLine: true,
  inceptionDate: true,
  expiryDate: true,
  issuedPremium: true,
  currency: true,
  status: true,
  customer: { select: { id: true, legalName: true, ownerUserId: true } },
  insurer: { select: INSURER_IDENTITY_SELECT },
  ...INSURANCE_LINE_NAME_INCLUDE,
} as const satisfies Prisma.PolicySelect;

export type ResemblingPolicy = Prisma.PolicyGetPayload<{
  select: typeof RESEMBLING_SELECT;
}>;

/** Written in the transaction that writes the schedule and the papers: all of an issuance, or none. */
export async function writePolicyContract(
  tx: TenantTransactionClient,
  policyId: string,
  input: PolicyContractInput,
): Promise<void> {
  await tx.policyContractContent.create({
    data: {
      ...input.content,
      policyId,
      recordedByUserId: input.recordedByUserId,
    },
  });
  if (input.parties.length > 0) {
    await tx.policyParty.createMany({
      data: input.parties.map((party) => ({
        ...party,
        policyId,
        effectiveFrom: input.partiesFrom,
      })),
    });
  }
  if (input.declarations.length > 0) {
    await tx.policyIssuanceDeclaration.createMany({
      data: input.declarations.map((declaration) => ({
        ...declaration,
        policyId,
        declaredByUserId: input.recordedByUserId,
      })),
    });
  }
  // Item 14 — the cover note was recorded against the accepted quotation, before there was a policy.
  // One policy has one note; where several were recorded, the last one is the one that carried it.
  const note = await tx.coverNote.findFirst({
    where: {
      policyId: null,
      quotation: {
        recommendations: {
          some: {
            discardedAt: null,
            opportunity: { policy: { id: policyId } },
          },
        },
      },
    },
    orderBy: [{ expiresAt: 'desc' }, { createdAt: 'desc' }],
    select: { id: true },
  });
  if (note) {
    await tx.coverNote.updateMany({
      where: { id: note.id, policyId: null },
      data: { policyId },
    });
  }
}

/**
 * MODULE 7 ITEMS 9 TO 15 — the content of the contract, its persons, what was declared at issue, and the
 * policies one resembles.
 */
@Injectable()
export class PolicyContractRepository {
  constructor(private readonly prisma: PrismaService) {}

  async contractOf(policyId: string) {
    const [content, parties, declarations, coverNote] = await Promise.all([
      this.prisma.client.policyContractContent.findUnique({
        where: { policyId },
      }),
      this.prisma.client.policyParty.findMany({
        where: { policyId },
        orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'asc' }],
      }),
      this.prisma.client.policyIssuanceDeclaration.findMany({
        where: { policyId },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.client.coverNote.findUnique({
        where: { policyId },
        select: {
          id: true,
          coverNoteNumber: true,
          issuedAt: true,
          expiresAt: true,
        },
      }),
    ]);
    return { content, parties, declarations, coverNote };
  }

  lineOf(policyId: string) {
    return this.prisma.client.policy.findUnique({
      where: { id: policyId },
      select: { insuranceLineId: true, officeInsuranceLineId: true },
    });
  }

  policyNumbers(ids: string[]) {
    return this.prisma.client.policy.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        policyNumber: true,
        customer: { select: { id: true, ownerUserId: true } },
      },
    });
  }

  /**
   * Issued policies whose period meets this one and that are either the same customer, company and line,
   * or the same number at the same company. ⚠️ A renewal starts the day the last one ends, so it meets
   * nothing; a policy with no last day is taken to be still running.
   */
  resembling(input: {
    exceptPolicyId: string;
    customerId: string;
    insurerId: string;
    insuranceLine: string;
    policyNumber: string;
    inceptionDate: Date;
    expiryDate: Date;
  }): Promise<ResemblingPolicy[]> {
    return this.prisma.client.policy.findMany({
      where: {
        id: { not: input.exceptPolicyId },
        discardedAt: null,
        policyNumber: { not: null },
        status: { not: 'CANCELLED' },
        insurerId: input.insurerId,
        inceptionDate: { lt: input.expiryDate },
        AND: [
          {
            OR: [
              { expiryDate: null },
              { expiryDate: { gt: input.inceptionDate } },
            ],
          },
          {
            OR: [
              {
                customerId: input.customerId,
                insuranceLine: input.insuranceLine,
              },
              {
                policyNumber: {
                  equals: input.policyNumber,
                  mode: 'insensitive',
                },
              },
            ],
          },
        ],
      },
      select: RESEMBLING_SELECT,
      orderBy: [{ inceptionDate: 'desc' }, { id: 'asc' }],
      take: 20,
    });
  }

  /** What `InsurerProductReference` holds for this company and line on `day` — decision 219. */
  async productReferenceOf(
    policy: {
      insurerId: string;
      insuranceLineId: string | null;
      officeInsuranceLineId: string | null;
    },
    day: Date,
  ): Promise<string | null> {
    if (!policy.insuranceLineId && !policy.officeInsuranceLineId) return null;
    const row = await this.prisma.client.insurerProductReference.findFirst({
      where: {
        insurerId: policy.insurerId,
        insurerOfferedLine: policy.insuranceLineId
          ? { insuranceLineId: policy.insuranceLineId }
          : { officeInsuranceLineId: policy.officeInsuranceLineId },
        effectiveFrom: { lte: day },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: day } }],
      },
      orderBy: { effectiveFrom: 'desc' },
      select: { referenceNumber: true },
    });
    return row?.referenceNumber ?? null;
  }
}
