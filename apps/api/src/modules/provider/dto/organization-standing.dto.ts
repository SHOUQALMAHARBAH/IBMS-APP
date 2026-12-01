import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

import { ORGANIZATION_STANDING_REASON_MIN_LENGTH } from '../organization-standing.config';

/**
 * 🔴 OWNER DECISION 168 — «بسبب مكتوب»: a deactivation or reactivation carries a written reason.
 *
 * ONE FIELD, and that is the whole act. There is no «notify them» flag, no effective date and no
 * cascade option: each would be a decision nobody has taken, and an unused field on a DTO is a
 * promise the route does not keep.
 *
 * ⚠️ THE TEN-CHARACTER FLOOR IS `ORGANIZATION_STANDING_REASON_MIN_LENGTH`, read from the config
 * rather than written here — decision 129 section 5's number, the same one the duty-segregation
 * declaration and the screening clearance enforce. One number, stated once.
 *
 * ⛔ And `@IsString()` with no `@IsIn`: the reason is the operator's own words about an
 * organization. A closed list would be the system deciding why an office left the platform.
 */
export class OrganizationStandingDto {
  @ApiProperty({
    description:
      'Why this organization is being deactivated or reactivated. Recorded on the audit trail as given.',
    minLength: ORGANIZATION_STANDING_REASON_MIN_LENGTH,
    maxLength: 2000,
  })
  @IsString()
  @Length(ORGANIZATION_STANDING_REASON_MIN_LENGTH, 2000)
  reason!: string;
}
