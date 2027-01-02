import { apiGet, apiPost } from '../auth/api-client';
import type {
  InsurerFormFieldView,
  MapOfficeFormField,
  OfficeFormLineView,
} from './office-insurer-form-api';

/** One version of an insurance company's general form for one line: every office reads it. */
export interface GeneralInsurerForm {
  id: string;
  insurerMasterId: string;
  insuranceLine: OfficeFormLineView;
  version: number;
  sourceDocumentRef: string | null;
  createdAt: string;
  retiredAt: string | null;
  fields: InsurerFormFieldView[];
}

/** The general form of one line: the version in use, if one is, and every version before it. */
export interface GeneralFormOfLine {
  line: OfficeFormLineView;
  current: GeneralInsurerForm | null;
  /** Newest first. */
  versions: GeneralInsurerForm[];
}

export function listGeneralForms(
  insurerMasterId: string,
): Promise<GeneralInsurerForm[]> {
  return apiGet(
    `/insurer-masters/${encodeURIComponent(insurerMasterId)}/form-templates`,
  );
}

/** The version a new request would take, or nothing. */
export function currentGeneralForm(
  insurerMasterId: string,
  insuranceLineId: string,
): Promise<GeneralInsurerForm | null> {
  return apiGet(
    `/insurer-masters/${encodeURIComponent(insurerMasterId)}/form-templates/current?insuranceLineId=${encodeURIComponent(insuranceLineId)}`,
  );
}

export function saveGeneralForm(
  insurerMasterId: string,
  body: {
    insuranceLineId: string;
    sourceDocumentRef?: string;
    fields: MapOfficeFormField[];
  },
): Promise<GeneralInsurerForm> {
  return apiPost(
    `/insurer-masters/${encodeURIComponent(insurerMasterId)}/form-templates`,
    body,
  );
}

/** No new request takes the line's form from now on; a request that already holds it keeps it. */
export function retireGeneralForm(
  insurerMasterId: string,
  insuranceLineId: string,
): Promise<GeneralInsurerForm> {
  return apiPost(
    `/insurer-masters/${encodeURIComponent(insurerMasterId)}/form-templates/retire`,
    { insuranceLineId },
  );
}

/** The versions gathered by line, in the order the lines came. */
export function formsByLine(
  forms: readonly GeneralInsurerForm[],
): GeneralFormOfLine[] {
  const lines = new Map<string, GeneralInsurerForm[]>();
  for (const form of forms) {
    const held = lines.get(form.insuranceLine.id);
    if (held === undefined) lines.set(form.insuranceLine.id, [form]);
    else held.push(form);
  }
  return [...lines.values()].map((held) => {
    const versions = [...held].sort((a, b) => b.version - a.version);
    return {
      line: versions[0].insuranceLine,
      current: versions.find((form) => form.retiredAt === null) ?? null,
      versions,
    };
  });
}
