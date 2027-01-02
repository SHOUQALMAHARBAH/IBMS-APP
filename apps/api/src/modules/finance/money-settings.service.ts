import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import {
  MoneySettingsRepository,
  type BarredKindRow,
  type BarredLines,
} from '../../repositories/money-settings.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import type {
  CreateBarredKindDto,
  UpdateBarredKindDto,
} from './dto/money-settings.dto';
import {
  OUTGOING_PAYMENT_MEANS,
  PAYMENT_MEANS,
  PAYMENT_MEANS_NEEDS,
  type PaymentMeans,
} from './payment-means';
import { refuseStopped } from '../../common/stopped-reference';

/** Art. 16/ي/٨ writes its kinds in this order. */
const LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح', 'ط', 'ي', 'ك'];

const isMeans = (means: string): means is PaymentMeans =>
  (PAYMENT_MEANS as readonly string[]).includes(means);

/**
 * MODULE 8 items 3 and 10 — how an office is paid, and whose premium it does not receive.
 */
@Injectable()
export class MoneySettingsService {
  constructor(
    private readonly repo: MoneySettingsRepository,
    private readonly audit: AuditService,
  ) {}

  async means() {
    const off = await this.repo.meansSwitchedOff();
    return PAYMENT_MEANS.map((means) => ({
      means,
      on: !off.has(means),
      outgoing: (OUTGOING_PAYMENT_MEANS as readonly string[]).includes(means),
      ...PAYMENT_MEANS_NEEDS[means],
    }));
  }

  async switchMeans(means: string, on: boolean, actor: AuthenticatedUser) {
    if (!isMeans(means)) throw new NotFoundException('No such means.');
    if (await this.repo.switchMeans(means, on, actor.id)) {
      const row = (await this.means()).filter((m) => m.on);
      if (row.length === 0) {
        // An office that is paid by nothing records nothing.
        await this.repo.switchMeans(means, true, actor.id);
        throw new UnprocessableEntityException(
          refusal(
            'PAYMENT_MEANS_ONE_STAYS_ON',
            'At least one means of payment stays switched on.',
          ),
        );
      }
      await this.audit.record({
        userId: actor.id,
        action: 'UPDATE',
        entityType: 'PaymentMeansSwitchedOff',
        entityId: means,
        beforeValue: { switchedOn: !on },
        afterValue: { switchedOn: on },
      });
    }
    return this.means();
  }

