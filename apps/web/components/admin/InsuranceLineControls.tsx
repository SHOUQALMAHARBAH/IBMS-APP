'use client';

/**
 * THE THREE CONTROL GROUPS `/settings/insurance-lines` CARRIES — the create form, the row's two
 * name boxes and its category select while it is being corrected, and the row's own acts.
 *
 * ## ⚠️ WHY THEY ARE COMPONENTS
 *
 * The screen moved onto `ListPage` in message 70 §5, and `Pipeline` takes a row's cells and its
 * action as VALUES — so an editing row's two inputs and a select, each with its own `onChange`
 * closure, would be forty lines of markup inside an object literal. That is where every private
 * helper this message deleted began.
 *
 * ## ⛔ AND THE STATE STAYS IN THE PAGE
 *
 * All three read `draft`/`edit` and none of them owns one. The page needs the draft to decide
 * whether the add button is enabled and whether the row has changes; state lifted here would have
 * to be lifted straight back out.
 */

import type { Dispatch, SetStateAction } from 'react';
import { Button } from '../ui/Button';
import { Field, Select, TextInput } from '../ui/Field';
import { Form } from '../ui/Form';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  lineEditHasChanges,
  type InsuranceLine,
} from '../../lib/insurer/insurance-line-api';
import { lineEditStackStyle, lineHintStyle } from './insurance-line.styles';

/**
 * The three fields all three controls share.
 *
 * ⚠️ DECLARED HERE AND EXPORTED, because the page's own `Draft` type was a local alias nothing
 * outside the file could name — so a component taking one had no type to take.
 */
export type InsuranceLineDraft = {
  nameEn: string;
  nameAr: string;
  category: 'GENERAL' | 'LIFE';
};

/** Both categories, in one place, because three controls offer the identical pair. */
function CategoryOptions() {
  const { t } = useLanguage();
  return (
    <>
      <option value="GENERAL">
        {t(ENUM_LABEL.InsuranceLineCategory.GENERAL)}
      </option>
      <option value="LIFE">{t(ENUM_LABEL.InsuranceLineCategory.LIFE)}</option>
    </>
  );
}

/**
 * The create form, in the list's side panel.
 *
 * ⚠️ `Form` AND NOT A BARE FLEX ROW OF `<label>`s, which is what this was. Neither name carried
 * `required` — the enabling was done by `lineNamesAreValid` on the button — so a reader could not
 * be told WHICH name was missing, only that the button would not press. ⟶ Both are required now
 * and the sentence names the field; ⛔ the button's own guard STAYS, because it also refuses a name
 * that is whitespace only, which `required` does not.
 */
export function NewInsuranceLineForm({
  draft,
  onDraft,
  busy,
  onSubmit,
}: {
  draft: InsuranceLineDraft;
  onDraft: Dispatch<SetStateAction<InsuranceLineDraft>>;
  busy: boolean;
  onSubmit: () => void;
}) {
  const { t } = useLanguage();
  return (
    <Form
      labels={{
        nameEn: t('lineAdminNameEn'),
        nameAr: t('lineAdminNameAr'),
        category: t('lineAdminCategory'),
      }}
      onValidSubmit={onSubmit}
      data-testid="line-add-form"
    >
      {/*
       * ⚠️ THE ARABIC NAME IS SECOND HERE AND THAT IS DELIBERATE, unlike the privacy notice. Both
       * names are mandatory on this screen (`lineAdminBothNamesNote` says so below), so there is
       * no «the one that must exist» to put first — and the column in the table reads English
       * then Arabic, so a form in the other order would ask for them in one order and show them
       * in another.
       */}
      <Field label={t('lineAdminNameEn')} name="nameEn">
        {(fieldProps) => (
          <TextInput
            {...fieldProps}
            name="nameEn"
            data-testid="line-name-en"
            value={draft.nameEn}
            onChange={(e) => onDraft((d) => ({ ...d, nameEn: e.target.value }))}
            required
          />
        )}
      </Field>
      <Field label={t('lineAdminNameAr')} name="nameAr">
        {(fieldProps) => (
          <TextInput
            {...fieldProps}
            name="nameAr"
            dir="rtl"
            data-testid="line-name-ar"
            value={draft.nameAr}
            onChange={(e) => onDraft((d) => ({ ...d, nameAr: e.target.value }))}
            required
          />
        )}
      </Field>
      <Field label={t('lineAdminCategory')} name="category">
        {(fieldProps) => (
          <Select
            {...fieldProps}
            name="category"
            data-testid="line-category"
            value={draft.category}
            onChange={(e) =>
              onDraft((d) => ({
                ...d,
                category: e.target.value as 'GENERAL' | 'LIFE',
              }))
            }
          >
            <CategoryOptions />
          </Select>
        )}
      </Field>
      {/*
        🔴 WALK 2 ROW 14 — AND THIS ONE WAS REFUSING WHAT THE FORM ALREADY COVERED.
        Both name boxes are `Field`s carrying `required` inside a `Form`, so an empty one earns
        «{الخانة} مطلوبة.» under it with focus moved there — and the button's own
        `!lineNamesAreValid(draft)` got in FIRST, leaving a reader pressing an inert control with
        the mechanism that would have answered them sitting one line away. ⟶ The predicate goes;
        the constraint stays where it is declared.
      */}
      <Button
        type="submit"
        variant="primary"
        loading={busy}
        data-testid="line-add-save"
      >
        {t('lineAdminAdd')}
      </Button>
      <p style={lineHintStyle}>{t('lineAdminBothNamesNote')}</p>
      <p style={lineHintStyle}>{t('lineAdminNoCodeNote')}</p>
    </Form>
  );
}

