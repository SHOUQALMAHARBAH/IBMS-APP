import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsUUID, Length } from 'class-validator';

/**
 * The two halves of «which of this customer's records of this type» — owner decision 199 ruling 2,
 * item 12.
 *
 * ⚠️ `entityType` IS A PLAIN STRING AND NOT AN ENUM, which is a measurement rather than laziness:
 * `AuditLogEntry.entityType` is a bare `String` in the schema and that screen's own comment
 * records the set as OPEN. A closed union here would refuse a type the audit log itself can hold,
 * which is the chooser being narrower than the thing it is choosing for.
 *
 * ⛔ And an unknown type is answered with an EMPTY LIST rather than a 400 — see the service.
 */
export class RecordChoicesQueryDto {
  @ApiProperty({ example: 'Policy' })
  @IsString()
  @Length(1, 100)
  entityType!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  customerId!: string;
}
