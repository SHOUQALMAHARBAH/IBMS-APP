import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import {
  OfficeStandardRepository,
  type IssuedRow,
} from '../../repositories/office-standard.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { SlaPolicyRepository } from '../../repositories/sla-policy.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { calendarDay, isoDay } from '../finance/money-day';
import { PermissionsService } from '../rbac/services/permissions.service';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { officePeriodEnd } from '../sla/office-period';
import type { IssueStandardsDto } from './dto';
import {
  standardPage,
  type Approver,
  type IssuedStandard,
} from './standard-paper';
import {
  OFFICE_STANDARDS,
  STANDARD_KEYS,
  type StandardKey,
} from './standards.config';

const MANAGE = 'office-standard.manage';
const READ = 'office-standard.read';

const approversOf = (row: IssuedRow): Approver[] =>
  row.approvers as unknown as Approver[];
const issuedStandard = (row: IssuedRow): IssuedStandard => ({
  version: row.version,
  issuedOn: row.issuedOn,
  approvers: approversOf(row),
});
const shown = (row: IssuedRow) => ({
  id: row.id,
  version: row.version,
  issuedOn: isoDay(row.issuedOn),
  nextReviewOn: row.nextReviewOn ? isoDay(row.nextReviewOn) : null,
  approvers: approversOf(row),
});

/** PRIV-STD-01, 11 — the office's standards and procedures, in its own name, and who read them. */
@Injectable()
export class OfficeStandardService {
  constructor(
    private readonly standards: OfficeStandardRepository,
    private readonly organizations: OrganizationRepository,
    private readonly users: UserRepository,
    private readonly policies: SlaPolicyRepository,
    private readonly permissions: PermissionsService,
    private readonly audit: AuditService,
    private readonly pdf: PdfRendererService,
  ) {}

  private async manages(actor: AuthenticatedUser): Promise<boolean> {
    return (await this.permissions.getCodesForRoles(actor.roleIds)).has(MANAGE);
  }

  private async officeName(actor: AuthenticatedUser): Promise<string> {
    const office = await this.organizations.findById(actor.organizationId);
    return office?.legalNameAr?.trim() || office?.legalName || '';
  }

  async list(actor: AuthenticatedUser) {
    const [issued, lastReviewOn, manages] = await Promise.all([
      this.standards.issued(),
      this.standards.lastReviewOn(),
      this.manages(actor),
    ]);
    const latest = new Map(issued.map((row) => [row.paperKey, row]));
    const read = await this.standards.acknowledgements(
      [...latest.values()].map((row) => row.id),
    );
    const readers = manages
      ? new Set(
          (await this.users.findActiveHolderProfilesOfPermission(READ)).map(
            (u) => u.id,
          ),
        )
      : null;
    return {
      mayManage: manages,
      lastReviewOn: lastReviewOn ? isoDay(lastReviewOn) : null,
      nextReviewOn: await this.nextReview(lastReviewOn),
      items: STANDARD_KEYS.map((key) => {
        const row = latest.get(key);
        const ofIt = row ? read.filter((a) => a.standardId === row.id) : [];
        return {
          key,
          title: OFFICE_STANDARDS[key].title,
          kind: OFFICE_STANDARDS[key].kind,
          inForce: row ? shown(row) : null,
          acknowledgedAt:
            ofIt.find((a) => a.userId === actor.id)?.acknowledgedAt ?? null,
          /** How many of the people who should read it have, for whoever follows that. */
          readers: readers && {
            acknowledged: ofIt.filter((a) => readers.has(a.userId)).length,
            of: readers.size,
          },
        };
      }),
    };
  }

  private async nextReview(last: Date | null): Promise<string | null> {
    if (!last) return null;
    const due = await officePeriodEnd(this.policies, 'standards_review', last);
    return due ? isoDay(due) : null;
  }

  async one(key: StandardKey, actor: AuthenticatedUser) {
    const [versions, officeName, mayManage] = await Promise.all([
      this.standards.issued(key),
      this.officeName(actor),
      this.manages(actor),
    ]);
    const inForce = versions.at(-1);
    const mine = inForce
      ? (await this.standards.acknowledgements([inForce.id])).find(
          (a) => a.userId === actor.id,
        )
      : undefined;
    return {
      key,
      title: OFFICE_STANDARDS[key].title,
      kind: OFFICE_STANDARDS[key].kind,
      differs: OFFICE_STANDARDS[key].differs,
      mayManage,
      inForce: inForce ? shown(inForce) : null,
      versions: versions.map(shown).reverse(),
      acknowledgedAt: mine?.acknowledgedAt ?? null,
      page: standardPage(key, officeName, versions.map(issuedStandard), {
        withCover: false,
      }),
    };
  }

