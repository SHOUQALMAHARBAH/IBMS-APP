import { Prisma } from '@ibms/db';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DECLARATION_REASON_MIN_LENGTH } from '../../common/declaration-reason';
import { OrgContextService } from '../../common/org-context/org-context.service';
import { refusal } from '../../common/domain-refusal-codes';
import {
  ApprovalChainRepository,
  type ChainVersion,
} from '../../repositories/approval-chain.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { RecordNamesRepository } from '../../repositories/record-names.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  APPROVAL_KINDS,
  approvalKind,
  type ApprovalKind,
  MAX_APPROVAL_STAGES,
  pairOf,
  requestKey,
  type RequestRow,
  STAND_IN_DAYS,
  stageThatWaits,
  standInFrom,
  versionInForce,
} from './approval-chain.config';
import type { SaveApprovalChainDto } from './dto/approval-chain.dto';

type Act = Awaited<ReturnType<ApprovalChainRepository['acts']>>[number];
type Holder = Awaited<ReturnType<ApprovalChainRepository['holders']>>[number];

interface Standing {
  kind: ApprovalKind;
  row: RequestRow;
  version: ChainVersion;
  key: string;
  acts: Act[];
  /** The stage that waits, from one. */
  at: number;
  waitingSince: Date;
}

const LIST_PER_KIND = 200;
const askedOf = (kind: ApprovalKind, row: RequestRow) =>
  (row[kind.askedAt] as Date | null) ?? null;
const makerOf = (kind: ApprovalKind, row: RequestRow) =>
  (row[pairOf(kind).makerField] as string | null) ?? null;
const roleWord = (role: ChainVersion['stages'][number]['role']) => ({
  name: role.name,
  ar: role.nameAr,
  en: role.nameEn,
});

/**
 * ط١٢١ (owner decision 253/3) — THE CHAIN OF APPROVALS.
 *
 * ⛔ It only ever adds people. The second person of today is the last stage; the stages before him are approved here,
 * each by another person who holds the role of the stage AND the permission that approves this kind of act. A chain
 * gives nobody a permission. A request keeps the chain that stood when it was asked. Where a stage waits longer than
 * the office wrote, another holder of the same permission takes its place and writes why, so nobody's absence stops a
 * request for good.
 *
 * An office that declared one person for two halves has no chain: its declaration stands (decision 253/3).
 */
@Injectable()
export class ApprovalChainService {
  constructor(
    private readonly repo: ApprovalChainRepository,
    private readonly organizations: OrganizationRepository,
    private readonly users: UserRepository,
    private readonly names: RecordNamesRepository,
    private readonly audit: AuditService,
    private readonly orgContext: OrgContextService,
  ) {}

  /**
   * Whether this person may give the approval that carries the act out. Called from the one place every second person
   * passes (`DutySegregationService.resolve`), so no kind of act can forget it.
   */
  async assertMayDecide(input: {
    constraint: string;
    entityId: string;
    actorUserId: string;
  }): Promise<void> {
    const kind = approvalKind(input.constraint);
    if (!kind) return;
    const standing = await this.standingOf(kind, input.entityId);
    if (standing === null) return;
    const { version, acts, at } = standing;
    const last = version.stages.length;
    // Nobody is left who may approve: whoever did decides, rather than the request standing for good.
    if (await this.nobodyIsLeft(standing)) return;
    if (at < last) {
      throw new ConflictException(
        refusal(
          'APPROVAL_EARLIER_STAGE_WAITS',
          `Stage ${at} of ${last} has not been approved yet.`,
          {
            المرحلة: at,
            المراحل: last,
            الدور: version.stages[at - 1].role.nameAr,
          },
        ),
      );
    }
    const mine = acts.find((a) => a.actorUserId === input.actorUserId);
    if (mine) {
      // Whoever took the place of the absent one at the last stage wrote why already.
      if (mine.position === last) return;
      throw new ForbiddenException(
        refusal(
          'APPROVAL_ONE_STAGE_EACH',
          'Whoever approved an earlier stage does not approve this one.',
          { المرحلة: mine.position },
        ),
      );
    }
    const held = await this.rolesOf(input.actorUserId);
    const stage = version.stages[last - 1];
    if (held.has(stage.roleId)) return;
    throw new ForbiddenException(
      refusal(
        'APPROVAL_NEEDS_ITS_ROLE',
        `The last stage is approved by ${stage.role.name}.`,
        { الدور: stage.role.nameAr },
      ),
    );
  }

