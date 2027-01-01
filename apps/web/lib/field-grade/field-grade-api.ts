import { apiFetchBlob, apiGet } from '../auth/api-client';
import type { TranslationKey } from '../i18n/translations';

export const GRADES = [
  'PUBLIC',
  'INTERNAL',
  'CONFIDENTIAL',
  'HIGHLY_CONFIDENTIAL',
] as const;
export type Grade = (typeof GRADES)[number];

export const GRADE_LABEL: Readonly<Record<Grade, TranslationKey>> = {
  PUBLIC: 'dataClassPublic',
  INTERNAL: 'dataClassInternal',
  CONFIDENTIAL: 'dataClassConfidential',
  HIGHLY_CONFIDENTIAL: 'dataClassHighlyConfidential',
};

export interface GradedField {
  id: string;
  source: 'SYSTEM' | 'FORM';
  of: string;
  ofAr: string;
  ofEn: string;
  nameAr: string;
  nameEn: string;
  grade: Grade;
}
export interface FieldGrades {
  items: GradedField[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<'ALL' | Grade, number>;
  choices: {
    of: string;
    source: GradedField['source'];
    nameAr: string;
    nameEn: string;
  }[];
}
export interface FieldGradeFilter {
  q?: string;
  grade?: Grade;
  of?: string;
}

const asked = (filter: FieldGradeFilter, page?: number): string => {
  const params = new URLSearchParams();
  if (filter.q) params.set('q', filter.q);
  if (filter.grade) params.set('grade', filter.grade);
  if (filter.of) params.set('of', filter.of);
  if (page) params.set('page', String(page));
  const text = params.toString();
  return text ? `?${text}` : '';
};

export const listFieldGrades = (
  filter: FieldGradeFilter,
  page: number,
): Promise<FieldGrades> => apiGet(`/field-grades${asked(filter, page)}`);

export const downloadFieldGrades = (filter: FieldGradeFilter): Promise<Blob> =>
  apiFetchBlob(`/field-grades/file${asked(filter)}`);