  /**
   * What this means asks for, and nothing more. A cheque is refused wherever money is being recorded as
   * arrived: it is recorded on the cheques screen and becomes money the day the bank collects it.
   */
  async assertMeansUsable(input: {
    means: string;
    reference?: string | null;
    meansParty?: string | null;
    outgoing?: boolean;
    /** True where the caller has a recorded cheque in hand. */
    chequeIsRecorded?: boolean;
    /** An insurer's own money coming in. No instalment waits for its cheque, so it is recorded once, on
     * the day the bank collected it; one that falls due later is not money yet. */
    fromInsurer?: boolean;
  }): Promise<PaymentMeans> {
    const { means } = input;
    if (
      !isMeans(means) ||
      (input.outgoing &&
        !(OUTGOING_PAYMENT_MEANS as readonly string[]).includes(means))
    ) {
      throw new UnprocessableEntityException(
        refusal('PAYMENT_MEANS_UNKNOWN', `${means} is not a means of payment.`),
      );
    }
    if ((await this.repo.meansSwitchedOff()).has(means)) {
      throw new UnprocessableEntityException(
        refusal(
          'PAYMENT_MEANS_SWITCHED_OFF',
          `This office has switched ${means} off.`,
        ),
      );
    }
    if (input.fromInsurer && means === 'post_dated_cheque') {
      throw new UnprocessableEntityException(
        refusal(
          'INSURER_CHEQUE_NOT_COLLECTED_YET',
          'Record it on the day the bank collects it, as a cheque.',
        ),
      );
    }
    const needs = PAYMENT_MEANS_NEEDS[means];
    if (
      needs.cheque &&
      !input.outgoing &&
      !input.chequeIsRecorded &&
      !input.fromInsurer
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CHEQUE_IS_NOT_MONEY_YET',
          'Record the cheque on the cheques screen; it becomes money when the bank collects it.',
        ),
      );
    }
    // A cheque the office writes is named by its own number.
    if (
      (needs.reference || (needs.cheque && input.outgoing)) &&
      !input.reference
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'PAYMENT_REFERENCE_NEEDED',
          `${means} is recorded with its reference.`,
        ),
      );
    }
    if (needs.party && !input.meansParty) {
      throw new UnprocessableEntityException(
        refusal(
          'PAYMENT_PARTY_NEEDED',
          `${means} is recorded with who stands behind it.`,
        ),
      );
    }
    return means;
  }

  // --- art. 16/ي/٨ -----------------------------------------------------------

  async barredKinds() {
    const [kinds, lines] = await Promise.all([
      this.repo.barredKinds(),
      this.repo.linesToChoose(),
    ]);
    const place = (k: BarredKindRow) =>
      k.letter === null ? LETTERS.length : LETTERS.indexOf(k.letter);
    return {
      kinds: [...kinds]
        .sort((a, b) => place(a) - place(b) || a.nameAr.localeCompare(b.nameAr))
        .map((k) => ({
          id: k.id,
          letter: k.letter,
          nameAr: k.nameAr,
          inForce: k.inForce,
          lines: k.lines.flatMap((l) => {
            const line = l.insuranceLine ?? l.officeInsuranceLine;
            return line
              ? [
                  {
                    id: line.id,
                    own: l.insuranceLine === null,
                    nameEn: line.nameEn,
                    nameAr: line.nameAr,
                  },
                ]
              : [];
          }),
        })),
      choices: [
        ...lines.shared.map((l) => ({ ...l, own: false })),
        ...lines.own.map((l) => ({ ...l, own: true })),
      ],
    };
  }

  async createBarredKind(dto: CreateBarredKindDto, actor: AuthenticatedUser) {
    await this.assertLines(dto);
    const { id } = await this.repo.createBarredKind({
      nameAr: dto.nameAr,
      lines: dto,
      changedByUserId: actor.id,
    });
    await this.recordKind('CREATE', id, dto, actor);
    return this.barredKinds();
  }

  async updateBarredKind(
    id: string,
    dto: UpdateBarredKindDto,
    actor: AuthenticatedUser,
  ) {
    const kind = await this.repo.findBarredKind(id);
    if (!kind) throw new NotFoundException('No such kind.');
    if (
      kind.letter !== null &&
      dto.nameAr !== undefined &&
      dto.nameAr !== kind.nameAr
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'BARRED_KIND_NAME_IS_THE_LAWS',
          'This name is the instrument’s own words and is not reworded.',
        ),
      );
    }
    await this.assertLines(
      dto,
      kind.lines.map((line) => line.insuranceLine?.id ?? null),
    );
    await this.repo.updateBarredKind(id, {
      nameAr: dto.nameAr,
      inForce: dto.inForce,
      lines: dto,
      changedByUserId: actor.id,
    });
    await this.recordKind('UPDATE', id, dto, actor);
    return this.barredKinds();
  }

  private async assertLines(
    lines: BarredLines,
    held: readonly (string | null)[] = [],
  ): Promise<void> {
    const named =
      new Set(lines.insuranceLineIds).size +
      new Set(lines.officeInsuranceLineIds).size;
    if ((await this.repo.countLines(lines)) !== named) {
      throw new NotFoundException('One of these lines does not exist.');
    }
    refuseStopped(await this.repo.stoppedLines(lines.insuranceLineIds), held);
  }

  private recordKind(
    action: 'CREATE' | 'UPDATE',
    id: string,
    dto: UpdateBarredKindDto,
    actor: AuthenticatedUser,
  ) {
    return this.audit.record({
      userId: actor.id,
      action,
      entityType: 'PremiumCollectionBarredKind',
      entityId: id,
      afterValue: {
        inForce: dto.inForce ?? true,
        insuranceLineIds: dto.insuranceLineIds,
        officeInsuranceLineIds: dto.officeInsuranceLineIds,
      },
    });
  }
}