  /** An earlier stage approved, or the place of an absent approver taken with a reason. */
  async approveStage(
    constraint: string,
    entityId: string,
    standInReason: string | undefined,
    actor: AuthenticatedUser,
  ) {
    const kind = this.kindFor(constraint, actor);
    if (!actor.permissions.has(pairOf(kind).checkerPermission)) {
      throw new ForbiddenException(
        refusal(
          'PERMISSION_IS_NOT_HELD',
          `A stage is an approval: it asks for ${pairOf(kind).checkerPermission}.`,
        ),
      );
    }
    const standing = await this.standingOf(kind, entityId);
    if (standing === null) {
      throw new NotFoundException('No chain stands on this request.');
    }
    const { version, acts, at, key, row } = standing;
    const last = version.stages.length;
    if (makerOf(kind, row) === actor.id) {
      throw new ForbiddenException(
        refusal(
          'APPROVAL_NOT_OF_YOUR_OWN',
          'Whoever asked approves no stage of his own request.',
        ),
      );
    }
    const mine = acts.find((a) => a.actorUserId === actor.id);
    if (mine) {
      throw new ForbiddenException(
        refusal(
          'APPROVAL_ONE_STAGE_EACH',
          'Whoever approved an earlier stage does not approve this one.',
          { المرحلة: mine.position },
        ),
      );
    }
    const stage = version.stages[at - 1];
    const inRole = (await this.rolesOf(actor.id)).has(stage.roleId);
    let reason: string | null = null;
    if (inRole && at === last) {
      throw new ConflictException(
        refusal(
          'APPROVAL_LAST_STAGE_IS_THE_ACT',
          'The last stage is approved where the request itself is decided.',
        ),
      );
    }
    if (!inRole) {
      const from = standInFrom(standing.waitingSince, version.standInAfterDays);
      if (
        from.getTime() > Date.now() &&
        !this.hasTheWorkOf(
          actor,
          this.mayStillTake(
            standing,
            await this.repo.holders([pairOf(kind).checkerPermission]),
          ).filter((h) => h.roleId === stage.roleId),
        )
      ) {
        throw new ForbiddenException(
          refusal(
            'APPROVAL_STAND_IN_TOO_EARLY',
            `Another person may approve in its place from ${from.toISOString()}.`,
            {
              الدور: stage.role.nameAr,
              الأيام: version.standInAfterDays,
            },
          ),
        );
      }
      reason = (standInReason ?? '').trim();
      if (reason.length < DECLARATION_REASON_MIN_LENGTH) {
        throw new UnprocessableEntityException(
          refusal(
            'APPROVAL_STAND_IN_NEEDS_A_REASON',
            'Whoever approves in the place of another writes why.',
            { الأدنى: DECLARATION_REASON_MIN_LENGTH },
          ),
        );
      }
    }
    try {
      const { id } = await this.repo.addAct({
        constraintName: constraint,
        entityId,
        requestKey: key,
        versionId: version.id,
        position: at,
        actorUserId: actor.id,
        standInReason: reason,
      });
      await this.audit.record({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'ApprovalStageAct',
        entityId: id,
        afterValue: {
          entityType: pairOf(kind).entityType,
          recordId: entityId,
          position: at,
          standIn: reason !== null,
        },
      });
    } catch (err) {
      const taken =
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002';
      if (!taken) throw err;
      throw new ConflictException(
        refusal(
          'APPROVAL_STAGE_ANSWERED_MEANWHILE',
          'This stage was approved by somebody else a moment ago.',
        ),
      );
    }
    return this.ofRequest(constraint, entityId, actor);
  }

  /** Where one request stands: its stages, and whom it waits for. */
  async ofRequest(
    constraint: string,
    entityId: string,
    actor: AuthenticatedUser,
  ) {
    const kind = this.kindFor(constraint, actor);
    const row = await this.repo.request(kind, entityId);
    if (row === null) throw new NotFoundException('Request not found.');
    const [view] = await this.views(kind, [row], actor, await this.combined());
    return view;
  }

  /** What waits for a second person: what he may answer, and what he asked for. */
  async list(actor: AuthenticatedUser, mineOnly: boolean) {
    const combined = await this.combined();
    const kinds = APPROVAL_KINDS.filter((k) => this.sees(k, actor));
    const views = await Promise.all(
      kinds.map(async (kind) =>
        this.views(
          kind,
          await this.repo.waiting(kind, LIST_PER_KIND),
          actor,
          combined,
        ),
      ),
    );
    const all = views
      .flat()
      .sort((a, b) => (a.askedAt ?? '').localeCompare(b.askedAt ?? ''));
    return {
      items: mineOnly ? all.filter((v) => v.myTurn) : all,
      mine: all.filter((v) => v.myTurn).length,
      total: all.length,
    };
  }

