'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import {
  Button,
  DetailPanel,
  EmptyState,
  ErrorState,
  Field,
  OpenableCard,
  Select,
  SidePanel,
  SkeletonList,
  TextInput,
} from '../ui';
import {
  FORM_FIELD_TYPE_LABEL_KEY,
  listOfficeInsurerForms,
  mapOfficeInsurerForm,
  type InsurerFormFieldType,
  type MapOfficeFormField,
  type OfficeInsurerFormTemplate,
} from '../../lib/insurer/office-insurer-form-api';
import type { InsuranceLine } from '../../lib/insurer/insurance-line-api';
import {
  formBuilderRowStyle,
  formFieldsGridStyle,
  formFieldsHeadStyle,
  formLineNameStyle,
  formRowStyle,
  formVersionStyle,
} from './insurer.styles';

/**
 * 🔴 OWNER DECISION 204 RULING 2 — the insurer's form for a line, entered ONCE from the insurer's
 * record in the office.
 *
 * Her answer to walk sentence 28 («a form per insurance line, held by the office or by the
 * insurer…»): **the form is the insurer's**, and the office enters it from the company's record
 * here rather than anywhere else.
 *
 * ## ⚠️ WHAT THIS PANE IS: A DOOR ONTO SOMETHING ALREADY BUILT
 *
 * Measured 2026-12-17 before a line was written — `insurers/:insurerId/form-templates` has carried
 * list, resolve and map since the Q9 work, `OfficeInsurerFormTemplate` carries `version`,
 * `sourceDocumentRef` and its fields, and `insurer.office-form.map` is already granted to the
 * office administrator. **No screen referenced any of it.** That is decision 170's «built and
 * hidden», and the register's own entry for module 5 said «there is no form table in the system
 * today», which was false when it was written.
 *
 * ⟶ So this pane adds no rule. It surfaces the three acts her ruling names: **add**, **see the
 *   fields**, **a new version**.
 *
 * ## ⛔ AND «NEW VERSION» RATHER THAN «EDIT», WHICH IS THE SERVER'S SHAPE AND NOT A PREFERENCE
 *
 * There is no `PATCH`. A mapping is the shape of a paper form the insurer actually sends, and
 * correcting one in place would silently change what a submission already written against it
 * meant. The server bumps `version` and keeps the old rows — so the control says «نسخة جديدة»,
 * and a reader opening an old version sees the fields as they were.
 *
 * ## ⛔ AND FILLING THE FORM IS NOT HERE
 *
 * Her ruling ends «تعبئة النموذج وقت طلب العرض: مديول ٦. لا تُبنى نصفها الآن» — so this pane
 * records the form's SHAPE and nothing fills it. The deferral is written into module 6's paper
 * through the register, not left as a comment here.
 */
