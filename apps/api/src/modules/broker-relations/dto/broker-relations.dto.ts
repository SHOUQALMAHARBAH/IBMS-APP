import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { emptyStringToUndefined } from '../../../common/dto.util';

/**
 * The shape the database accepts for an id. ⛔ Not `@IsUUID()`: that also checks the VERSION
 * digit, which a fixed seed id does not carry, so it refuses a record the picker just offered.
 */
const ID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** One or more ids separated by commas — a multipart form carries a list as one text field. */
const ID_LIST_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(,[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})*$/i;
const PERCENT = /^\d{1,3}(\.\d{1,2})?$/;

export class ByCustomerOptionalQuery {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(ID_SHAPE)
  customerId?: string;
}

/**
 * MODULE 13 LEFTOVER 4 — a list is SEARCHED and PAGED on the server, the way `/policies` is
 * (`ListPoliciesQueryDto`): the search is the customer's name, pages are counted from ZERO, and
 * the answer carries `{ items, total, page, pageSize }`.
 */
export class BrokerListQuery extends ByCustomerOptionalQuery {
  /** Matched against the customer's name, case-insensitively. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @Length(1, 200)
  search?: string;

  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  page?: number;

  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  pageSize?: number;
}

export const BROKER_MOVE_TABS = [
  'arrivals',
  'held',
  'departures',
  'appointments',
] as const;
export type BrokerMoveTab = (typeof BROKER_MOVE_TABS)[number];

export class BrokerMovesQuery extends BrokerListQuery {
  /** Which of the four lists this page is of. The counts of all four come with every answer. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(BROKER_MOVE_TABS)
  tab?: BrokerMoveTab;
}

export const CO_BROKERAGE_TABS = ['incomplete', 'complete'] as const;
export type CoBrokerageTab = (typeof CO_BROKERAGE_TABS)[number];

export class CoBrokerageListQuery extends BrokerListQuery {
  /** Absent: every agreement. Otherwise the ones still missing a condition, or the ones not. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(CO_BROKERAGE_TABS)
  tab?: CoBrokerageTab;
}

export const WIND_DOWN_TABS = ['open', 'arranged'] as const;
export type WindDownTab = (typeof WIND_DOWN_TABS)[number];

export class WindDownListQuery {
  /** Absent: every contract. Otherwise the ones something is still owed for, or the ones not. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(WIND_DOWN_TABS)
  tab?: WindDownTab;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @Length(1, 200)
  search?: string;

  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  page?: number;

  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  pageSize?: number;
}

export class RecordArrivalDto {
  @Matches(ID_SHAPE)
  customerId!: string;

  @Matches(ID_SHAPE)
  insurerId!: string;

  @Matches(ID_LIST_SHAPE)
  lineIds!: string;

  @IsISO8601({ strict: true })
  authorizationSignedOn!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  customerToldCompanyOn?: string;

  /**
   * What the uploaded paper IS. Left as free text on purpose: the service answers any kind but
   * the customer's own signed authorization with the refusal that names why, rather than a
   * validation list that only says «must be one of».
   */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(80)
  authorizationKind?: string;
}

export class RecordArrivalCompanyDto {
  /** `null` clears the date (decision 235/11); not sent, it stays as it is. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  customerToldCompanyOn?: string | null;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(['ACCEPTED', 'REFUSED'])
  companyAnswer?: 'ACCEPTED' | 'REFUSED';

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  companyAnsweredOn?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(1000)
  companyAnswerNote?: string;
}

export class RecordHeldPolicyDto {
  @Matches(ID_SHAPE)
  customerId!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(ID_SHAPE)
  arrivalId?: string;

  @Matches(ID_SHAPE)
  insurerId!: string;

  @Matches(ID_SHAPE)
  lineId!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(80)
  policyNumber?: string;

  @IsISO8601({ strict: true })
  endsOn!: string;
}

export class RecordDepartureDto {
  @Matches(ID_SHAPE)
  customerId!: string;

  @Matches(ID_LIST_SHAPE)
  lineIds!: string;

  @IsISO8601({ strict: true })
  leftOn!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class RecordAppointmentDto {
  @Matches(ID_SHAPE)
  customerId!: string;

  @Matches(ID_LIST_SHAPE)
  lineIds!: string;

  @IsISO8601({ strict: true })
  signedOn!: string;

  @IsISO8601({ strict: true })
  validFrom!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  validTo?: string;
}

/** The fields of a co-brokerage agreement that may be written at recording or completed later. */
/**
 * ⚠️ `null` IS A VALUE HERE (owner decision 235, question 11): on an edit it means «the reader
 * emptied this box», and the field is stored empty. `@IsOptional()` lets it through; a field
 * that is not sent at all keeps what the record holds. An empty string is still «not sent».
 */
export class CoBrokerageConditionsDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(80)
  otherBrokerLicenseNumber?: string | null;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  otherBrokerLicenseExpiresOn?: string | null;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(1000)
  licenseMissingReason?: string | null;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(1000)
  customerConsentMissingReason?: string | null;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(1000)
  insurerConsentMissingReason?: string | null;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(1000)
  agreementMissingReason?: string | null;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(2000)
  duties?: string | null;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(PERCENT)
  ourSharePercent?: string | null;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(PERCENT)
  otherSharePercent?: string | null;

  /** The day written on the signed agreement (module 13 part 2). */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'signedOn must be a calendar date, YYYY-MM-DD',
  })
  signedOn?: string | null;

  /**
   * ⛔ Never accepted. One broker registration number is fixed on a policy schedule; a second is
   * refused by name (module paper §٤.٥). The field exists so the refusal can say why — the
   * screen offers no such box.
   */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(80)
  secondBrokerNumberOnSchedule?: string;

  /** A paper uploaded beforehand through the agreement's own upload route. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(ID_SHAPE)
  customerConsentDocumentId?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(ID_SHAPE)
  insurerConsentDocumentId?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(ID_SHAPE)
  agreementDocumentId?: string;
}

/** A paper is uploaded for a customer, so that one nobody attached can still be told about by name. */
export class UploadCoBrokeragePaperDto {
  @Matches(ID_SHAPE)
  customerId!: string;
}

export class RecordCoBrokerageDto extends CoBrokerageConditionsDto {
  @Matches(ID_SHAPE)
  customerId!: string;

  @Matches(ID_SHAPE)
  insurerId!: string;

  @IsString()
  @MaxLength(300)
  subject!: string;

  @IsString()
  @MaxLength(200)
  otherBrokerName!: string;

  /** A partner this office has named before. Without it he is found by his licence number, or is new. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(ID_SHAPE)
  partnerId?: string;
}

export class CompleteCoBrokerageDto extends CoBrokerageConditionsDto {
  /**
   * The `updatedAt` of the agreement AS THE EDITOR OPENED IT. Required: the save is written only
   * while the record still carries it, so a second person saving over the first is told the
   * record changed instead of overwriting it in silence.
   */
  @IsISO8601({ strict: true })
  expectedUpdatedAt!: string;
}

export class RecordWindDownArrangementDto {
  @IsIn(['OTHER_LICENSED_BROKER', 'INSURER'])
  kind!: 'OTHER_LICENSED_BROKER' | 'INSURER';

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(200)
  otherBrokerName?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(80)
  otherBrokerLicenseNumber?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  insurerToldOn?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(1000)
  note?: string;
}
