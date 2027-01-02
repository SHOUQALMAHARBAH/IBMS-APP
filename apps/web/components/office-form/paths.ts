import type { NewForm } from '../../lib/office-form/office-form-api';

export const formPath = (formId: string): string => `/settings/forms/${formId}`;
export const versionPath = ({ formId, versionId }: NewForm): string =>
  `${formPath(formId)}/versions/${versionId}`;
/** Where this form is used, with the form itself already in hand. */
export const tiePath = (form: { id: string; purpose: string }): string =>
  `/settings/forms?tab=${form.purpose === 'OPERATION' ? 'operations' : 'uses'}&form=${form.id}`;
