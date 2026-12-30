import { ConflictException, Injectable } from '@nestjs/common';
import { UnprocessableEntityException } from '@nestjs/common';
import type { PolicyStatus, Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { DECLARATION_REASON_MIN_LENGTH } from '../../common/declaration-reason';
import { compareMoney } from '../../common/money.util';
import { canReadAllPolicyOwners } from '../../common/rbac-visibility.util';
import { InsuranceLineRepository } from '../../repositories/insurance-line.repository';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import { insurerIdentity } from '../../repositories/insurer-identity';
import {
  PolicyContractRepository,
  type PolicyContractInput,
  type PolicyDeclarationInput,
  type ResemblingPolicy,
} from '../../repositories/policy-contract.repository';
import type { PolicyWithContext } from '../../repositories/policy.repository';
import { UserRepository } from '../../repositories/user.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  coverageTermsForLine,
  type CoverageTermLists,
} from '../quotation/coverage-terms.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { parseCalendarDate } from './policy.config';
import type {
  PolicyContractContentDto,
  PolicyPartyDto,
} from './dto/policy-content.dto';
import {
  beneficiarySharesFault,
  inForceOn,
  isLifeLine,
  mayHaveAnInsuredLife,
  missingContractContent,
  type ContractContentInput,
  type ContractContentKey,
  type PolicyPartyInput,
} from './policy-content.config';

/** A policy that resembles the one being issued. A row the reader may not open says only that it is there. */
export interface ResemblingPolicyView {
  id: string | null;
  policyNumber: string | null;
  customerName: string | null;
  insurer: { id: string; name: string; nameAr: string | null } | null;
  insuranceLine: string;
  insuranceLineAr: string | null;
  inceptionDate: Date | null;
  expiryDate: Date | null;
  status: PolicyStatus;
}

export interface IssuanceCheckView {
  missing: ContractContentKey[];
  similar: ResemblingPolicyView[];
  exactDuplicate: ResemblingPolicyView | null;
}

export interface IssuanceListsView {
  coverageTerms: CoverageTermLists;
  /** Art. 2 — an insured life exists in insurance of persons only. */
  mayHaveAnInsuredLife: boolean;
  /** Art. 31/a/2 — a new beneficiary needs the customer's written notice. */
  beneficiaryNeedsNotice: boolean;
}

export interface PolicyPartyView {
  id: string;
  role: string;
  fullName: string;
  address: string | null;
  /** Decision 241/4 — two places, or null where none was written. */
  sharePercent: string | null;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  sourceEndorsementId: string | null;
  inForceToday: boolean;
}

export interface PolicyContractView {
  /** Null on a policy issued before the content was asked for. */
  content: {
    insurerAddress: string | null;
    subjectMatter: string | null;
    natureOfRisks: string | null;
    concludedOn: Date | null;
    inceptionTime: string | null;
    lossReportingPeriod: number | null;
    lossReportingUnit: string | null;
    insurerSignedOn: Date | null;
    insuredSignedOn: Date | null;
    otherData: string | null;
  } | null;
  parties: PolicyPartyView[];
  declarations: {
    kind: string;
    missing: string[];
    /** A policy the reader may not open says only that it is there, as in the check. */
    others: { id: string | null; policyNumber: string | null }[];
    reason: string;
    declaredByName: string | null;
    createdAt: Date;
  }[];
  coverNote: {
    id: string;
    coverNoteNumber: string | null;
    issuedAt: Date;
    expiresAt: Date;
  } | null;
}

export interface IssuanceFacts {
  policyNumber: string;
  issuedPremium: Prisma.Decimal;
  inceptionDate: Date;
  expiryDate: Date;
}

const day = (value: string | undefined, label: string): Date | null =>
  value ? parseCalendarDate(value, label) : null;

