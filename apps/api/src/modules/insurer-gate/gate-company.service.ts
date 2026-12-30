import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import {
  Prisma,
  type GateQuotationKind,
  type GateRequestState,
} from '@prisma/client';
import { refusal } from '../../common/domain-refusal-codes';
import { addMoney, compareMoney, toMoney } from '../../common/money.util';
import {
  InsurerGateRepository,
  type DraftFigures,
  type GateParties,
} from '../../repositories/insurer-gate.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  codesNotOffered,
  coverageTermsForLine,
} from '../quotation/coverage-terms.config';
import { GateLandingService } from './gate-landing.service';
import {
  CAN_ASK_INFORMATION,
  CAN_ASK_WHILE_ISSUING,
  CAN_EXTEND,
  CAN_PREPARE_ORIGINAL,
  COMPANY_MOVES,
  GATE_REASON_MIN_LENGTH,
  GATE_STATE_LABEL_AR,
  computeGateFigures,
  type GateInformationItem,
} from './insurer-gate.config';
import type {
  AskInformationDto,
  DraftQuotationDto,
  MoveGateRequestDto,
} from './dto/gate.dto';

/**
 * MODULE 19, PART 1 — THE COMPANY'S SIDE OF THE GATE.
 *
 * 🔴 EVERY METHOD STARTS FROM `actor.organizationId` AS THE COMPANY. No route takes an
 * organization id: a request is found only as «id AND my company», so another company's request
 * id answers exactly as an id that does not exist. The tenant extension and the table's own
 * policy say the same thing underneath; this is the third saying of it, not the only one.
 */
