/**
 * What a customer is, in the words the screens use (request 185): a person, a company, a government
 * body, a non-profit or another entity. What each is asked for is `@ibms/db/customer-entity-kind`,
 * the same file the api refuses by.
 */
import {
  ENTITY_KIND_RULES,
  fileKindOf,
  type CustomerEntityKindCode,
  type CustomerFileKind,
  type CustomerSegment,
} from '@ibms/db/customer-entity-kind';
import { ENUM_LABEL } from '../i18n/enum-labels';
import type { TranslationKey } from '../i18n/translations';
import type { CustomerPaperKind } from './customer-api';

interface KindColumns {
  customerType: string;
  entityKind?: string | null;
}

/** The groups of the reports «by kind of customer»; a company keeps the key its group always had. */
export const CUSTOMER_SEGMENT_LABEL: Readonly<
  Record<CustomerSegment, TranslationKey>
> = {
  INDIVIDUAL: 'customerTypeIndividual',
  CORPORATE: 'customerTypeCorporate',
  GOVERNMENT: 'c2KindGovernment',
  NON_PROFIT: 'c2KindNonProfit',
  OTHER: 'c2KindOther',
};

/** The label of a customer's kind. */
export function customerKindLabel(customer: KindColumns): TranslationKey {
  return fileKindLabel(fileKindOf(customer));
}

/** The same from a kind alone, where no customer stands behind it yet. */
export function fileKindLabel(kind: CustomerFileKind): TranslationKey {
  return kind === 'INDIVIDUAL'
    ? ENUM_LABEL.CustomerType.INDIVIDUAL
    : ENUM_LABEL.CustomerEntityKind[kind];
}

/** The fields whose name changes with the kind; the others keep the one they always had. */
const LABEL_OF_KIND: Readonly<
  Partial<
    Record<CustomerEntityKindCode, Readonly<Record<string, TranslationKey>>>
  >
> = {
  GOVERNMENT: {
    natureOfBusiness: 'c2KindWork',
    foundingInstrument: 'c2KindFoundingLaw',
    FOUNDING_INSTRUMENT: 'c2KindPaperLaw',
  },
  NON_PROFIT: {
    registrationNumber: 'c2KindRegistrationNumber',
    registrationDate: 'c2KindRegistrationDate',
    natureOfBusiness: 'c2KindPurposes',
    seniorManagementNames: 'c2KindFounders',
  },
  OTHER: {
    registrationNumber: 'c2KindRegistrationNumber',
    natureOfBusiness: 'c2KindWork',
  },
};

/** What this kind calls the field, or `usual` where it has no name of its own. */
export function fieldLabelOfKind(
  kind: CustomerFileKind | undefined,
  field: string,
  usual: TranslationKey,
): TranslationKey {
  if (kind === undefined || kind === 'INDIVIDUAL') return usual;
  return LABEL_OF_KIND[kind]?.[field] ?? usual;
}

const ALWAYS: readonly CustomerPaperKind[] = ['IDENTITY_CARD', 'PASSPORT'];

/** The papers a file of this kind may hold, in the order the list offers them. */
export function paperKindsOf(
  customer: KindColumns | null,
): readonly CustomerPaperKind[] {
  const kind = customer === null ? 'COMPANY' : fileKindOf(customer);
  if (kind === 'INDIVIDUAL' || kind === 'COMPANY') {
    return [...ALWAYS, 'COMMERCIAL_REGISTER', 'OTHER'];
  }
  return [...ALWAYS, ...ENTITY_KIND_RULES[kind].papers, 'OTHER'];
}