export function InsurerFormTemplatesPane({
  insurerId,
  lines,
  canMap,
}: {
  insurerId: string;
  /** The lines this insurer writes — the only legitimate referents for a form. */
  lines: InsuranceLine[];
  /** `insurer.office-form.map`. ⛔ A control a role cannot use does not exist on their screen. */
  canMap: boolean;
}) {
  const { t, language } = useLanguage();
  const [forms, setForms] = useState<OfficeInsurerFormTemplate[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  /* ⚠️ WHICH VERSION IS OPEN. 195/2 — «a row opens its detail beside it»,
     so the fields are a panel under the chosen row rather than every row expanded at
     once, which is the defect walk sentence 152 found on `/operational-pi-risk`. */
  const [openId, setOpenId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [lineId, setLineId] = useState('');
  const [sourceRef, setSourceRef] = useState('');
  const [draft, setDraft] = useState<MapOfficeFormField[]>([
    { fieldKey: '', labelEn: '', dataType: 'TEXT' },
  ]);

  const load = useCallback(() => {
    setLoadError(null);
    listOfficeInsurerForms(insurerId)
      .then(setForms)
      .catch((error: unknown) => {
        setForms([]);
        setLoadError(actionErrorText(error, t, 'insFormsLoadError'));
      });
  }, [insurerId, t]);

  useEffect(load, [load]);

  function resetDraft() {
    setLineId('');
    setSourceRef('');
    setDraft([{ fieldKey: '', labelEn: '', dataType: 'TEXT' }]);
    setSaveError(null);
  }

  async function save() {
    setSaving(true);
    setSaveError(null);
    try {
      /*
       * ⚠️ EMPTY ROWS ARE DROPPED RATHER THAN REFUSED. The builder opens with one blank row so a
       * reader can see the shape of what they are filling; sending it would be a 400 about a
       * field nobody tried to add.
       */
      const fields = draft
        .filter((f) => f.fieldKey.trim() !== '' && f.labelEn.trim() !== '')
        .map((f) => ({
          fieldKey: f.fieldKey.trim(),
          labelEn: f.labelEn.trim(),
          labelAr: f.labelAr?.trim() ? f.labelAr.trim() : undefined,
          dataType: f.dataType,
        }));
      const created = await mapOfficeInsurerForm(insurerId, {
        lineId,
        sourceDocumentRef: sourceRef.trim() ? sourceRef.trim() : undefined,
        fields,
      });
      /*
       * ⚠️ THE NEW VERSION IS PREPENDED RATHER THAN THE LIST RE-FETCHED. A re-fetch is a second
       * request that can fail on its own and leave the reader looking at a list that does not
       * contain the thing they just saved, with nothing saying why.
       */
      setForms((current) => [created, ...(current ?? [])]);
      setPanelOpen(false);
      resetDraft();
    } catch (error: unknown) {
      setSaveError(actionErrorText(error, t, 'insFormsSaveError'));
    } finally {
      setSaving(false);
    }
  }

  const lineName = (form: OfficeInsurerFormTemplate) =>
    language === 'AR' ? form.insuranceLine.nameAr : form.insuranceLine.nameEn;

  return (
    <section data-testid="insurer-form-templates">
      {/*
        🔴 THE PURPOSE SENTENCE, because walk sentences 3, 87 and 88 are all one complaint —
        «explain this screen to me». A pane of versions with no sentence above it is a reader
        being asked to infer what a form template is for.
      */}
      <p data-testid="insurer-forms-intro">{t('insFormsIntro')}</p>

      {canMap ? (
        <Button
          variant="primary"
          onClick={() => {
            resetDraft();
            setPanelOpen(true);
          }}
          data-testid="insurer-forms-add"
        >
          {t('insFormsAddAct')}
        </Button>
      ) : null}

      {loadError ? (
        <ErrorState title={loadError} data-testid="insurer-forms-error" />
      ) : forms === null ? (
        <SkeletonList rows={3} label={t('commonLoading')} />
      ) : forms.length === 0 ? (
        /* ⛔ THE EMPTY STATE IS SAID IN WORDS, and it says what to do rather than «no data». */
        <EmptyState
          title={t('insFormsEmpty')}
          data-testid="insurer-forms-empty"
        />
      ) : (
        forms.map((form) => (
          <div key={form.id}>
            {/* ⚠️ THE WHOLE ROW IS PRESSABLE — 195/2, «every stage and every card is pressable».
                ⛔ And its accessible name is the line and the version rather than the card's whole
                text, which `OpenableCard` requires for exactly this reason. */}
            <OpenableCard
              label={`${lineName(form)} — ${t('insFormsVersion')} ${form.version}`}
              onOpen={() =>
                setOpenId((current) => (current === form.id ? null : form.id))
              }
              data-testid={`insurer-form-${form.id}`}
            >
              <div style={formRowStyle}>
                <span style={formLineNameStyle}>{lineName(form)}</span>
                <span style={formVersionStyle}>
                  {t('insFormsVersion')} {form.version}
                  {form.sourceDocumentRef ? ` · ${form.sourceDocumentRef}` : ''}
                </span>
              </div>
            </OpenableCard>
            {openId === form.id ? (
              <DetailPanel data-testid={`insurer-form-fields-${form.id}`}>
                <div>
                  {/* ⚠️ THE FIELD COUNT IS SAID, because an empty mapping and a thirty-field one
                      look identical until one is open. */}
                  <p data-testid={`insurer-form-count-${form.id}`}>
                    {t('insFormsFieldCount')} {form.fields.length}
                  </p>
                  <div style={formFieldsGridStyle}>
                    <span style={formFieldsHeadStyle}>
                      {t('insFormsColLabel')}
                    </span>
                    <span style={formFieldsHeadStyle}>
                      {t('insFormsColType')}
                    </span>
                    <span style={formFieldsHeadStyle}>
                      {t('insFormsColRequired')}
                    </span>
                    {form.fields.map((field) => (
                      <RowCells key={field.fieldKey} field={field} />
                    ))}
                  </div>
                </div>
              </DetailPanel>
            ) : null}
          </div>
        ))
      )}

      <SidePanel
        open={panelOpen}
        heading={t('insFormsAddAct')}
        closeLabel={t('commonClose')}
        onClose={() => setPanelOpen(false)}
        testId="insurer-forms-panel"
        footer={
          <>
            <Button
              variant="primary"
              onClick={() => void save()}
              disabled={saving || lineId === ''}
              data-testid="insurer-forms-save"
            >
              {t('commonSave')}
            </Button>
            <Button variant="ghost" onClick={() => setPanelOpen(false)}>
              {t('commonCancel')}
            </Button>
          </>
        }
      >
        {saveError ? (
          <ErrorState title={saveError} data-testid="insurer-forms-save-error" />
        ) : null}

        {/*
          ⚠️ THE LINE IS A PICKER OVER THE LINES THIS INSURER WRITES, not a free id box. Decision
          195 ruling 5 — a field whose values are known is a pick list — and the server answers 422
          for a line that is not this insurer's, which a reader would meet as a refusal they could
          not have avoided.
        */}
        <Field label={t('insFormsLineLabel')} name="lineId">
          {(fieldProps) => (
            <Select
              {...fieldProps}
              value={lineId}
              onChange={(e) => setLineId(e.target.value)}
              data-testid="insurer-forms-line"
            >
              <option value="">{t('insFormsLinePlaceholder')}</option>
              {lines.map((line) => (
                <option key={line.id} value={line.id}>
                  {language === 'AR' ? line.nameAr : line.nameEn}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field label={t('insFormsSourceRefLabel')} name="sourceDocumentRef">
          {(fieldProps) => (
            <TextInput
              {...fieldProps}
              value={sourceRef}
              onChange={(e) => setSourceRef(e.target.value)}
              data-testid="insurer-forms-source"
            />
          )}
        </Field>

        <p>{t('insFormsFieldsHint')}</p>
        {draft.map((field, index) => (
          <div key={index} style={formBuilderRowStyle}>
            <Field label={t('insFormsColKey')} name={`fieldKey-${index}`}>
              {(fieldProps) => (
                <TextInput
                  {...fieldProps}
                  value={field.fieldKey}
                  onChange={(e) =>
                    setDraft((rows) =>
                      rows.map((r, i) =>
                        i === index ? { ...r, fieldKey: e.target.value } : r,
                      ),
                    )
                  }
                  data-testid={`insurer-forms-key-${index}`}
                />
              )}
            </Field>
            <Field label={t('insFormsColLabel')} name={`labelEn-${index}`}>
              {(fieldProps) => (
                <TextInput
                  {...fieldProps}
                  value={field.labelEn}
                  onChange={(e) =>
                    setDraft((rows) =>
                      rows.map((r, i) =>
                        i === index ? { ...r, labelEn: e.target.value } : r,
                      ),
                    )
                  }
                  data-testid={`insurer-forms-label-${index}`}
                />
              )}
            </Field>
            <Field label={t('insFormsColType')} name={`dataType-${index}`}>
              {(fieldProps) => (
                <Select
                  {...fieldProps}
                  value={field.dataType}
                  onChange={(e) =>
                    setDraft((rows) =>
                      rows.map((r, i) =>
                        i === index
                          ? {
                              ...r,
                              dataType: e.target.value as InsurerFormFieldType,
                            }
                          : r,
                      ),
                    )
                  }
                  data-testid={`insurer-forms-type-${index}`}
                >
                  {(
                    Object.keys(FORM_FIELD_TYPE_LABEL_KEY) as InsurerFormFieldType[]
                  ).map((type) => (
                    <option key={type} value={type}>
                      {t(FORM_FIELD_TYPE_LABEL_KEY[type])}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Button
              variant="ghost"
              onClick={() =>
                setDraft((rows) => rows.filter((_, i) => i !== index))
              }
              disabled={draft.length === 1}
              data-testid={`insurer-forms-remove-${index}`}
            >
              {t('insFormsRemoveField')}
            </Button>
          </div>
        ))}
        <Button
          variant="secondary"
          onClick={() =>
            setDraft((rows) => [
              ...rows,
              { fieldKey: '', labelEn: '', dataType: 'TEXT' },
            ])
          }
          data-testid="insurer-forms-add-field"
        >
          {t('insFormsAddField')}
        </Button>
      </SidePanel>
    </section>
  );
}

/** One field's three cells. Split out so the grid stays a grid rather than a fragment soup. */
function RowCells({
  field,
}: {
  field: OfficeInsurerFormTemplate['fields'][number];
}) {
  const { t, language } = useLanguage();
  return (
    <>
      <span>
        {language === 'AR' && field.labelAr ? field.labelAr : field.labelEn}
      </span>
      <span>{t(FORM_FIELD_TYPE_LABEL_KEY[field.dataType])}</span>
      {/* ⛔ A WORD, NOT A TICK OR A DASH — decision 125: every field says its state in words. */}
      <span>
        {field.isRequired ? t('insFormsRequiredYes') : t('insFormsRequiredNo')}
      </span>
    </>
  );
}