@Injectable()
export class GateCompanyService {
  constructor(
    private readonly gate: InsurerGateRepository,
    private readonly landing: GateLandingService,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  async nameOf(actor: AuthenticatedUser): Promise<string> {
    return (await this.users.displayNameForUserId(actor.id)) ?? actor.email;
  }

  /**
   * The portal is an insurance company's. A brokerage office cannot be GRANTED a company code
   * (`role-admin.service.ts` refuses it), so this is the second lock on the same door.
   */
  async company(actor: AuthenticatedUser) {
    const org = await this.gate.pricingMode(actor.organizationId);
    if (org === null || org.type !== 'INSURANCE_COMPANY') {
      throw new ForbiddenException(
        refusal(
          'GATE_ONLY_FOR_AN_INSURANCE_COMPANY',
          'The insurer portal belongs to insurance companies.',
        ),
      );
    }
    return org;
  }

  async mine(id: string, actor: AuthenticatedUser): Promise<GateParties> {
    await this.company(actor);
    const parties = await this.gate.parties(id);
    if (
      parties === null ||
      parties.companyOrganizationId !== actor.organizationId
    ) {
      throw new NotFoundException('Request not found');
    }
    return parties;
  }

  moved(result: unknown): void {
    if (result === null) {
      throw new ConflictException(
        refusal(
          'GATE_REQUEST_NOT_IN_THAT_STATE',
          'This request is no longer in a state that allows this step — reload it.',
        ),
      );
    }
  }

  // ── reading ──────────────────────────────────────────────────────────────────────────────

  async list(actor: AuthenticatedUser) {
    await this.company(actor);
    await this.landing.expireDue();
    const rows = await this.gate.listForCompany(actor.organizationId);
    return rows.map((full) => {
      // The list carries no form boxes: they are read on the request itself.
      const row: Omit<typeof full, 'formBoxes'> & { formBoxes?: unknown } = {
        ...full,
      };
      delete row.formBoxes;
      return { ...row, stateLabelAr: GATE_STATE_LABEL_AR[row.state] };
    });
  }

  /** Opening a request stamps the first look, once, and the office's line follows. */
  async detail(id: string, actor: AuthenticatedUser) {
    const parties = await this.mine(id, actor);
    await this.landing.expireDue();
    const { count } = await this.gate.stampFirstOpened(id);
    if (count === 1) await this.landing.mirrorOnOfficeLine(parties, 'VIEWED');
    const found = await this.gate.companyDetail(id, actor.organizationId);
    if (found === null) throw new NotFoundException('Request not found');
    const org = await this.company(actor);
    const names = await this.users.displayNamesForUserIds(
      [
        ...found.notes.map((n) => n.authorUserId),
        ...found.drafts.flatMap((d) => [d.preparedByUserId, d.decidedByUserId]),
      ].filter((v): v is string => v != null),
    );
    const terms = coverageTermsForLine(found.request.insuranceLineCode);
    return {
      ...found.request,
      stateLabelAr: GATE_STATE_LABEL_AR[found.request.state],
      events: found.request.events.map((e) => ({
        ...e,
        toStateLabelAr: GATE_STATE_LABEL_AR[e.toState],
      })),
      notes: found.notes.map((n) => ({
        id: n.id,
        body: n.body,
        authorName: names.get(n.authorUserId) ?? null,
        createdAt: n.createdAt,
      })),
      drafts: found.drafts.map((d) => ({
        ...d,
        organizationId: undefined,
        preparedByName: names.get(d.preparedByUserId) ?? null,
        decidedByName:
          d.decidedByUserId === null
            ? null
            : (names.get(d.decidedByUserId) ?? null),
        preparedByMe: d.preparedByUserId === actor.id,
      })),
      pricingApprovalMode: org.pricingApprovalMode,
      coverage: {
        sumInsuredKinds: terms.sumInsuredKinds,
        namedPerils: terms.namedPerils,
        extensions: terms.extensions,
      },
    };
  }

  // ── moves by hand ────────────────────────────────────────────────────────────────────────

  /** Item 11 — «Each move records who and when; a decline needs its reason». */
  async move(id: string, dto: MoveGateRequestDto, actor: AuthenticatedUser) {
    const parties = await this.mine(id, actor);
    const allowed = COMPANY_MOVES[parties.state] ?? [];
    if (!allowed.includes(dto.to)) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_MOVE_NOT_ALLOWED',
          `A request that is «${GATE_STATE_LABEL_AR[parties.state]}» cannot be moved to «${GATE_STATE_LABEL_AR[dto.to]}» by hand.`,
        ),
      );
    }
    const reason = dto.reason?.trim() ?? '';
    if (dto.to === 'DECLINED' && reason.length < GATE_REASON_MIN_LENGTH) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_DECLINE_NEEDS_A_REASON',
          `A decline states its reason, in at least ${GATE_REASON_MIN_LENGTH} characters.`,
        ),
      );
    }
    const name = await this.nameOf(actor);
    const declined = dto.to === 'DECLINED';
    const from = await this.gate.transaction((tx) =>
      this.gate.move(tx, parties, {
        from: [parties.state],
        to: dto.to,
        side: 'COMPANY',
        actorUserId: actor.id,
        actorName: name,
        reason: reason === '' ? null : reason,
        declineReason: declined ? reason : null,
        attention: declined,
      }),
    );
    this.moved(from);
    if (declined) {
      await this.landing.mirrorOnOfficeLine(parties, 'DECLINED', reason);
    }
    return this.detail(id, actor);
  }

  /**
   * Item 12 — «Information required names the missing boxes or documents, goes back to the
   * office, and the answer returns to the same request».
   */
  async askInformation(
    id: string,
    dto: AskInformationDto,
    actor: AuthenticatedUser,
  ) {
    const parties = await this.mine(id, actor);
    const items: GateInformationItem[] = dto.items
      .map((i) => ({ kind: i.kind, label: i.label.trim() }))
      .filter((i) => i.label !== '');
    if (items.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_INFORMATION_NAMES_NOTHING',
          'Name at least one missing box or document.',
        ),
      );
    }
    const name = await this.nameOf(actor);
    const afterTheChoice = CAN_ASK_WHILE_ISSUING.includes(parties.state);
    const from = await this.gate.transaction(async (tx) => {
      const by = {
        side: 'COMPANY',
        actorUserId: actor.id,
        actorName: name,
        attention: true,
      } as const;
      if (afterTheChoice) {
        await this.gate.note(tx, parties, {
          ...by,
          state: parties.state,
          reason: 'INFORMATION_ASKED',
        });
      }
      const moved = afterTheChoice
        ? parties.state
        : await this.gate.move(tx, parties, {
            ...by,
            from: CAN_ASK_INFORMATION,
            to: 'INFORMATION_REQUIRED',
          });
      if (moved === null) return null;
      await this.gate.createInformationRequest(tx, parties, {
        items: items as unknown as Prisma.InputJsonValue,
        note: dto.note?.trim() || null,
        askedByUserId: actor.id,
        askedByName: name,
      });
      return moved;
    });
    this.moved(from);
    return this.detail(id, actor);
  }

  /** An internal note. ⛔ The company's own table: the office has no way to read it. */
  async addNote(id: string, body: string, actor: AuthenticatedUser) {
    await this.mine(id, actor);
    await this.gate.createNote(id, body.trim(), actor.id);
    return this.detail(id, actor);
  }

  // ── pricing ──────────────────────────────────────────────────────────────────────────────

  private async figures(
    dto: DraftQuotationDto,
    parties: GateParties,
    kind: GateQuotationKind,
  ): Promise<DraftFigures> {
    const premium = toMoney(dto.premium);
    const fees = toMoney(dto.fees ?? '0');
    const taxes = toMoney(dto.taxes ?? '0');
    if (
      compareMoney(premium, 0) <= 0 ||
      compareMoney(fees, 0) < 0 ||
      compareMoney(taxes, 0) < 0
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_QUOTATION_AMOUNTS_INVALID',
          'The premium must be greater than zero, and fees and taxes cannot be negative.',
        ),
      );
    }
    const quotationNumber = dto.quotationNumber.trim();
    if (
      await this.gate.quotationNumberUsedElsewhere(
        parties.companyOrganizationId,
        quotationNumber,
        parties.id,
      )
    ) {
      throw new ConflictException(
        refusal(
          'GATE_QUOTATION_NUMBER_ALREADY_USED',
          `Quotation number ${quotationNumber} is already used on another request of your company.`,
        ),
      );
    }
    const lists = coverageTermsForLine(parties.insuranceLineCode);
    const sums = dto.sumsInsured ?? [];
    const unknown = [
      ...codesNotOffered(
        sums.map((s) => s.code),
        lists.sumInsuredKinds,
      ),
      ...codesNotOffered(dto.namedPerils ?? [], lists.namedPerils),
      ...codesNotOffered(dto.extensions ?? [], lists.extensions),
    ];
    if (unknown.length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'QUOTATION_COVERAGE_TERM_UNKNOWN',
          `Not on this line's coverage lists: ${unknown.join(', ')}. Pick sums insured, perils and extensions from the lists for this line.`,
        ),
      );
    }
    const validUntil = new Date(`${dto.validUntil.slice(0, 10)}T00:00:00.000Z`);
    if (validUntil < todayInJordan()) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_QUOTATION_VALIDITY_IN_THE_PAST',
          'A quotation is valid until a day that has not passed.',
        ),
      );
    }
    const amendmentReason = dto.amendmentReason?.trim() || null;
    if (
      kind === 'AMENDMENT' &&
      (amendmentReason?.length ?? 0) < GATE_REASON_MIN_LENGTH
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_AMENDMENT_NEEDS_A_REASON',
          `A change after the customer selected the quotation states its reason, in at least ${GATE_REASON_MIN_LENGTH} characters.`,
        ),
      );
    }
    return {
      quotationNumber,
      premium,
      fees,
      taxes,
      total: addMoney(premium, fees, taxes),
      sumsInsured:
        sums.length === 0
          ? null
          : sums.map((s) => ({
              code: s.code,
              amount: toMoney(s.amount).toString(),
            })),
      namedPerils: dto.namedPerils ?? [],
      extensions: dto.extensions ?? [],
      limits: (dto.limits as Prisma.InputJsonValue | undefined | null) ?? null,
      deductible:
        dto.deductible == null || dto.deductible === ''
          ? null
          : toMoney(dto.deductible),
      exclusions: dto.exclusions?.trim() || null,
      conditions: dto.conditions?.trim() || null,
      validUntil,
      amendmentReason,
      ...this.amendedPeriod(dto, kind),
    };
  }

  /** Part 2 — an amendment may move the period the office asked for. No other version speaks of it. */
  private amendedPeriod(
    dto: DraftQuotationDto,
    kind: GateQuotationKind,
  ): Pick<DraftFigures, 'periodStart' | 'periodEnd'> {
    if (kind === 'REVISION' || kind === 'ORIGINAL') {
      return { periodStart: null, periodEnd: null };
    }
    const day = (text: string | undefined) =>
      text ? new Date(`${text.slice(0, 10)}T00:00:00.000Z`) : null;
    const periodStart = day(dto.periodStart);
    const periodEnd = day(dto.periodEnd);
    if (
      (periodStart === null) !== (periodEnd === null) ||
      (periodStart !== null && periodEnd !== null && periodEnd <= periodStart)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_AMENDED_PERIOD_INVALID',
          'A changed period states both of its days, and the last comes after the first.',
        ),
      );
    }
    return { periodStart, periodEnd };
  }

  /**
   * 🔴 AN EXTENSION MOVES THE LAST DAY AND NOTHING ELSE. It skips what an amendment owes — a reason and the
   * customer's agreement — so a price changed under the name of an extension is refused, on the first save
   * and on every later one.
   */
  private async assertOnlyTheLastDayMoves(
    parties: GateParties,
    figures: DraftFigures,
  ): Promise<void> {
    const sent = await this.gate.latestQuotation(parties.id);
    const said = (q: DraftFigures | NonNullable<typeof sent>) =>
      JSON.stringify([
        q.quotationNumber,
        ...[q.premium, q.fees, q.taxes, q.deductible].map(
          (v) => v?.toFixed(3) ?? null,
        ),
        ((q.sumsInsured ?? []) as { code: string; amount: string }[]).map(
          (s) => [s.code, toMoney(s.amount).toFixed(3)],
        ),
        q.namedPerils,
        q.extensions,
        Object.entries((q.limits ?? {}) as Record<string, unknown>).sort(
          ([a], [b]) => (a < b ? -1 : 1),
        ),
        q.exclusions,
        q.conditions,
        q.periodStart?.getTime() ?? null,
        q.periodEnd?.getTime() ?? null,
      ]);
    if (sent !== null && said(sent) === said(figures)) return;
    throw new UnprocessableEntityException(
      refusal(
        'GATE_EXTENSION_MOVES_ONLY_THE_DATE',
        'Extending a quotation changes its last day only. Anything else is a new version with its own approval.',
      ),
    );
  }

  /**
   * Which kind of price this is follows from where the request stands — never from the caller.
   *
   *   nothing sent yet                    -> the first price
   *   sent, or its validity passed        -> a new version; the old one stays (item 14)
   *   the customer selected it            -> an amendment: its reason, a new approval (item 14) and, before
   *                                          a policy is issued on it, his recorded agreement (part 2)
   */
  private async kindFor(
    parties: GateParties,
    extendOnly: boolean,
  ): Promise<GateQuotationKind> {
    const latest = await this.gate.latestQuotation(parties.id);
    if (latest === null) {
      if (!CAN_PREPARE_ORIGINAL.includes(parties.state)) {
        throw new UnprocessableEntityException(
          refusal(
            'GATE_REQUEST_NOT_OPEN_FOR_PRICING',
            `A request that is «${GATE_STATE_LABEL_AR[parties.state]}» is not open for a price.`,
          ),
        );
      }
      return 'ORIGINAL';
    }
    if (parties.state === 'SELECTED' || parties.state === 'ISSUANCE_PENDING') {
      return extendOnly ? 'EXTENSION' : 'AMENDMENT';
    }
    if (parties.state === 'QUOTATION_SENT' || parties.state === 'EXPIRED') {
      return extendOnly ? 'EXTENSION' : 'REVISION';
    }
    throw new UnprocessableEntityException(
      refusal(
        'GATE_REQUEST_NOT_OPEN_FOR_PRICING',
        `A request that is «${GATE_STATE_LABEL_AR[parties.state]}» is not open for a price.`,
      ),
    );
  }

  createDraft(id: string, dto: DraftQuotationDto, actor: AuthenticatedUser) {
    return this.openDraft(id, dto, actor, false);
  }

  private async openDraft(
    id: string,
    dto: DraftQuotationDto,
    actor: AuthenticatedUser,
    extendOnly: boolean,
  ) {
    const parties = await this.mine(id, actor);
    if ((await this.gate.openDraft(id)) !== null) {
      throw new ConflictException(
        refusal(
          'GATE_DRAFT_ALREADY_OPEN',
          'A price is already being prepared for this request — finish it first.',
        ),
      );
    }
    const kind = await this.kindFor(parties, extendOnly);
    const figures = await this.figures(dto, parties, kind);
    if (kind === 'EXTENSION') {
      await this.assertOnlyTheLastDayMoves(parties, figures);
    }
    await this.gate.createDraft(id, kind, figures, actor.id);
    return this.detail(id, actor);
  }

  /**
   * Item 15 — «the company can extend or reprice». Extending moves ONLY the validity: every figure
   * is the sent version's, copied here and never typed again. It still goes through approval, and
   * once approved it is a new version on both sides — which is the company's own confirmation of
   * a quotation whose validity had passed, so the office is asked for no other.
   */
  async extend(id: string, validUntil: string, actor: AuthenticatedUser) {
    const parties = await this.mine(id, actor);
    const latest = await this.gate.latestQuotation(parties.id);
    if (latest === null || !CAN_EXTEND.includes(parties.state)) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_NOTHING_TO_EXTEND',
          'Only a quotation that was sent, and on which no policy was issued yet, can be extended.',
        ),
      );
    }
    return this.openDraft(
      id,
      {
        quotationNumber: latest.quotationNumber,
        premium: latest.premium.toString(),
        fees: latest.fees.toString(),
        taxes: latest.taxes.toString(),
        sumsInsured:
          (latest.sumsInsured as { code: string; amount: string }[] | null) ??
          undefined,
        namedPerils: latest.namedPerils,
        extensions: latest.extensions,
        limits: (latest.limits as Record<string, unknown> | null) ?? undefined,
        deductible: latest.deductible?.toString(),
        exclusions: latest.exclusions ?? undefined,
        conditions: latest.conditions ?? undefined,
        validUntil,
        periodStart: latest.periodStart?.toISOString(),
        periodEnd: latest.periodEnd?.toISOString(),
      },
      actor,
      true,
    );
  }

  private async draftOf(draftId: string, actor: AuthenticatedUser) {
    await this.company(actor);
    const draft = await this.gate.findDraft(draftId);
    if (draft === null) throw new NotFoundException('Price not found');
    const parties = await this.mine(draft.gateRequestId, actor);
    return { draft, parties };
  }

  private mustBecomeAnAmendment(
    kind: GateQuotationKind,
    state: GateRequestState,
  ): boolean {
    return (
      CAN_ASK_WHILE_ISSUING.includes(state) &&
      kind !== 'AMENDMENT' &&
      kind !== 'EXTENSION'
    );
  }

  /**
   * 🔴 A PRICE OPENED BEFORE THE CUSTOMER CHOSE DOES NOT GO OUT AS IT IS AFTER HE CHOSE ANOTHER. Neither
   * submitted nor approved: opened again, it asks why, and it waits for his agreement like any amendment.
   */
  private assertNotOvertakenByTheChoice(
    kind: GateQuotationKind,
    state: GateRequestState,
  ): void {
    if (!this.mustBecomeAnAmendment(kind, state)) return;
    throw new ConflictException(
      refusal(
        'GATE_PRICE_IS_AN_AMENDMENT_NOW',
        'The customer chose the price sent before this one. Open this one again and state why it changes.',
      ),
    );
  }

  async updateDraft(
    draftId: string,
    dto: DraftQuotationDto,
    actor: AuthenticatedUser,
  ) {
    const { draft, parties } = await this.draftOf(draftId, actor);
    // The customer chose while this price was still being written: it is an amendment now, with its reason.
    const kind = this.mustBecomeAnAmendment(draft.kind, parties.state)
      ? 'AMENDMENT'
      : draft.kind;
    const figures = await this.figures(dto, parties, kind);
    if (kind === 'EXTENSION') {
      await this.assertOnlyTheLastDayMoves(parties, figures);
    }
    const { count } = await this.gate.updateDraft(
      draftId,
      kind,
      figures,
      actor.id,
    );
    if (count === 0) {
      throw new ConflictException(
        refusal(
          'GATE_DRAFT_NOT_EDITABLE',
          'A price that was submitted for approval or approved is not edited — a change is a new version.',
        ),
      );
    }
    return this.detail(parties.id, actor);
  }

  /** The preparer hands the price to whoever approves. A first price shows as «العرض جاهز». */
  async submitDraft(draftId: string, actor: AuthenticatedUser) {
    const { draft, parties } = await this.draftOf(draftId, actor);
    this.assertNotOvertakenByTheChoice(draft.kind, parties.state);
    const name = await this.nameOf(actor);
    await this.gate.transaction(async (tx) => {
      const { count } = await this.gate.setDraftStatus(
        tx,
        draftId,
        ['DRAFT', 'RETURNED'],
        { status: 'AWAITING_APPROVAL', submittedAt: new Date() },
      );
      if (count === 0) {
        throw new ConflictException(
          refusal(
            'GATE_DRAFT_NOT_EDITABLE',
            'A price that was submitted for approval or approved is not edited — a change is a new version.',
          ),
        );
      }
      if (draft.kind === 'ORIGINAL' && parties.state !== 'QUOTATION_PREPARED') {
        const from = await this.gate.move(tx, parties, {
          from: CAN_PREPARE_ORIGINAL,
          to: 'QUOTATION_PREPARED',
          side: 'COMPANY',
          actorUserId: actor.id,
          actorName: name,
        });
        this.moved(from);
      }
    });
    return this.detail(parties.id, actor);
  }

  /**
   * 🔴 ITEM 14 AND OWNER DECISION 221 RULING 4 — «كل شركة تختار، التسعير والاعتماد بشخصين أو
   * بالشخص نفسه، مثل المكاتب». With two persons, the one who prepared a price cannot approve it:
   * refused here, on the route that approves, whatever the screen shows. With one, the same
   * person may — and that choice is the company's own recorded declaration, never a default.
   *
   * «The office sees nothing until the price is approved»: this is the ONE place a `GateQuotation`
   * row is written, and the draft it comes from is in a table the office cannot read.
   */
  async approveDraft(draftId: string, actor: AuthenticatedUser) {
    const { draft, parties } = await this.draftOf(draftId, actor);
    const org = await this.company(actor);
    if (
      org.pricingApprovalMode === 'SEGREGATED' &&
      draft.preparedByUserId === actor.id
    ) {
      throw new ForbiddenException(
        refusal(
          'GATE_APPROVER_IS_THE_PREPARER',
          'Your company prices and approves with two persons: the one who prepared this price cannot approve it.',
        ),
      );
    }
    const name = await this.nameOf(actor);
    const approvedAt = new Date();
    const created = await this.gate.transaction(async (tx) => {
      // As it stands now, and held: the customer's choice may be landing at this moment.
      const state =
        (await this.gate.heldState(tx, parties.id)) ?? parties.state;
      this.assertNotOvertakenByTheChoice(draft.kind, state);
      const latest = await this.gate.latestQuotation(parties.id, tx);
      const quotation = await this.gate.createQuotation(tx, parties, {
        versionNumber: (latest?.versionNumber ?? 0) + 1,
        kind: draft.kind,
        approvedByName: name,
        approvedAt,
        figures: {
          quotationNumber: draft.quotationNumber,
          premium: draft.premium,
          fees: draft.fees,
          taxes: draft.taxes,
          total: draft.total,
          sumsInsured: draft.sumsInsured ?? null,
          namedPerils: draft.namedPerils,
          extensions: draft.extensions,
          limits: draft.limits ?? null,
          deductible: draft.deductible,
          exclusions: draft.exclusions,
          conditions: draft.conditions,
          validUntil: draft.validUntil,
          amendmentReason: draft.amendmentReason,
          periodStart: draft.periodStart,
          periodEnd: draft.periodEnd,
        },
      });
      const { count } = await this.gate.setDraftStatus(
        tx,
        draftId,
        ['AWAITING_APPROVAL'],
        {
          status: 'APPROVED',
          decidedByUserId: actor.id,
          decidedAt: approvedAt,
          gateQuotationId: quotation.id,
        },
        draft.updatedAt,
      );
      if (count === 0) {
        throw new ConflictException(
          refusal(
            'GATE_DRAFT_NOT_AWAITING_APPROVAL',
            'This price is not awaiting approval.',
          ),
        );
      }
      if (CAN_ASK_WHILE_ISSUING.includes(state)) {
        // The customer's choice stands; the amendment, or the new last day, is a recorded event on it.
        await this.gate.note(tx, parties, {
          state,
          side: 'COMPANY',
          actorUserId: actor.id,
          actorName: name,
          reason: draft.amendmentReason,
          attention: true,
        });
      } else if (state === 'QUOTATION_SENT') {
        await this.gate.note(tx, parties, {
          state: 'QUOTATION_SENT',
          side: 'COMPANY',
          actorUserId: actor.id,
          actorName: name,
          attention: true,
        });
      } else {
        const from = await this.gate.move(tx, parties, {
          from: ['QUOTATION_PREPARED', 'EXPIRED'],
          to: 'QUOTATION_SENT',
          side: 'COMPANY',
          actorUserId: actor.id,
          actorName: name,
          attention: true,
        });
        this.moved(from);
      }
      return quotation;
    });
    await this.audit.record({
      userId: actor.id,
      action: 'APPROVE',
      entityType: 'GateQuotation',
      entityId: created.id,
      afterValue: {
        kind: draft.kind,
        preparedByUserId: draft.preparedByUserId,
        mode: org.pricingApprovalMode,
      },
    });
    // The approved price becomes the office's ordinary quotation. Retried on the office's next
    // read if this does not complete.
    await this.landing.land(parties.officeOrganizationId);
    return this.detail(parties.id, actor);
  }

  async returnDraft(draftId: string, reason: string, actor: AuthenticatedUser) {
    const { draft, parties } = await this.draftOf(draftId, actor);
    const text = reason.trim();
    if (text.length < GATE_REASON_MIN_LENGTH) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_RETURN_NEEDS_A_REASON',
          `A price sent back to its preparer states why, in at least ${GATE_REASON_MIN_LENGTH} characters.`,
        ),
      );
    }
    const name = await this.nameOf(actor);
    await this.gate.transaction(async (tx) => {
      const { count } = await this.gate.setDraftStatus(
        tx,
        draftId,
        ['AWAITING_APPROVAL'],
        {
          status: 'RETURNED',
          decidedByUserId: actor.id,
          decidedAt: new Date(),
          returnReason: text,
        },
      );
      if (count === 0) {
        throw new ConflictException(
          refusal(
            'GATE_DRAFT_NOT_AWAITING_APPROVAL',
            'This price is not awaiting approval.',
          ),
        );
      }
      if (draft.kind === 'ORIGINAL') {
        await this.gate.move(tx, parties, {
          from: ['QUOTATION_PREPARED'],
          to: 'UNDERWRITING',
          side: 'COMPANY',
          actorUserId: actor.id,
          actorName: name,
        });
      }
    });
    return this.detail(parties.id, actor);
  }

  // ── the application ──────────────────────────────────────────────────────────────────────

  /**
   * 🔴 ITEM 17 — «opening it there records the date of receipt that starts the 14 working days».
   * Stamped once, by whoever at the company opens it first; a second opening changes nothing.
   */
  async openApplication(applicationId: string, actor: AuthenticatedUser) {
    await this.company(actor);
    const application = await this.gate.findApplication(applicationId);
    if (
      application === null ||
      application.companyOrganizationId !== actor.organizationId
    ) {
      throw new NotFoundException('Application not found');
    }
    const { count } = await this.gate.stampApplicationOpened(
      applicationId,
      actor.id,
      await this.nameOf(actor),
    );
    if (count === 1) {
      await this.audit.record({
        userId: actor.id,
        action: 'UPDATE',
        entityType: 'GateApplication',
        entityId: applicationId,
        afterValue: { opened: true },
      });
    }
    await this.landing.land(application.officeOrganizationId);
    return this.detail(application.gateRequestId, actor);
  }

  /** «A written refusal in the portal is a written refusal». */
  async respondToApplication(
    applicationId: string,
    input: { kind: 'ACCEPTED' | 'REFUSED'; note: string | null },
    actor: AuthenticatedUser,
  ) {
    await this.company(actor);
    const application = await this.gate.findApplication(applicationId);
    if (
      application === null ||
      application.companyOrganizationId !== actor.organizationId
    ) {
      throw new NotFoundException('Application not found');
    }
    if (application.openedAt === null) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_APPLICATION_NOT_OPENED',
          'Open the application before answering it.',
        ),
      );
    }
    const note = input.note?.trim() || null;
    if (
      input.kind === 'REFUSED' &&
      (note?.length ?? 0) < GATE_REASON_MIN_LENGTH
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_REFUSAL_NEEDS_A_REASON',
          `A refusal of the application states its reason, in at least ${GATE_REASON_MIN_LENGTH} characters.`,
        ),
      );
    }
    const created = await this.gate.createApplicationResponse({
      officeOrganizationId: application.officeOrganizationId,
      companyOrganizationId: application.companyOrganizationId,
      gateApplicationId: applicationId,
      kind: input.kind,
      note,
      respondedByUserId: actor.id,
      respondedByName: await this.nameOf(actor),
    });
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'GateApplicationResponse',
      entityId: created.id,
      afterValue: { kind: input.kind },
    });
    await this.landing.land(application.officeOrganizationId);
    return this.detail(application.gateRequestId, actor);
  }

  // ── figures and the company's own choice ─────────────────────────────────────────────────

  /** Item 18 — each figure counts only this company's own rows. */
  async companyFigures(actor: AuthenticatedUser) {
    await this.company(actor);
    return computeGateFigures(await this.gate.figureRows(actor.organizationId));
  }

  async pricingMode(actor: AuthenticatedUser) {
    const org = await this.company(actor);
    return {
      mode: org.pricingApprovalMode,
      declaredAt: org.pricingApprovalModeDeclaredAt,
      declaredByName: await this.users.displayNameForUserId(
        org.pricingApprovalModeDeclaredByUserId,
      ),
    };
  }

  async declarePricingMode(
    mode: 'SEGREGATED' | 'COMBINED',
    actor: AuthenticatedUser,
  ) {
    const org = await this.company(actor);
    await this.gate.setPricingMode(actor.organizationId, mode, actor.id);
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Organization',
      entityId: actor.organizationId,
      beforeValue: { pricingApprovalMode: org.pricingApprovalMode },
      afterValue: { pricingApprovalMode: mode },
    });
    return this.pricingMode(actor);
  }

  /** What the bell counts for a person at the company: requests not yet looked at. */
  async newCount(actor: AuthenticatedUser): Promise<number> {
    return this.gate.countNewForCompany(actor.organizationId);
  }
}