  async file(
    key: StandardKey,
    version: number | undefined,
    actor: AuthenticatedUser,
  ) {
    const issued = await this.standards.issued(key);
    if (issued.length === 0) {
      throw new ConflictException(
        refusal(
          'OFFICE_STANDARD_NOT_ISSUED',
          'The office has not issued this paper yet, so it has no day and no approvers to print.',
        ),
      );
    }
    const upTo =
      version === undefined
        ? issued
        : issued.filter((row) => row.version <= version);
    if (version !== undefined && upTo.at(-1)?.version !== version) {
      throw new NotFoundException('This paper has no such version.');
    }
    const html = standardPage(
      key,
      await this.officeName(actor),
      upTo.map(issuedStandard),
      { withCover: true },
    );
    return {
      bytes: await this.pdf.renderHtmlToPdf(html, 'OFFICE_STANDARD'),
      contentType: 'application/pdf',
      fileName: `${OFFICE_STANDARDS[key].title} ${upTo.at(-1)?.version}.0.pdf`,
    };
  }

  /** Issues one or several papers with one day and the same three people. Issuing again is a new version. */
  async issue(dto: IssueStandardsDto, actor: AuthenticatedUser) {
    const issuedOn = calendarDay(dto.issuedOn);
    if (issuedOn.getTime() > todayInJordan().getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'OFFICE_STANDARD_DAY_STILL_TO_COME',
          'A standard is issued on a day that has come.',
        ),
      );
    }
    const latest = new Map(
      (await this.standards.issued()).map((row) => [row.paperKey, row]),
    );
    for (const { key, afterVersion } of dto.papers) {
      const last = latest.get(key);
      if ((last?.version ?? 0) !== afterVersion) throw this.changed();
      if (last && issuedOn.getTime() < last.issuedOn.getTime()) {
        throw new UnprocessableEntityException(
          refusal(
            'OFFICE_STANDARD_DAY_BEFORE_THE_LAST',
            'A new version is not dated before the version in force.',
            { المستند: OFFICE_STANDARDS[key].title },
          ),
        );
      }
    }
    const nextReviewOn = await officePeriodEnd(
      this.policies,
      'standards_review',
      issuedOn,
    );
    let rows: IssuedRow[];
    try {
      rows = await this.standards.issue(
        dto.papers.map(({ key, afterVersion }) => ({
          paperKey: key,
          version: afterVersion + 1,
          issuedOn,
          nextReviewOn,
          approvers: dto.approvers.map(({ name, title }) => ({ name, title })),
          publishedByUserId: actor.id,
        })),
      );
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      )
        throw this.changed();
      throw err;
    }
    for (const row of rows) {
      await this.audit.record({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'OfficeStandard',
        entityId: row.id,
        afterValue: {
          paperKey: row.paperKey,
          version: row.version,
          issuedOn: isoDay(row.issuedOn),
        },
      });
    }
    return { issued: rows.map(shown) };
  }

  private changed() {
    return new ConflictException(
      refusal(
        'OFFICE_STANDARD_CHANGED_MEANWHILE',
        'Somebody issued a new version while this form was open.',
      ),
    );
  }

  /** «قرأت هذا وفهمته», for the version in force. Said twice it is one row. */
  async acknowledge(
    key: StandardKey,
    standardId: string,
    actor: AuthenticatedUser,
  ) {
    const inForce = (await this.standards.issued(key)).at(-1);
    if (!inForce || inForce.id !== standardId) {
      throw new ConflictException(
        refusal(
          'OFFICE_STANDARD_NOT_IN_FORCE',
          'This is not the version in force; the new one is the one to read.',
        ),
      );
    }
    const before = (await this.standards.acknowledgements([standardId])).find(
      (a) => a.userId === actor.id,
    );
    if (before) return { acknowledgedAt: before.acknowledgedAt };
    const row = await this.standards.acknowledge(standardId, actor.id);
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'OfficeStandardAcknowledgement',
      entityId: row.id,
      afterValue: { paperKey: key, version: inForce.version },
    });
    return { acknowledgedAt: row.acknowledgedAt };
  }

  /** Who read which version: everybody who should, and whoever read an earlier one and left since. */
  async readers(key: StandardKey) {
    const versions = await this.standards.issued(key);
    const [read, holders] = await Promise.all([
      this.standards.acknowledgements(versions.map((v) => v.id)),
      this.users.findActiveHolderProfilesOfPermission(READ),
    ]);
    const versionOf = new Map(versions.map((v) => [v.id, v.version]));
    const people = new Map(holders.map((h) => [h.id, h.fullName]));
    for (const a of read)
      if (!people.has(a.userId)) people.set(a.userId, a.user.fullName);
    const inForce = versions.at(-1)?.version ?? null;
    return {
      inForce,
      people: [...people].map(([id, name]) => {
        const last = read.filter((a) => a.userId === id).at(-1);
        const version = last ? (versionOf.get(last.standardId) ?? null) : null;
        return {
          id,
          name,
          version,
          acknowledgedAt: last?.acknowledgedAt ?? null,
          upToDate: version !== null && version === inForce,
        };
      }),
    };
  }
}
