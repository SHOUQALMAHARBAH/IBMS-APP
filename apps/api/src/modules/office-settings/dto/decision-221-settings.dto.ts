import { IsBoolean, IsInt, Max, Min } from 'class-validator';
import {
  COVER_NOTE_ALERT_HOURS_MAX,
  COVER_NOTE_ALERT_HOURS_MIN,
} from '../../placement-follow-up/placement-follow-up.config';

/** Owner decision 221 ruling 1 — the commission on the customer's paper: on, or off. */
export class SetShowCommissionOnCustomerPaperDto {
  @IsBoolean()
  show!: boolean;
}

/**
 * Owner decision 221 ruling 2 — hours before a cover note's end. The bounds are the database's own
 * CHECK (`Organization_coverNoteAlertHours_range`), declared once in the follow-up config.
 */
export class SetCoverNoteAlertHoursDto {
  @IsInt()
  @Min(COVER_NOTE_ALERT_HOURS_MIN)
  @Max(COVER_NOTE_ALERT_HOURS_MAX)
  hours!: number;
}
