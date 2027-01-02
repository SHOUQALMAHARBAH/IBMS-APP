import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ensureDefaultOrgUnits } from '@ibms/db';
import { PrismaService } from '../../prisma/prisma.service';
import type { TenantTransactionClient } from '../../prisma/tenant-scope.extension';
import { SYSTEM_ACCOUNT } from '../../common/org-context/system-account';
import { OrgContextService } from '../../common/org-context/org-context.service';
import { PaperService } from '../paper/paper.service';
import { storeUploadedFile } from '../../repositories/document.repository';
import { AuditService } from '../audit/audit.service';
import { bestDirectoryMatch } from './insurance-company-directory-match.config';
import { EncryptionService } from '../security/encryption.service';
import type { RegisterInsuranceCompanyDto } from './dto/register-insurance-company.dto';
import { refusal } from '../../common/domain-refusal-codes';
import {
  INSURANCE_COMPANY_ADMINISTRATOR_GRANTS,
  INSURANCE_COMPANY_ADMINISTRATOR_ROLE_NAME,
} from './insurance-company-administrator-grants';
import { refuseStopped } from '../../common/stopped-reference';
import {
  stoppedForRegistration,
  stoppedLines,
} from '../../repositories/reference-row.repository';

/**
 * 🔴 OWNER DECISION 167/3 — THE CODE THE SCREEN DISCRIMINATES ON.
 *
 * A STABLE CODE rather than prose, because `/provider-register-insurer` renders the owner's
 * decision 179 row 2 sentence for this case and must not match on the English below. Declared
 * as a named constant so `apps/web/test/insurance-company-directory-code.test.ts` can read both
 * spellings at test time — `apps/web` does not depend on `apps/api`, so a copied literal is the
 * most the two workspaces can share.
 */
export const INSURANCE_COMPANY_ALREADY_IN_DIRECTORY =
  'INSURANCE_COMPANY_ALREADY_IN_DIRECTORY';

/**
 * MODULE 0-ب ITEM (e) — REGISTERING AN INSURANCE COMPANY.
 *
 * ## IT IS THE SAME SHAPE AS THE BROKERAGE OFFICE AND A DIFFERENT ENTITY
 *
 * One transaction, every validation inside it, and the organization written before anything that
 * references it. What differs is what an insurance company IS: it holds no broker licence, no licence
 * TERM series, no `brokerKind`, and no office administrator — item (f) invites its first
 * administrator, and `INSURANCE_COMPANY_ADMINISTRATOR` is built there by SELECTING from the
 * catalogue rather than by copying the office role.
 *
 * ## DECISION 90 — NO DATABASE CONSTRAINT IS EVER THE ERROR MESSAGE
 *
 * Every constraint reachable from this screen has a form-level equivalent here, and the ones that are
 * satisfied BY CONSTRUCTION are named rather than left for a reader to wonder about:
 *
 *   * `Organization_nationalEstablishmentNo_key`, `_code_key`, `_subdomain_key` — read first, each
 *     turned into a sentence naming the field and what to do. The unique index stays the backstop for
 *     the race a read cannot close.
 *   * `Organization_insurer_certificate_only_on_a_company` — satisfied by construction: this route
 *     writes `type: 'INSURANCE_COMPANY'` and nothing else can reach it.
 *   * `Organization_broker_kind_matches_type` — likewise. `brokerKind` is never set here, which is
 *     exactly what that CHECK requires of an insurance company.
 *   * `InsurerLicensedLine_one_line_per_company` — the DTO's `@ArrayUnique()` refuses the duplicate
 *     before it reaches the index.
 *
 * ## WHAT THIS ROUTE DOES NOT TOUCH — the resolver's delivery evidence
 *
 * No existing row. Decision 63 is a RESOLVER and not a move: registering a company does not reach any
 * office's `Insurer` record, does not link anything, and does not rewrite a single company fact an
 * office has typed. An office links its own record when it chooses to, through its own permission,
 * and that act is logged.
 */