/** MODULE 7 ITEMS 9, 10, 13 AND 14 — what a contract contains, its persons, and what it resembles. */
@Injectable()
export class PolicyContractService {
  constructor(
    private readonly contracts: PolicyContractRepository,
    private readonly lines: InsuranceLineRepository,
    private readonly users: UserRepository,
  ) {}

  async lists(policy: {
    insuranceLineId: string | null;
    officeInsuranceLineId: string | null;
  }): Promise<IssuanceListsView> {
    const [code, category] = await Promise.all([
      this.lines.findStandardCode(policy.insuranceLineId),
      this.lines.findCategory(
        policy.insuranceLineId,
        policy.officeInsuranceLineId,
      ),
    ]);
    return {
      coverageTerms: coverageTermsForLine(code),
      mayHaveAnInsuredLife: mayHaveAnInsuredLife(code),
      beneficiaryNeedsNotice: isLifeLine(code, category),
    };
  }

  async beneficiaryNeedsNotice(policyId: string): Promise<boolean> {
    const line = await this.contracts.lineOf(policyId);
    return line !== null && (await this.lists(line)).beneficiaryNeedsNotice;
  }

  /** Decision 241/4 — the beneficiaries who stand together: all with a share or none, and 100 in all. */
  checkBeneficiaryShares(shares: readonly (string | null)[]): void {
    const fault = beneficiarySharesFault(shares);
    if (fault === 'SOME_WITHOUT_A_SHARE') {
      throw new UnprocessableEntityException(
        refusal(
          'BENEFICIARY_SHARE_FOR_ALL_OR_NONE',
          'Once one beneficiary has a share, every beneficiary has one.',
        ),
      );
    }
    if (fault === 'NOT_THE_WHOLE') {
      throw new UnprocessableEntityException(
        refusal(
          'BENEFICIARY_SHARES_NOT_ONE_HUNDRED',
          'The shares of the beneficiaries come to one hundred per cent.',
        ),
      );
    }
  }

