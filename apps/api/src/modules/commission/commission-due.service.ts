import { Injectable } from '@nestjs/common';
import { InsurerAgreementRepository } from '../../repositories/insurer-agreement.repository';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import type { WorkingCalendar } from '../calendar/working-calendar.config';
import { WorkingCalendarService } from '../calendar/working-calendar.service';
import {
  COMMISSION_FROM_INSURER,
  commissionDue,
  FREE_LOOK_LIFE_ANNUITY,
  LIFE_ANNUITY_LINE_CODE,
  type CommissionDue,
} from './commission-due.config';

export interface DueLine {
  id: string;
  insurerId: string;
  occurredOn: Date;
  /** The catalogue's code of the policy's line, or null for a line of the office's own. */
  lineCode: string | null;
  /** The day the contract was concluded: the free look of a life annuity is counted from it. */
  concludedOn: Date | null;
}
export interface DueWithItsSource extends CommissionDue {
  lawWorkingDays: number | null;
  agreedDays: number | null;
  freeLookDays: number | null;
  /** The instrument the free look is read from, as the register names it. */
  freeLookSource: LegalSource | null;
}
export interface LegalSource {
  instrument: string | null;
  article: string | null;
}
interface Figure extends LegalSource {
  value: number | null;
}

/**
 * MODULE 9 item 3 — when the insurer owes each line. ⛔ No figure is typed here: the seven working days and the
 * ten days of the free look are rows of the legal-values register, counted on the INSURER's calendar.
 */
@Injectable()
export class CommissionDueService {
  constructor(
    private readonly legalValues: LegalValueRepository,
    private readonly calendars: WorkingCalendarService,
    private readonly agreements: InsurerAgreementRepository,
  ) {}

  /** Each day, insurer and month is asked about once, however many lines there are. */
  async of(lines: readonly DueLine[]): Promise<Map<string, DueWithItsSource>> {
    const figures = new Map<string, Promise<Figure>>();
    const figure = (code: string, day: Date) => {
      const key = `${code}|${day.getTime()}`;
      const known = figures.get(key);
      if (known) return known;
      const read = this.legalValues.findInForce(code, day).then((row) => ({
        value: row?.numericValue?.toNumber() ?? null,
        instrument: row?.sourceInstrument ?? null,
        article: row?.sourceArticle ?? null,
      }));
      figures.set(key, read);
      return read;
    };
    const calendars = new Map<string, Promise<WorkingCalendar>>();
    const calendarOf = (insurerId: string, day: Date) => {
      const key = `${insurerId}|${day.toISOString().slice(0, 7)}`;
      const known = calendars.get(key);
      if (known) return known;
      const read = this.calendars.forCounterparty(insurerId, day);
      calendars.set(key, read);
      return read;
    };
    const agreed = new Map<string, Promise<number | null>>();
    const agreedOf = (insurerId: string) => {
      const known = agreed.get(insurerId);
      if (known) return known;
      const read = this.agreements
        .findInForce(insurerId)
        .then((row) => row?.commissionPaymentDays ?? null);
      agreed.set(insurerId, read);
      return read;
    };

    const out = new Map<string, DueWithItsSource>();
    for (const l of lines) {
      const annuity = l.lineCode === LIFE_ANNUITY_LINE_CODE;
      const from = l.concludedOn ?? l.occurredOn;
      const freeLook = annuity
        ? await figure(FREE_LOOK_LIFE_ANNUITY, from)
        : null;
      const freeLookDays = freeLook?.value ?? null;
      const { value: lawWorkingDays } = await figure(
        COMMISSION_FROM_INSURER,
        l.occurredOn,
      );
      const agreedDays = await agreedOf(l.insurerId);
      out.set(l.id, {
        ...commissionDue({
          occurredOn: l.occurredOn,
          freeLook: annuity ? { concludedOn: from, days: freeLookDays } : null,
          lawWorkingDays,
          agreedDays,
          calendar: await calendarOf(l.insurerId, l.occurredOn),
        }),
        lawWorkingDays,
        agreedDays,
        freeLookDays,
        freeLookSource:
          freeLook === null || freeLook.value === null
            ? null
            : { instrument: freeLook.instrument, article: freeLook.article },
      });
    }
    return out;
  }
}