/** The two name boxes and the category select, in place, while a row is being corrected. */
export function LineEditFields({
  line,
  edit,
  onEdit,
}: {
  line: InsuranceLine;
  edit: InsuranceLineDraft;
  onEdit: Dispatch<SetStateAction<InsuranceLineDraft>>;
}) {
  const { t } = useLanguage();
  return (
    <span style={lineEditStackStyle}>
      {/*
       * ⚠️ `aria-label` AND NOT `Field`, which is right INSIDE a table cell: a `Field` draws a
       * visible label, and this cell already sits under the column heading that names it — so a
       * label here would be the same word twice in one row (decision 153 ruling 1).
       */}
      <TextInput
        aria-label={t('lineAdminNameEn')}
        data-testid={`line-edit-en-${line.id}`}
        value={edit.nameEn}
        onChange={(e) => onEdit((d) => ({ ...d, nameEn: e.target.value }))}
      />
      <TextInput
        aria-label={t('lineAdminNameAr')}
        dir="rtl"
        data-testid={`line-edit-ar-${line.id}`}
        value={edit.nameAr}
        onChange={(e) => onEdit((d) => ({ ...d, nameAr: e.target.value }))}
      />
      <Select
        aria-label={t('lineAdminCategory')}
        data-testid={`line-edit-category-${line.id}`}
        value={edit.category}
        onChange={(e) =>
          onEdit((d) => ({
            ...d,
            category: e.target.value as 'GENERAL' | 'LIFE',
          }))
        }
      >
        <CategoryOptions />
      </Select>
    </span>
  );
}

/**
 * The row's acts: correct it, or save/cancel while correcting.
 *
 * ⛔ A STANDARD LINE IS LOCKED AND SAYS SO. That is the whole distinction this screen draws — an
 * office cannot mint a standard line and cannot rename one — so the cell carries the sentence
 * rather than nothing, which would read as a control that failed to render.
 */
export function LineRowActions({
  line,
  edit,
  editing,
  busy,
  onStart,
  onCancel,
  onSave,
}: {
  line: InsuranceLine;
  edit: InsuranceLineDraft;
  editing: boolean;
  busy: boolean;
  onStart: () => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { t } = useLanguage();

  /*
   * ⛔ A STANDARD LINE'S ACTION CELL IS EMPTY NOW — owner decision 199 ruling 2, item 11: «say it
   * once above the table, and leave the cell empty for standard lines».
   *
   * This returned the sentence «فرع تأمين قياسي — لا تُصحَّح من هنا» PER ROW, so a catalogue of
   * thirty-two standard lines printed it thirty-two times down one column. The screen says it
   * once, above the table, and only while a standard line is actually on screen.
   *
   * ⚠️ The hook stays on an empty cell rather than being deleted, because «this row offers no
   * correction» is still the fact a test reads here — and a missing element and a row that
   * silently lost its controls are the same observation without it.
   */
  if (line.isStandard) {
    return <span data-testid={`line-locked-${line.id}`} />;
  }

  if (!editing) {
    return (
      <Button
        variant="secondary"
        size="sm"
        data-testid={`line-edit-${line.id}`}
        disabled={busy}
        onClick={onStart}
      >
        {t('lineAdminEdit')}
      </Button>
    );
  }

  return (
    <>
      <Button
        variant="primary"
        size="sm"
        data-testid={`line-save-${line.id}`}
        loading={busy}
        disabled={!lineEditHasChanges(edit, line)}
        onClick={onSave}
      >
        {t('lineAdminSave')}
      </Button>
      <Button
        variant="secondary"
        size="sm"
        data-testid={`line-cancel-${line.id}`}
        onClick={onCancel}
      >
        {t('lineAdminCancel')}
      </Button>
    </>
  );
}