  /** The content and the persons as they were typed, checked against each other and the line. */
  async read(
    policy: {
      insuranceLineId: string | null;
      officeInsuranceLineId: string | null;
    },
    content: PolicyContractContentDto | undefined,
    parties: PolicyPartyDto[] | undefined,
  ): Promise<{ content: ContractContentInput; parties: PolicyPartyInput[] }> {
    const typed = content ?? {};
    if (
      (typed.lossReportingPeriod === undefined) !==
      (typed.lossReportingUnit === undefined)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'LOSS_REPORTING_PERIOD_NEEDS_ITS_UNIT',
          'The loss-reporting period is a number and its unit, together.',
        ),
      );
    }
    const people = (parties ?? []).map((party) => ({
      role: party.role,
      fullName: party.fullName,
      address: party.address ?? null,
      sharePercent: party.sharePercent ?? null,
    }));
    if (
      people.some(
        (party) => party.role !== 'BENEFICIARY' && party.sharePercent !== null,
      )
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'SHARE_IS_FOR_A_BENEFICIARY_ONLY',
          'A share in per cent is written for a beneficiary only.',
        ),
      );
    }
    this.checkBeneficiaryShares(
      people
        .filter((party) => party.role === 'BENEFICIARY')
        .map((party) => party.sharePercent),
    );
    if (
      people.some((party) => party.role === 'LIFE_INSURED') &&
      !mayHaveAnInsuredLife(
        await this.lines.findStandardCode(policy.insuranceLineId),
      )
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'POLICY_LIFE_INSURED_ONLY_FOR_PERSONS',
          'An insured life belongs to insurance of persons only (Insurance Contracts Law, art. 2).',
        ),
      );
    }
    return {
      content: {
        insurerAddress: typed.insurerAddress ?? null,
        subjectMatter: typed.subjectMatter ?? null,
        natureOfRisks: typed.natureOfRisks ?? null,
        concludedOn: day(typed.concludedOn, 'content.concludedOn'),
        inceptionTime: typed.inceptionTime ?? null,
        lossReportingPeriod: typed.lossReportingPeriod ?? null,
        lossReportingUnit: typed.lossReportingUnit ?? null,
        insurerSignedOn: day(typed.insurerSignedOn, 'content.insurerSignedOn'),
        insuredSignedOn: day(typed.insuredSignedOn, 'content.insuredSignedOn'),
        otherData: typed.otherData ?? null,
      },
      parties: people,
    };
  }

  /** Decision 225/5 — judged on all the fields together, not on the number alone. */
  private async resembling(
    policy: PolicyWithContext,
    facts: IssuanceFacts,
  ): Promise<{ exact: ResemblingPolicy | null; similar: ResemblingPolicy[] }> {
    const rows = await this.contracts.resembling({
      exceptPolicyId: policy.id,
      customerId: policy.customerId,
      insurerId: policy.insurerId,
      insuranceLine: policy.insuranceLine,
      policyNumber: facts.policyNumber,
      inceptionDate: facts.inceptionDate,
      expiryDate: facts.expiryDate,
    });
    const isExact = (row: ResemblingPolicy): boolean =>
      row.customerId === policy.customerId &&
      row.insuranceLine === policy.insuranceLine &&
      row.policyNumber?.trim().toLowerCase() ===
        facts.policyNumber.trim().toLowerCase() &&
      row.inceptionDate?.getTime() === facts.inceptionDate.getTime() &&
      row.expiryDate?.getTime() === facts.expiryDate.getTime() &&
      row.currency === policy.currency &&
      row.issuedPremium !== null &&
      compareMoney(row.issuedPremium, facts.issuedPremium) === 0;
    return {
      exact: rows.find(isExact) ?? null,
      similar: rows.filter((row) => !isExact(row)),
    };
  }

  private resemblingView(
    row: ResemblingPolicy,
    actor: AuthenticatedUser,
  ): ResemblingPolicyView {
    const mayOpen =
      canReadAllPolicyOwners(actor) || row.customer.ownerUserId === actor.id;
    return {
      id: mayOpen ? row.id : null,
      policyNumber: mayOpen ? row.policyNumber : null,
      customerName: mayOpen ? row.customer.legalName : null,
      insurer: insurerIdentity(row.insurer),
      insuranceLine: row.insuranceLine,
      insuranceLineAr: insuranceLineNameAr(row),
      inceptionDate: row.inceptionDate,
      expiryDate: row.expiryDate,
      status: row.status,
    };
  }

  /** What the screen shows before anything is written. */
  async check(
    policy: PolicyWithContext,
    facts: IssuanceFacts,
    typed: { content: ContractContentInput; parties: PolicyPartyInput[] },
    actor: AuthenticatedUser,
  ): Promise<IssuanceCheckView> {
    const { exact, similar } = await this.resembling(policy, facts);
    return {
      missing: missingContractContent(typed.content, typed.parties),
      similar: similar.map((row) => this.resemblingView(row, actor)),
      exactDuplicate: exact ? this.resemblingView(exact, actor) : null,
    };
  }

  /**
   * The same check, on the server's own reading, when the policy is really issued. ⛔ An exact copy is
   * refused with no way round it; what is missing and what it resembles are each declared with a reason.
   */
  async prepare(
    policy: PolicyWithContext,
    facts: IssuanceFacts,
    typed: { content: ContractContentInput; parties: PolicyPartyInput[] },
    reasons: { missing?: string; similar?: string },
    actor: AuthenticatedUser,
  ): Promise<PolicyContractInput> {
    const { exact, similar } = await this.resembling(policy, facts);
    if (exact) throw this.exactDuplicate(facts.policyNumber);
    const missing = missingContractContent(typed.content, typed.parties);
    const declarations: PolicyDeclarationInput[] = [];
    if (missing.length > 0) {
      if (!reasons.missing) {
        throw new UnprocessableEntityException(
          refusal(
            'POLICY_MISSING_CONTENT_NEEDS_REASON',
            `The contract lacks ${missing.join(', ')} (Insurance Contracts Law, art. 7). Add it, or write why it is missing.`,
            { العدد: missing.length, الأدنى: DECLARATION_REASON_MIN_LENGTH },
          ),
        );
      }
      declarations.push({
        kind: 'MISSING_CONTENT',
        missing,
        otherPolicyIds: [],
        reason: reasons.missing,
      });
    }
    if (similar.length > 0) {
      if (!reasons.similar) {
        throw new UnprocessableEntityException(
          refusal(
            'POLICY_SIMILAR_NEEDS_REASON',
            `This policy resembles ${similar.length} other(s). Open them, then write why it is issued all the same.`,
            { العدد: similar.length, الأدنى: DECLARATION_REASON_MIN_LENGTH },
          ),
        );
      }
      declarations.push({
        kind: 'SIMILAR_POLICY',
        missing: [],
        otherPolicyIds: similar.map((row) => row.id),
        reason: reasons.similar,
      });
    }
    return {
      ...typed,
      partiesFrom: facts.inceptionDate,
      declarations,
      recordedByUserId: actor.id,
    };
  }

  exactDuplicate(policyNumber: string): ConflictException {
    return new ConflictException(
      refusal(
        'POLICY_EXACT_DUPLICATE',
        `Policy ${policyNumber} is already recorded with the same customer, company, line, dates and premium.`,
      ),
    );
  }

  async view(
    policyId: string,
    actor: AuthenticatedUser,
  ): Promise<PolicyContractView> {
    const { content, parties, declarations, coverNote } =
      await this.contracts.contractOf(policyId);
    const [names, numbers] = await Promise.all([
      this.users.displayNamesForUserIds([
        ...new Set(declarations.map((d) => d.declaredByUserId)),
      ]),
      this.contracts.policyNumbers([
        ...new Set(declarations.flatMap((d) => d.otherPolicyIds)),
      ]),
    ]);
    const mayOpen = new Map(
      numbers
        .filter(
          (row) =>
            canReadAllPolicyOwners(actor) ||
            row.customer.ownerUserId === actor.id,
        )
        .map((row) => [row.id, row.policyNumber]),
    );
    const today = todayInJordan();
    return {
      content: content
        ? {
            insurerAddress: content.insurerAddress,
            subjectMatter: content.subjectMatter,
            natureOfRisks: content.natureOfRisks,
            concludedOn: content.concludedOn,
            inceptionTime: content.inceptionTime,
            lossReportingPeriod: content.lossReportingPeriod,
            lossReportingUnit: content.lossReportingUnit,
            insurerSignedOn: content.insurerSignedOn,
            insuredSignedOn: content.insuredSignedOn,
            otherData: content.otherData,
          }
        : null,
      parties: parties.map((party) => ({
        id: party.id,
        role: party.role,
        fullName: party.fullName,
        address: party.address,
        sharePercent: party.sharePercent?.toFixed(2) ?? null,
        effectiveFrom: party.effectiveFrom,
        effectiveTo: party.effectiveTo,
        sourceEndorsementId: party.sourceEndorsementId,
        inForceToday: inForceOn(party, today),
      })),
      declarations: declarations.map((d) => ({
        kind: d.kind,
        missing: d.missing,
        others: d.otherPolicyIds.map((id) => ({
          id: mayOpen.has(id) ? id : null,
          policyNumber: mayOpen.get(id) ?? null,
        })),
        reason: d.reason,
        declaredByName: names.get(d.declaredByUserId) ?? null,
        createdAt: d.createdAt,
      })),
      coverNote,
    };
  }

  productReferenceOf(policy: {
    insurerId: string;
    insuranceLineId: string | null;
    officeInsuranceLineId: string | null;
    inceptionDate: Date | null;
  }): Promise<string | null> {
    return this.contracts.productReferenceOf(
      policy,
      policy.inceptionDate ?? todayInJordan(),
    );
  }
}
