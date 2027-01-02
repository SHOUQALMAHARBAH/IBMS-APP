import {
  deriveFieldKeys,
  type InsurerFormFieldView,
  type MapOfficeFormField,
} from './office-insurer-form-api';

/** One row of the builder. A list's choices are held as they are typed, a comma between each two. */
export type DraftFormField = Omit<
  MapOfficeFormField,
  'fieldKey' | 'displayOrder' | 'options'
> & { optionsText?: string };

export const blankDraftField = (): DraftFormField => ({
  labelAr: '',
  labelEn: '',
  dataType: 'TEXT',
});

/** Arabic and Latin commas both separate: an Arabic keyboard types «،». */
export function splitOptions(text: string | undefined): string[] {
  return (text ?? '')
    .split(/[,،]/)
    .map((option) => option.trim())
    .filter((option) => option !== '');
}

/** The rows that carry a name, in their order, with the keys and the order the server asks for. */
export function fieldsOfDraft(
  draft: readonly DraftFormField[],
): MapOfficeFormField[] {
  const named = draft.filter(
    (f) => (f.labelAr ?? '').trim() !== '' || (f.labelEn ?? '').trim() !== '',
  );
  const keys = deriveFieldKeys(named);
  return named.map((f, index) => ({
    fieldKey: keys[index] ?? `field_${index + 1}`,
    labelEn: f.labelEn?.trim() || undefined,
    labelAr: f.labelAr?.trim() || undefined,
    dataType: f.dataType,
    ...(f.isRequired === undefined ? {} : { isRequired: f.isRequired }),
    options: f.dataType === 'ENUM' ? splitOptions(f.optionsText) : undefined,
    displayOrder: index,
  }));
}

/** A version's fields as rows to begin the next version from. */
export function draftOfFields(
  fields: readonly InsurerFormFieldView[],
): DraftFormField[] {
  return fields.map((f) => ({
    labelAr: f.labelAr ?? '',
    labelEn: f.labelEn ?? '',
    dataType: f.dataType,
    isRequired: f.isRequired,
    optionsText: f.options.join('، '),
  }));
}
