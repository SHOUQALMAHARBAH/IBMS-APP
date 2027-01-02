/**
 * MODULE 3 — the words for the customer file's fields.
 *
 * One map, read by the missing-fields panel, by the KYC refusal that names what is missing, and by
 * the forms' own labels, so a field cannot be called two things.
 */
import type { CustomerFileKind } from '@ibms/db/customer-entity-kind';
import type { TranslationKey } from '../i18n/translations';
import type { MissingFileField } from './customer-api';
import { fieldLabelOfKind } from './customer-kind';

type Translate = (
  key: TranslationKey,
  params?: Record<string, string | number>,
) => string;

export const FILE_FIELD_LABEL: Readonly<Record<string, TranslationKey>> = {
  dateOfBirth: 'customerFieldDateOfBirth',
  nationality: 'impFieldNationality',
  nationalId: 'customerFieldNationalId',
  passportNumber: 'm3PassportNumber',
  placeOfBirth: 'm3PlaceOfBirth',
  currentAddress: 'm3CurrentAddress',
  permanentAddress: 'm3PermanentAddress',
  registrationNumber: 'customerFieldRegistrationNumber',
  registeredAddress: 'customerFieldRegisteredAddress',
  natureOfBusiness: 'customerFieldNatureOfBusiness',
  legalForm: 'm3LegalForm',
  legalFormCode: 'm3LegalForm',
  capitalAmount: 'm3CapitalAmount',
  registrationDate: 'm3RegistrationDate',
  establishmentNationalNumber: 'm3EstablishmentNumber',
  seniorManagementNames: 'm3SeniorManagement',
  foundingInstrument: 'c2KindProof',
  registrationAuthority: 'c2KindRegisteredBy',
  fundingSources: 'c2KindFunding',
  authorizedSignatory: 'c2KindSignatory',
  entityDescription: 'c2KindWhatIsIt',
  FOUNDING_INSTRUMENT: 'c2KindPaperLaw',
  REGISTRATION_CERTIFICATE: 'c2KindPaperCertificate',
  SIGNATORY_AUTHORISATION: 'c2KindPaperSignatory',
  PROOF_OF_EXISTENCE: 'c2KindPaperProof',
  relationshipPurpose: 'm3RelationshipPurpose',
  country: 'm3Country',
  contactPhone: 'customerFieldContactPhone',
  contactEmail: 'customerFieldContactEmail',
  address: 'm3OwnerAddress',
};

/** The api's encoding: one `field` or `field@owner` a line. */
export function decodeMissingFields(encoded: string): MissingFileField[] {
  return encoded
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => {
      const at = line.indexOf('@');
      return at === -1
        ? { field: line, owner: null }
        : { field: line.slice(0, at), owner: line.slice(at + 1) };
    });
}

export function missingFieldsInWords(
  missing: readonly MissingFileField[],
  t: Translate,
  kind?: CustomerFileKind,
): string {
  return missing
    .map(({ field, owner }) => {
      // «العنوان للمالك …»: the owner is named by the sentence, so the word itself does not.
      const key =
        field === 'address'
          ? 'm3AddressWord'
          : FILE_FIELD_LABEL[field] &&
            fieldLabelOfKind(
              owner === null ? kind : undefined,
              field,
              FILE_FIELD_LABEL[field],
            );
      const word = key ? t(key) : field;
      return owner === null
        ? word
        : t('m3MissingOfOwner', { field: word, owner });
    })
    .join(t('m3ListSeparator'));
}