@Injectable()
export class InsuranceCompanyRegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orgContext: OrgContextService,
    private readonly audit: AuditService,
    private readonly encryption: EncryptionService,
    private readonly papers: PaperService,
  ) {}

  async registerInsuranceCompany(
    actor: { id: string; organizationId: string },
    dto: RegisterInsuranceCompanyDto,
  ) {
    await this.assertCallerIsTheProvider(actor.organizationId);

    /*
     * DECISION 90 — THE CONDITIONAL FIELD, DECIDED WHERE IT ALWAYS RUNS.
     *
     * The sheet marks `api_endpoint` «إلزامي شرطي», conditional on the integration method. A DTO
     * cannot express it: `@IsOptional()` skips every validator on a property when the value is
     * ABSENT, which is precisely the case the rule exists for — item (e)'s own lesson, paid for once
     * already.
     *
     * Both directions, because an endpoint recorded against a PORTAL or EMAIL integration is a value
     * nothing reads, and a value nothing reads is a value somebody eventually reads.
     */
    if (dto.integrationMethod === 'API' && dto.apiEndpoint === undefined) {
      throw new UnprocessableEntityException(
        refusal(
          'API_INTEGRATION_NEEDS_AN_ENDPOINT',
          'An API integration needs its endpoint. Enter the endpoint, or choose a different integration method.',
        ),
      );
    }
    if (dto.integrationMethod !== 'API' && dto.apiEndpoint !== undefined) {
      throw new UnprocessableEntityException(
        refusal(
          'ENDPOINT_GIVEN_WITH_NO_API',
          `An API endpoint was given with a ${dto.integrationMethod} integration, which does not use one. Clear the endpoint, or choose API.`,
        ),
      );
    }

    const organizationId = randomUUID();

    // Outside the transaction, for the reason the brokerage registration records: `encrypt` writes a
    // key-use audit row of its own, and a refused registration must not roll back the record of a key
    // use that happened.
    const ibanEnc = await this.encryption.encrypt('pii', dto.iban, {
      userId: actor.id,
      entityType: 'Organization',
      entityId: organizationId,
      field: 'ibanEnc',
    });

    // Read as the provider, where it was uploaded; written below into the new organization.
    const certificatePaper = await this.papers.sealed(
      dto.certificatePaperId,
      actor.id,
    );

    const result = await this.orgContext.runAs(organizationId, () =>
      this.prisma.client.$transaction(async (tx) => {
        /*
         * 🔴 ORDER REVERSED AFTER CI STEP 27, AND THE OLD ORDER WAS MY MISTAKE.
         *
         * The directory check ran FIRST, on the reasoning that «this company is already
         * registered» is more useful than «that number is taken». It is not: decision 90's
         * sentence for a duplicate establishment number already NAMES the number AND the existing
         * company AND what to do, and `insurance-company-registration.e2e-spec.ts` asserts the
         * message CONTAINS the number. Running mine first replaced a better, ratified sentence
         * with a worse one and broke that assertion.
         *
         * ⟶ The three platform uniques speak for the cases they own; the directory check fills
         * the gap they leave — the commercial register, the licence number, the name and the
         * contact details, none of which is a unique index.
         */
        await this.assertIdentifiersAreFree(tx, dto);
        await this.assertNotAlreadyInTheDirectory(tx, dto);

        refuseStopped([
          ...(await stoppedLines(tx, dto.licensedLineIds)),
          ...(await stoppedForRegistration(tx, {
            countryId: dto.countryId,
            cityId: dto.cityId,
            bankIds: [dto.bankId],
            legalFormId: dto.legalFormId,
            licensingAuthorityId: dto.licensingAuthorityId,
            businessModelId: dto.businessModelId,
          })),
        ]);
        const lines = await tx.insuranceLine.findMany({
          where: { id: { in: dto.licensedLineIds } },
          select: { id: true, category: true },
        });
        if (lines.length !== dto.licensedLineIds.length) {
          const found = new Set(lines.map((l) => l.id));
          const missing = dto.licensedLineIds.filter((id) => !found.has(id));
          throw new UnprocessableEntityException(
            refusal(
              'COMPANY_LINES_NOT_IN_CATALOGUE',
              `${missing.length} of the licensed lines do not exist in the standard catalogue: ${missing.join(', ')}. A company's licensed lines are chosen from the 32 standard lines.`,
            ),
          );
        }

        /*
         * THE ORGANIZATION FIRST, THEN THE CERTIFICATE, THEN THE POINTER — and the order is forced by
         * a CIRCLE the first version walked straight into.
         *
         * `Organization.insurerLicenseCertificateDocumentId` references `Document`, so the document
         * must exist first. But `Document.organizationId` references `Organization`, and `Document` is
         * tenant-scoped — so writing it under `runAs(organizationId)` before the organization exists
         * fails the foreign key. That was a 500 on every registration, caught by the e2e rather than
         * by reading.
         *
         * The brokerage registration does not meet this, because its certificate hangs off
         * `BrokerLicense` — a CHILD of the organization — so the natural order already works there.
         * Here the pointer is on the organization itself, and three statements inside one transaction
         * is the honest resolution. The intermediate state is valid:
         * `Organization_insurer_certificate_only_on_a_company` permits NULL, because a company may
         * genuinely have no certificate on record.
         */
        const organization = await tx.organization.create({
          data: {
            id: organizationId,
            type: 'INSURANCE_COMPANY',
            // `brokerKind` is DELIBERATELY ABSENT. `Organization_broker_kind_matches_type` requires it
            // to be NULL for an insurance company, and a broker kind on an insurer is a value nothing
            // reads — which item (b) established is a value somebody eventually reads.
            legalName: dto.legalName,
            legalNameAr: dto.legalNameAr,
            shortName: dto.shortName,
            code: dto.code,
            subdomain: dto.subdomain,
            nationalEstablishmentNo: dto.nationalEstablishmentNo,
            commercialRegistrationNo: dto.commercialRegistrationNo,
            taxNumber: dto.taxNumber,
            legalFormId: dto.legalFormId,
            insurerLicenseNumber: dto.insurerLicenseNumber,
            licensingAuthorityId: dto.licensingAuthorityId,
            businessModelId: dto.businessModelId,
            countryId: dto.countryId,
            cityId: dto.cityId,
            address: dto.address,
            phone: dto.phone,
            email: dto.email,
            website: dto.website ?? null,
            quotationEmail: dto.quotationEmail,
            claimsEmail: dto.claimsEmail,
            integrationMethod: dto.integrationMethod,
            apiEndpoint: dto.apiEndpoint ?? null,
            bankId: dto.bankId,
            ibanEnc,
            createdByUserId: actor.id,
            updatedByUserId: actor.id,
          },
          select: {
            id: true,
            legalName: true,
            legalNameAr: true,
            shortName: true,
            code: true,
          },
        });

        /*
         * ITEM 1 HALF B — the new organization gets a default Branch and Department.
         *
         * `provision-user.dto.ts` makes `departmentId` and `branchId` flatly required, so without
         * these two rows this organization's own administrator meets two empty mandatory dropdowns
         * on day one and cannot create a single user. MEASURED, not predicted: the 2026-10-17
         * `seed:demo` run created 1298 rows with ZERO branches and ZERO departments.
         *
         * INSIDE THE TRANSACTION, deliberately — created outside it the defaults would survive a
         * registration that rolled back, leaving two rows pointing at an organization that does not
         * exist.
         */
        await ensureDefaultOrgUnits(tx, organization.id);

        // Without it no nightly work reaches this company: its unsaved papers would stay for good.
        await tx.user.create({
          data: { organizationId: organization.id, ...SYSTEM_ACCOUNT },
        });

        const certificate = await storeUploadedFile(tx, {
          ...certificatePaper,
          category: 'INSURER_LICENSE_CERTIFICATE',
          uploadedByUserId: actor.id,
        });

        await tx.organization.update({
          where: { id: organizationId },
          data: { insurerLicenseCertificateDocumentId: certificate.id },
        });

        /*
         * THE LICENSED LINES ARE WRITTEN WITH AN EXPLICIT `insuranceCompanyId`, because that table is
         * NOT tenant-scoped: it carries no `organizationId`, so `tenantScopeExtension` stamps nothing
         * and the value has to be supplied. That is the whole point of the earlier correction — a
         * regulatory fact about a company is readable by every office, not filtered to the company
         * itself.
         */
        await tx.insurerLicensedLine.createMany({
          data: dto.licensedLineIds.map((insuranceLineId) => ({
            insuranceCompanyId: organizationId,
            insuranceLineId,
          })),
        });

        /*
         * BATCH 5 GROUP 7d — THE FIRST LICENCE TERM, which opens the series.
         *
         * In the SAME transaction as the organization, deliberately: a company registered with a
         * licence number and no term would read as "no term on record" on its own screen — true,
         * and useless, because the provider typing the number was reading the certificate the
         * expiry is printed on. The two cannot be allowed to come apart.
         *
         * The STANDING is not written. It is derived from these dates by
         * `deriveCompanyLicenseStanding`, and there is no status column — the DTO's #12 records that
         * decision and the migration asserts it by name shape.
         */
        await tx.insuranceCompanyLicenseTerm.create({
          data: {
            insuranceCompanyId: organizationId,
            licenseNumber: dto.insurerLicenseNumber,
            expiresAt: new Date(`${dto.insurerLicenseExpiresAt}T00:00:00.000Z`),
            issuedAt:
              dto.insurerLicenseIssuedAt === undefined
                ? null
                : new Date(`${dto.insurerLicenseIssuedAt}T00:00:00.000Z`),
          },
        });

        /*
         * ITEM (f), THE COMPANY HALF — the role is created WITH the company, exactly as the office's
         * is, so the invite has something to grant and never has to create a role itself.
         *
         * Safe to add to a shipped route because ZERO companies exist on either database (measured
         * 2026-10-15). Had one existed it would have had no role, the invite would have refused it by
         * name, and that is register entry 33's asymmetry — a thing created by one path and absent
         * from rows the path predates.
         */
        const administratorRole = await this.createAdministratorRole(tx);

        return {
          organization,
          certificateDocumentId: certificate.id,
          administratorRoleId: administratorRole.id,
          administratorGrantCount: administratorRole.grantCount,
          licensedLineCount: lines.length,
          /** DERIVED from the branch categories, never stored — decision 67, the same rule that
           *  governs a broker's licence types. */
          licensedCategories: [...new Set(lines.map((l) => l.category))].sort(),
        };
      }),
    );

    await this.papers.keepCopy(
      certificatePaper.id,
      'INSURER_LICENSE_CERTIFICATE',
      actor.id,
    );

    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Organization',
      entityId: organizationId,
      afterValue: {
        organizationType: 'INSURANCE_COMPANY',
        code: dto.code,
        legalName: dto.legalName,
        businessModelId: dto.businessModelId,
        integrationMethod: dto.integrationMethod,
        licensedLineCount: result.licensedLineCount,
        licensedCategories: result.licensedCategories,
        // The role is part of what this act created, so it belongs in the row that records the act.
        // The COUNT and not the codes: the grant set is a catalogue selection, and copying the code NAMES into an
        // append-only audit row would be a second home for a list one file owns. (It said "six" until
        // 2026-10-19; decision 11 made it EIGHT, which is exactly why the sentence names no number.)
        administratorRoleId: result.administratorRoleId,
        administratorGrantCount: result.administratorGrantCount,
      },
    });

    return {
      id: result.organization.id,
      code: result.organization.code,
      legalName: result.organization.legalName,
      legalNameAr: result.organization.legalNameAr,
      shortName: result.organization.shortName,
      certificateDocumentId: result.certificateDocumentId,
      // Surfaced for the same reason the office's is: the provider's screen confirms the company can
      // actually be handed over, and a role id is the only proof of that which is not a count.
      administratorRoleId: result.administratorRoleId,
      licensedLineCount: result.licensedLineCount,
      licensedCategories: result.licensedCategories,
    };
  }

  /**
   * 🔴 OWNER DECISION 167/3 — MATCH THE DIRECTORY ON EVERY IDENTIFIER BEFORE REGISTERING, AND
   * THE NAME ALONE IS NOT ENOUGH. The sentence a reader sees is owner decision 179 row 2.
   *
   * ## WHY THIS IS NOT THE THREE UNIQUE CHECKS BELOW
   *
   * `assertIdentifiersAreFree` reads three UNIQUE indexes — establishment number, code,
   * subdomain — and each answers one exact-equality question. Measured, that leaves the
   * commercial register, the licence number, the phone, the email and the NAME with no check
   * at all: a company already on the platform, re-registered with one digit different in its
   * establishment number, passed every one of them and became a second copy of a real
   * insurance company. That is the divergent-duplicate failure `InsurerMaster.legalName`'s own
   * schema comment calls «the exact failure §5 exists to prevent», one table over.
   *
   * ## ⚠️ WHY IT READS THE COMPANIES RATHER THAN QUERYING FOR THEM
   *
   * The obvious shape is a targeted `OR` over the six columns. It cannot work HERE, and the
   * reason is the ruling itself: the comparison is made on CANONICAL forms — «الأهلية» folded
   * against «الاهليه», `12345/2019` against `12345-2019` — and a SQL equality on the raw column
   * misses precisely the variants she is ruling about. A canonical column per identifier would
   * fix that and is a migration; until there is one, the honest implementation reads the
   * candidates and decides in TypeScript, where the folding lives.
   *
   * It is bounded rather than cheap-by-accident: one row per real insurance company, and
   * Jordan's licensed market is a two-digit number. Six columns are selected, not a row.
   * Revisit with a canonical index if that population ever stops being small — the same note
   * `findOpenSubmissionsForFollowUp` carries for the same reason.
   *
   * ⛔ NOT A WIDENING OF ANY GATE. This runs inside the route the provider already holds; it
   * reads companies the provider operator may already list, and it grants nobody anything.
   */
  private async assertNotAlreadyInTheDirectory(
    tx: TenantTransactionClient,
    dto: RegisterInsuranceCompanyDto,
  ): Promise<void> {
    const candidates = await tx.organization.findMany({
      where: { type: 'INSURANCE_COMPANY' },
      select: {
        id: true,
        legalName: true,
        legalNameAr: true,
        nationalEstablishmentNo: true,
        commercialRegistrationNo: true,
        insurerLicenseNumber: true,
        phone: true,
        email: true,
      },
    });

    const match = bestDirectoryMatch(
      {
        name: dto.legalName,
        nameAr: dto.legalNameAr,
        nationalEstablishmentNo: dto.nationalEstablishmentNo,
        commercialRegistrationNo: dto.commercialRegistrationNo,
        licenseNumbers: [dto.insurerLicenseNumber],
        phone: dto.phone,
        email: dto.email,
      },
      candidates.map((c) => ({
        ...c,
        name: c.legalName,
        licenseNumbers: c.insurerLicenseNumber ? [c.insurerLicenseNumber] : [],
      })),
    );
    if (!match) return;

    /*
     * A STABLE CODE, because the screen says this in Arabic.
     *
     * `INSURANCE_COMPANY_ALREADY_IN_DIRECTORY` is what the web discriminates on —
     * `/settings/email`'s lesson from message 62, where a screen matched on the api's PROSE and
     * a reword would have silently stopped it recognising its own case. The English below is
     * the operator's detail, not the reader's sentence.
     *
     * The agreeing identifiers are named because the next step depends on them: an operator
     * told «the licence number and the email agree» can check one record, where «this is a
     * duplicate» leaves them guessing which of six values to look at.
     */
    throw new ConflictException({
      code: INSURANCE_COMPANY_ALREADY_IN_DIRECTORY,
      existingOrganizationId: match.candidate.id,
      existingLegalName: match.candidate.legalName,
      agreeingIdentifiers: match.verdict.agreeing,
      message: `"${match.candidate.legalName}" is already registered on this platform; it agrees with this registration on ${match.verdict.agreeing.join(', ')}. One real company is one organization here — link this office's record to the existing company rather than registering a second copy of it.`,
    });
  }

  /**
   * DECISION 90 — the three platform-wide uniques, turned into sentences BEFORE the write.
   *
   * The indexes stay the backstop for the race a read cannot close; these exist so a person meets a
   * sentence naming the field rather than a 500 carrying a constraint name.
   *
   * ⚠️ RUNS BEFORE `assertNotAlreadyInTheDirectory`, and the order matters: the establishment
   * number is BOTH a unique index here and one of decision 167/3's six identifiers, so whichever
   * runs first owns the sentence for that case. THIS one owns it — its sentence names the number,
   * the existing company and the remedy, where the directory refusal names only which identifiers
   * agreed. The first version had this backwards and CI step 27 caught it.
   */
  private async assertIdentifiersAreFree(
    tx: TenantTransactionClient,
    dto: RegisterInsuranceCompanyDto,
  ): Promise<void> {
    const establishment = await tx.organization.findUnique({
      where: { nationalEstablishmentNo: dto.nationalEstablishmentNo },
      select: { legalName: true },
    });
    if (establishment) {
      throw new ConflictException(
        `national establishment number ${dto.nationalEstablishmentNo} is already registered to "${establishment.legalName}". One establishment is one organization on this platform, whether it is a brokerage office or an insurance company — if this is the same business, correct that record rather than registering it again.`,
      );
    }

    const code = await tx.organization.findUnique({
      where: { code: dto.code },
      select: { id: true },
    });
    if (code) {
      throw new ConflictException(
        `code ${dto.code} is already in use. Office and insurer codes share one namespace on this platform, so a code is unique across both.`,
      );
    }

    const subdomain = await tx.organization.findUnique({
      where: { subdomain: dto.subdomain },
      select: { id: true },
    });
    if (subdomain) {
      throw new ConflictException(
        `subdomain ${dto.subdomain} is already in use.`,
      );
    }
  }

  /** Item (j)'s third layer, on the route that creates the other kind of tenant. */
  /**
   * The company's own administrator role, SELECTED FROM THE CATALOGUE.
   *
   * Deliberately not a copy of `OFFICE_ADMINISTRATOR_GRANTS`: an office administrator's set covers
   * branches, departments, employees, insurers and vendors, and a company has none of those here.
   * `INSURANCE_COMPANY_ADMINISTRATOR_GRANTS` is the honest six — self-administration only — and the
   * shortness is the finding rather than something to pad.
   *
   * It refuses rather than under-granting if the catalogue is short a code, the same way the office's
   * does: an administrator missing a capability is a defect nobody finds until somebody needs it, and
   * the registration is rolled back with the company uncreated rather than left half-right.
   */
  private async createAdministratorRole(tx: TenantTransactionClient) {
    const permissions = await tx.permission.findMany({
      where: { code: { in: [...INSURANCE_COMPANY_ADMINISTRATOR_GRANTS] } },
      select: { id: true, code: true },
    });

    if (permissions.length !== INSURANCE_COMPANY_ADMINISTRATOR_GRANTS.length) {
      const found = new Set(permissions.map((p) => p.code));
      const missing = INSURANCE_COMPANY_ADMINISTRATOR_GRANTS.filter(
        (c) => !found.has(c),
      );
      throw new UnprocessableEntityException(
        refusal(
          'COMPANY_ADMIN_GRANTS_UNKNOWN',
          `the insurance company administrator's grant set names ${missing.length} permission(s) the catalogue does not contain: ${missing.join(', ')}. The company is NOT registered.`,
        ),
      );
    }

    const role = await tx.role.create({
      data: {
        name: INSURANCE_COMPANY_ADMINISTRATOR_ROLE_NAME,
        nameEn: 'Insurance company administrator',
        nameAr: 'مدير شركة التأمين',
        description:
          "Administers this insurance company: its users and its roles. Holds no capability beyond that, because an insurance company has nothing else to do in this product yet — it reads its own registry record and nothing more. Created with the company; its grants come from the permission catalogue, not from a brokerage office's copy.",
        isSystem: true,
        // Stated rather than inherited, for the same reason the office role states them: this is the
        // one role every company starts with, and a later change to a column default must not
        // silently relax the first administrator of every company registered afterwards.
        requiresMfaAlways: true,
        requiresHardwareToken: true,
      },
      select: { id: true },
    });

    await tx.rolePermission.createMany({
      data: permissions.map((p) => ({ roleId: role.id, permissionId: p.id })),
    });

    return { id: role.id, grantCount: permissions.length };
  }

  private async assertCallerIsTheProvider(organizationId: string) {
    const org = await this.prisma.client.organization.findUnique({
      where: { id: organizationId },
      select: { type: true },
    });
    if (org?.type !== 'PROVIDER') {
      throw new ForbiddenException(
        refusal(
          'REGISTERING_AN_ORGANIZATION_IS_THE_OPERATORS',
          'registering an organization on this platform is reserved to the platform operator. This capability is not something an office can be granted: it creates a separate tenant, which is an effect no brokerage office may have on another.',
        ),
      );
    }
  }
}