  /** The bell: the earlier stages, and the places to take, that wait for this person. The last stage has its own list. */
  async countStagesForMe(actor: AuthenticatedUser): Promise<number> {
    const versions = await this.repo.versions();
    if (versions.every((v) => v.stages.length === 0)) return 0;
    const { items } = await this.list(actor, true);
    return items.filter((v) => v.stages.length > 0 && v.act !== 'DECIDE')
      .length;
  }

  // ---- the office's own setting --------------------------------------------

  async settings(): Promise<{
    combined: boolean;
    days: typeof STAND_IN_DAYS;
    kinds: object[];
  }> {
    const pairs = APPROVAL_KINDS.map((k) => pairOf(k));
    const codes = [...new Set(pairs.map((p) => p.checkerPermission))];
    const [versions, roles, holders, combined] = await Promise.all([
      this.repo.versions(),
      this.repo.rolesGiving(codes),
      this.repo.holders(codes),
      this.combined(),
    ]);
    const names = await this.users.displayNamesForUserIds(
      versions.map((v) => v.createdByUserId),
    );
    return {
      combined,
      days: STAND_IN_DAYS,
      kinds: APPROVAL_KINDS.map((kind) => {
        const { checkerPermission, entityType, pairLabel } = pairOf(kind);
        const of = versions.filter((v) => v.constraintName === kind.constraint);
        const now = of.at(0) ?? null;
        return {
          constraint: kind.constraint,
          entityType,
          pairLabel,
          checkerPermission,
          standInAfterDays: now?.standInAfterDays ?? STAND_IN_DAYS.usual,
          stages: (now?.stages ?? []).map((s) => ({
            position: s.position,
            roleId: s.roleId,
            role: roleWord(s.role),
          })),
          changedAt: now?.createdAt.toISOString() ?? null,
          changedByName: now ? (names.get(now.createdByUserId) ?? null) : null,
          versions: of.length,
          roles: roles
            .filter((r) => r.code === checkerPermission)
            .map((r) => ({
              id: r.id,
              role: { name: r.name, ar: r.nameAr, en: r.nameEn },
              people: holders.filter(
                (h) => h.code === checkerPermission && h.roleId === r.id,
              ).length,
            })),
        };
      }),
    };
  }

