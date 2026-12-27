import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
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
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  customerToldCompanyOn?: string;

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
export class CoBrokerageConditionsDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(80)
  otherBrokerLicenseNumber?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  otherBrokerLicenseExpiresOn?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(1000)
  licenseMissingReason?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(1000)
  customerConsentMissingReason?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(1000)
  insurerConsentMissingReason?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(1000)
  agreementMissingReason?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(2000)
  duties?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(PERCENT)
  ourSharePercent?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(PERCENT)
  otherSharePercent?: string;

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
}

export class CompleteCoBrokerageDto extends CoBrokerageConditionsDto {}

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
