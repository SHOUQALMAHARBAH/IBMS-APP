import { UnprocessableEntityException } from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';

export const vendorIsTerminated = () =>
  new UnprocessableEntityException(
    refusal(
      'VENDOR_RELATIONSHIP_HAS_ENDED',
      'The relationship with this vendor has ended: no new work is recorded on it.',
    ),
  );
