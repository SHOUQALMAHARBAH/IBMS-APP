import { Injectable } from '@nestjs/common';
import type { DataClassification } from '@ibms/db';
import { PIPELINE_PAGE_SIZE, pageWindow } from '../../common/pagination';
import {
  buildPlainWorkbook,
  XLSX_CONTENT_TYPE,
} from '../../common/plain-workbook';
import {
  OfficeFormGradeRepository,
  type GradedForm,
} from '../../repositories/office-form-grade.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import { PermissionsService } from '../rbac/services/permissions.service';
import { GRADES } from '../office-form/field-grade.config';
import type { FieldGradeFilterDto, FieldGradeQueryDto } from './dto';
import { foldForSearch } from './fold';
import { systemFields } from './system-fields';

export interface GradedField {
  id: string;
  source: 'SYSTEM' | 'FORM';
  /** The record's own name in the system, or the form's id. */
  of: string;
  ofAr: string;
  ofEn: string;
  nameAr: string;
  nameEn: string;
  grade: DataClassification;
}

const GRADE_AR: Readonly<Record<DataClassification, string>> = {
  PUBLIC: 'عام',
  INTERNAL: 'داخلي',
  CONFIDENTIAL: 'سرّي',
  HIGHLY_CONFIDENTIAL: 'سرّي جداً',
};
const HELD = '✓';

function fieldsOfForm(version: GradedForm): GradedField[] {
  const tables = new Map(
    version.items
      .filter((i) => i.kind === 'GROUP')
      .map((i) => [i.key, i.label]),
  );
  return version.items.flatMap((item) => {
    if (item.grade === null) return [];
    const table = item.groupKey === null ? null : tables.get(item.groupKey);
    const name = table ? `${table}: ${item.label}` : item.label;
    return [
      {
        id: item.id,
        source: 'FORM' as const,
        of: version.form.id,
        ofAr: version.form.name,
        ofEn: version.form.name,
        nameAr: name,
        nameEn: name,
        grade: item.grade,
      },
    ];
  });
}

/** OWNER DECISION 252/6 — every field of the system and of the office's forms, and the grade it holds. */
@Injectable()
export class FieldGradeService {
  constructor(
    private readonly forms: OfficeFormGradeRepository,
    private readonly permissions: PermissionsService,
  ) {}

  private async all(actor: AuthenticatedUser): Promise<GradedField[]> {
    const [versions, held] = await Promise.all([
      this.forms.activeForms(),
      this.permissions.getCodesForRoles(actor.roleIds),
    ]);
    const system = systemFields()
      .filter((f) => f.readBy === null || held.has(f.readBy))
      .map((f) => ({
        id: `${f.record}.${f.field}`,
        source: 'SYSTEM' as const,
        of: f.record,
        ofAr: f.recordAr,
        ofEn: f.recordEn,
        nameAr: f.nameAr,
        nameEn: f.nameEn,
        grade: f.grade,
      }))
      .sort((a, b) => a.ofAr.localeCompare(b.ofAr, 'ar'));
    return [...versions.flatMap(fieldsOfForm), ...system];
  }

  private static matching(
    rows: GradedField[],
    { q, of }: FieldGradeFilterDto,
  ): GradedField[] {
    const words = q ? foldForSearch(q) : '';
    return rows.filter(
      (row) =>
        (!of || row.of === of) &&
        (!words ||
          [row.nameAr, row.nameEn, row.ofAr, row.ofEn].some((text) =>
            foldForSearch(text).includes(words),
          )),
    );
  }

  async list(query: FieldGradeQueryDto, actor: AuthenticatedUser) {
    const rows = await this.all(actor);
    const found = FieldGradeService.matching(rows, query);
    const shown = query.grade
      ? found.filter((row) => row.grade === query.grade)
      : found;
    const { skip, take, page, pageSize } = pageWindow(
      query.page,
      PIPELINE_PAGE_SIZE,
    );
    const choices = new Map(
      rows.map((r) => [
        r.of,
        { of: r.of, source: r.source, nameAr: r.ofAr, nameEn: r.ofEn },
      ]),
    );
    return {
      items: shown.slice(skip, skip + take),
      total: shown.length,
      page,
      pageSize,
      counts: {
        ALL: found.length,
        ...Object.fromEntries(
          GRADES.map((g) => [g, found.filter((r) => r.grade === g).length]),
        ),
      },
      choices: [...choices.values()],
    };
  }

  async file(query: FieldGradeFilterDto, actor: AuthenticatedUser) {
    const rows = FieldGradeService.matching(
      await this.all(actor),
      query,
    ).filter((row) => !query.grade || row.grade === query.grade);
    return {
      contentType: XLSX_CONTENT_TYPE,
      fileName: 'درجات سرّية الخانات.xlsx',
      bytes: buildPlainWorkbook([
        {
          name: 'درجات سرّية الخانات',
          header: [
            'السجل أو النموذج',
            'الخانة',
            ...GRADES.map((g) => GRADE_AR[g]),
          ],
          widths: [34, 46, 10, 10, 10, 12],
          rows: rows.map((row) => [
            row.ofAr,
            row.nameAr,
            ...GRADES.map((g) => (g === row.grade ? HELD : '')),
          ]),
        },
      ]),
    };
  }
}