  /** Writes the chain from now on. Requests asked before it keep the one they were asked under. */
  async save(
    constraint: string,
    dto: SaveApprovalChainDto,
    actor: AuthenticatedUser,
  ) {
    const kind = approvalKind(constraint);
    if (!kind) throw new NotFoundException('No chain is put on this kind.');
    if (await this.combined()) {
      throw new UnprocessableEntityException(
        refusal(
          'APPROVAL_CHAIN_IN_A_COMBINED_OFFICE',
          'An office that declared one person for two halves has no chain of approvals.',
        ),
      );
    }
    const { checkerPermission } = pairOf(kind);
    const holders = (await this.repo.holders([checkerPermission])).filter(
      (h) => h.code === checkerPermission,
    );
    const given = new Set(
      (await this.repo.rolesGiving([checkerPermission])).map((r) => r.id),
    );
    if (dto.roleIds.some((id) => !given.has(id))) {
      throw new UnprocessableEntityException(
        refusal(
          'APPROVAL_ROLE_MAY_NOT_APPROVE',
          `A stage is given to a role that holds ${checkerPermission}: a chain gives nobody a permission.`,
        ),
      );
    }
    if (!differentPeople(dto.roleIds, holders)) {
      throw new UnprocessableEntityException(
        refusal(
          'APPROVAL_CHAIN_NEEDS_MORE_PEOPLE',
          'Each stage needs a different person, and the office has fewer who may approve.',
          { المراحل: dto.roleIds.length },
        ),
      );
    }
    const id = await this.repo.addVersion({
      constraintName: constraint,
      standInAfterDays: dto.standInAfterDays,
      createdByUserId: actor.id,
      roleIds: dto.roleIds.slice(0, MAX_APPROVAL_STAGES),
    });
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'ApprovalChainVersion',
      entityId: id,
      afterValue: {
        entityType: pairOf(kind).entityType,
        roleIds: dto.roleIds,
        standInAfterDays: dto.standInAfterDays,
      },
    });
    return this.settings();
  }

  // ---- shared ---------------------------------------------------------------

  /**
   * ط١٧٨ — whoever was given all the work of EVERY holder of the role who could still approve takes the place
   * without waiting the days. One of them at his desk, or an absence he wrote himself, and the days are waited.
   */
  private hasTheWorkOf(
    actor: AuthenticatedUser,
    couldTake: readonly Pick<Holder, 'userId'>[],
  ): boolean {
    const { everythingOf = [], takenByHimself = [] } = actor.covers ?? {};
    return (
      couldTake.length > 0 &&
      couldTake.every(
        ({ userId }) =>
          everythingOf.includes(userId) && !takenByHimself.includes(userId),
      )
    );
  }

  /** Whoever may approve this kind, is not who asked, and has approved no stage of it. */
  private mayStillTake(
    { kind, row, acts }: Standing,
    holders: readonly Holder[],
  ): Holder[] {
    const maker = makerOf(kind, row);
    return holders.filter(
      (h) =>
        h.userId !== maker && !acts.some((a) => a.actorUserId === h.userId),
    );
  }

  /** ⛔ Only after one stage was approved: the act itself still asks that its decider is not its maker. */
  private async nobodyIsLeft(standing: Standing): Promise<boolean> {
    if (standing.acts.length === 0) return false;
    const holders = await this.repo.holders([
      pairOf(standing.kind).checkerPermission,
    ]);
    return this.mayStillTake(standing, holders).length === 0;
  }

  private async combined(): Promise<boolean> {
    const id = this.orgContext.currentOrNull();
    const office = id === null ? null : await this.organizations.findById(id);
    return office?.dutySegregationMode === 'COMBINED';
  }

  private async rolesOf(userId: string): Promise<Set<string>> {
    return new Set((await this.users.getRoleRefs(userId)).map((r) => r.id));
  }

  private sees(kind: ApprovalKind, actor: AuthenticatedUser): boolean {
    const { makerPermission, checkerPermission } = pairOf(kind);
    return (
      actor.permissions.has(checkerPermission) ||
      (makerPermission !== null && actor.permissions.has(makerPermission))
    );
  }

  private kindFor(constraint: string, actor: AuthenticatedUser): ApprovalKind {
    const kind = approvalKind(constraint);
    if (!kind || !this.sees(kind, actor)) {
      throw new NotFoundException('Request not found.');
    }
    return kind;
  }

  /** Null where no chain stands on it: one second person, as before. */
  private async standingOf(
    kind: ApprovalKind,
    entityId: string,
  ): Promise<Standing | null> {
    const versions = await this.repo.versions([kind.constraint]);
    if (versions.length === 0) return null;
    if (await this.combined()) return null;
    const row = await this.repo.request(kind, entityId);
    if (row === null) return null;
    return this.stand(
      kind,
      row,
      versions,
      await this.repo.acts(kind.constraint, [entityId]),
    );
  }

  private stand(
    kind: ApprovalKind,
    row: RequestRow,
    versions: readonly ChainVersion[],
    acts: readonly Act[],
  ): Standing | null {
    const asked = askedOf(kind, row);
    const version = versionInForce(versions, asked);
    if (asked === null || version === null || version.stages.length === 0) {
      return null;
    }
    const key = requestKey(kind, row);
    const mine = acts.filter(
      (a) => a.entityId === row.id && a.requestKey === key,
    );
    const at = stageThatWaits(version.stages.length, mine);
    const before = mine.find((a) => a.position === at - 1);
    return {
      kind,
      row,
      version,
      key,
      acts: mine,
      at,
      waitingSince: before?.actedAt ?? asked,
    };
  }

  private async views(
    kind: ApprovalKind,
    rows: RequestRow[],
    actor: AuthenticatedUser,
    combined: boolean,
  ) {
    if (rows.length === 0) return [];
    const { checkerPermission, checkerField, entityType, pairLabel } =
      pairOf(kind);
    const [versions, acts, holders, words, held] = await Promise.all([
      combined ? [] : this.repo.versions([kind.constraint]),
      this.repo.acts(
        kind.constraint,
        rows.map((r) => r.id),
      ),
      this.repo.holders([checkerPermission]),
      this.names.namesFor(rows.map((r) => ({ entityType, entityId: r.id }))),
      this.rolesOf(actor.id),
    ]);
    const people = await this.users.displayNamesForUserIds([
      ...rows.map((r) => makerOf(kind, r)),
      ...acts.map((a) => a.actorUserId),
    ]);
    const mayApprove = actor.permissions.has(checkerPermission);
    return rows.map((row) => {
      const maker = makerOf(kind, row);
      const done = (row[checkerField] as string | null) !== null;
      const standing = this.stand(kind, row, versions, acts);
      const took = standing?.acts ?? [];
      const others = (roleId?: string) => [
        ...new Set(
          holders
            .filter(
              (h) =>
                h.userId !== maker &&
                (roleId === undefined || h.roleId === roleId) &&
                !took.some(
                  (a) =>
                    a.actorUserId === h.userId && a.position !== standing?.at,
                ),
            )
            .map((h) => h.name),
        ),
      ];
      const stages = (standing?.version.stages ?? []).map((s) => {
        const act = took.find((a) => a.position === s.position);
        return {
          position: s.position,
          role: roleWord(s.role),
          state: act
            ? ('APPROVED' as const)
            : s.position === standing?.at && !done
              ? ('WAITING' as const)
              : done
                ? ('APPROVED' as const)
                : ('NOT_YET' as const),
          byName: act ? (people.get(act.actorUserId) ?? null) : null,
          at: act?.actedAt.toISOString() ?? null,
          standInReason: act?.standInReason ?? null,
        };
      });
      const at = standing?.version.stages[standing.at - 1] ?? null;
      const from = standing
        ? standInFrom(standing.waitingSince, standing.version.standInAfterDays)
        : null;
      const couldTake = standing ? this.mayStillTake(standing, holders) : [];
      const nobodyLeft =
        !done && took.length > 0 && standing !== null && couldTake.length === 0;
      const mine = this.myAct({
        nobodyLeft,
        done,
        mayApprove,
        isMaker: maker === actor.id,
        standing,
        actorId: actor.id,
        held,
        from,
        forAbsent:
          at !== null &&
          this.hasTheWorkOf(
            actor,
            couldTake.filter((h) => h.roleId === at.roleId),
          ),
      });
      return {
        constraint: kind.constraint,
        entityType,
        pairLabel,
        entityId: row.id,
        recordName: words.get(row.id) ?? { reference: null, at: null },
        opens: typeof kind.opens === 'string' ? kind.opens : kind.opens.at(row),
        askedAt: askedOf(kind, row)?.toISOString() ?? null,
        askedByName: maker ? (people.get(maker) ?? null) : null,
        askedByMe: maker === actor.id,
        done,
        stages,
        waitsFor: done
          ? null
          : {
              role: at ? roleWord(at.role) : null,
              names: others(at?.roleId),
              since: (standing?.waitingSince ?? null)?.toISOString() ?? null,
              standInFrom: from?.toISOString() ?? null,
            },
        /** Everybody who may approve has approved a stage or asked for it: one who approved decides. */
        nobodyLeft,
        act: mine,
        myTurn: mine !== null,
      };
    });
  }

  /** What this person may do on it now: approve the stage, take a place, decide, or nothing. */
  private myAct(input: {
    done: boolean;
    mayApprove: boolean;
    isMaker: boolean;
    standing: Standing | null;
    actorId: string;
    held: Set<string>;
    from: Date | null;
    forAbsent: boolean;
    nobodyLeft: boolean;
  }): 'DECIDE' | 'APPROVE_STAGE' | 'STAND_IN' | null {
    const { standing } = input;
    if (input.done || !input.mayApprove || input.isMaker) return null;
    if (standing === null) return 'DECIDE';
    const last = standing.version.stages.length;
    if (input.nobodyLeft) return 'DECIDE';
    const mine = standing.acts.find((a) => a.actorUserId === input.actorId);
    if (mine) return mine.position === last ? 'DECIDE' : null;
    const stage = standing.version.stages[standing.at - 1];
    if (input.held.has(stage.roleId)) {
      return standing.at === last ? 'DECIDE' : 'APPROVE_STAGE';
    }
    return input.forAbsent ||
      (input.from !== null && input.from.getTime() <= Date.now())
      ? 'STAND_IN'
      : null;
  }
}

/**
 * Whether each stage can have a person of its own: nobody approves two. Where one of them asked himself and nobody
 * else may approve, see `nobodyIsLeft`.
 */
export function differentPeople(
  roleIds: readonly string[],
  holders: readonly Pick<Holder, 'roleId' | 'userId'>[],
): boolean {
  const taken = new Map<string, number>();
  const seat = (stage: number, seen: Set<string>): boolean =>
    holders
      .filter((h) => h.roleId === roleIds[stage])
      .some(({ userId }) => {
        if (seen.has(userId)) return false;
        seen.add(userId);
        const sits = taken.get(userId);
        if (sits !== undefined && !seat(sits, seen)) return false;
        taken.set(userId, stage);
        return true;
      });
  return roleIds.every((_, stage) => seat(stage, new Set()));
}
