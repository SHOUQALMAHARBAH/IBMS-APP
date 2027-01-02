'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate, formatNumber } from '../../../lib/i18n/format';
import { lineDisplayName } from '../../../lib/i18n/names';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import {
  blankDraftField,
  draftOfFields,
  fieldsOfDraft,
  type DraftFormField,
} from '../../../lib/insurer/form-draft';
import {
  currentGeneralForm,
  formsByLine,
  listGeneralForms,
  retireGeneralForm,
  saveGeneralForm,
  type GeneralFormOfLine,
  type GeneralInsurerForm,
} from '../../../lib/insurer/general-form-api';
import {
  listInsurerMasters,
  type InsurerMaster,
} from '../../../lib/insurer/insurer-master-api';
import type { OfficeFormLineView } from '../../../lib/insurer/office-insurer-form-api';
import {
  listStandardInsuranceLines,
  type InsuranceLineOption,
} from '../../../lib/provider/office-registration-api';
import { brPanelStackStyle } from '../../../components/broker-relations/broker-relations.styles';
import { withoutPlusSign } from '../../../components/broker-relations/shared';
import {
  cfHeadingStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../../../components/claim/claim-follow.styles';
import {
  ChoiceField,
  PanelSubmit,
  TextField,
  useAct,
} from '../../../components/employee/staff-form';
import {
  sfTitleRowStyle,
  sfTitleWordsStyle,
} from '../../../components/employee/staff-file.styles';
import { FormFieldsBuilder } from '../../../components/insurer/FormFieldsBuilder';
import { GeneralFormFieldsPanel } from '../../../components/insurer/GeneralFormFieldsPanel';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { m12bNameStyle } from '../../../components/module12/module12b.styles';
import { SettingsPage } from '../../../components/templates';
import {
  Badge,
  Button,
  ConfirmButton,
  EmptyState,
  ErrorState,
  Form,
  Note,
  SidePanel,
  SkeletonList,
} from '../../../components/ui';

/** A company's forms, kept with the company they came from. */
interface Loaded {
  companyId: string;
  forms: GeneralInsurerForm[] | null;
  error: string | null;
}
type Panel =
  | { kind: 'NEW' }
  | { kind: 'VERSION'; form: GeneralFormOfLine }
  | { kind: 'FIELDS'; form: GeneralFormOfLine };

/**
 * Ledger ط٣١٨ — an insurance company's general forms, which the provider keeps for every office: one
 * for each line, changed by a new version, retired by a person.
 */
export default function ProviderInsurerFormsPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const allowed = hasPermission(user, 'provider.legal-value.declare');
  const [companies, setCompanies] = useState<InsurerMaster[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [chosen, setChosen] = useState('');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const act = useAct('c2GfSaveError');

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!allowed) return;
    void (async () => {
      try {
        const rows = await listInsurerMasters();
        setCompanies(rows);
        setChosen((now) => now || (rows[0]?.id ?? ''));
      } catch (err) {
        setListError(actionErrorText(err, t, 'c2GfLoadError'));
      }
    })();
  }, [allowed, t]);

  const load = useCallback(
    async (companyId: string) => {
      try {
        const forms = await listGeneralForms(companyId);
        return { companyId, forms, error: null };
      } catch (err) {
        return {
          companyId,
          forms: null,
          error: actionErrorText(err, t, 'c2GfLoadError'),
        };
      }
    },
    [t],
  );

  useEffect(() => {
    if (!allowed || chosen === '') return;
    let left = false;
    void (async () => {
      const answer = await load(chosen);
      if (!left) setLoaded(answer);
    })();
    return () => {
      left = true;
    };
  }, [allowed, chosen, load]);

  if (isLoading || !user) return null;

  const nameOfCompany = (company: InsurerMaster) =>
    language === 'AR'
      ? (company.legalNameAr ?? company.legalName)
      : company.legalName;
  const nameOfLine = (line: { nameEn: string; nameAr: string | null }) =>
    lineDisplayName(
      { insuranceLine: line.nameEn, insuranceLineAr: line.nameAr },
      language,
    );
  const current = loaded?.companyId === chosen ? loaded : null;
  const forms = current?.forms == null ? null : formsByLine(current.forms);
  const inUse = (forms ?? []).filter((form) => form.current !== null);
  const retired = (forms ?? []).filter((form) => form.current === null);
  const withForm = new Set((forms ?? []).map((form) => form.line.id));
  const company = companies?.find((row) => row.id === chosen) ?? null;

  async function done(text: string) {
    setPanel(null);
    setMessage(text);
    setLoaded(await load(chosen));
  }

  function row(form: GeneralFormOfLine) {
    const shown = form.current ?? form.versions[0];
    const name = nameOfLine(form.line);
    return (
      <li
        key={form.line.id}
        style={cfListRowStyle}
        data-general-form={form.line.code ?? ''}
        data-retired={form.current === null ? 'true' : 'false'}
      >
        <div style={sfTitleRowStyle}>
          <div style={sfTitleWordsStyle}>
            <h3 style={m12bNameStyle}>{name}</h3>
            <p style={cfQuietStyle}>
              {t('c2GfVersionFacts', {
                النسخة: formatNumber(shown.version, language),
                العدد: formatNumber(shown.fields.length, language),
                التاريخ: formatDate(shown.createdAt, language),
              })}
            </p>
            {shown.retiredAt === null ? null : (
              <p style={cfQuietStyle}>
                {t('c2GfRetiredOn', {
                  التاريخ: formatDate(shown.retiredAt, language),
                })}
              </p>
            )}
          </div>
          <div style={cfRowStyle}>
            {form.current === null ? (
              <Badge tone="neutral">{t('c2GfRetired')}</Badge>
            ) : null}
            <Button
              variant="secondary"
              size="sm"
              aria-label={t('c2GfFieldsNamed', { الفرع: name })}
              onClick={() => setPanel({ kind: 'FIELDS', form })}
            >
              {t('c2GfFields')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              aria-label={t('c2GfNewVersionNamed', { الفرع: name })}
              onClick={() => {
                setMessage(null);
                setPanel({ kind: 'VERSION', form });
              }}
            >
              {t('c2GfNewVersion')}
            </Button>
            {form.current === null ? null : (
              <ConfirmButton
                variant="ghost"
                size="sm"
                tone="danger"
                triggerLabel={t('c2GfRetire')}
                heading={t('c2GfRetireHeading', { الفرع: name })}
                body={t('c2GfRetireBody')}
                confirmLabel={t('c2GfRetire')}
                cancelLabel={t('commonCancel')}
                onConfirm={() =>
                  act.run(async () => {
                    await retireGeneralForm(chosen, form.line.id);
                    await done(t('c2GfRetiredDone', { الفرع: name }));
                  })
                }
                testId={`general-form-retire-${form.line.code ?? ''}`}
              />
            )}
          </div>
        </div>
      </li>
    );
  }

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('c2GfNav')}
        tabs={[]}
        activeTab=""
        onSelectTab={() => undefined}
        tabStripLabel={t('c2GfNav')}
        description={allowed ? t('c2GfIntro') : undefined}
        createAction={
          allowed && company !== null && forms !== null ? (
            <Button
              variant="primary"
              onClick={() => {
                setMessage(null);
                setPanel({ kind: 'NEW' });
              }}
              data-testid="general-form-new"
            >
              {t('c2GfNew')}
            </Button>
          ) : null
        }
      >
        {!allowed ? (
          <ErrorState
            title={permissionRefusal(
              t,
              'c2GfRefusalAct',
              'provider.legal-value.declare',
            )}
            data-testid="general-forms-refused"
          />
        ) : listError !== null ? (
          <ErrorState title={listError} data-testid="general-forms-error" />
        ) : companies === null ? (
          <SkeletonList rows={4} label={t('commonLoading')} />
        ) : companies.length === 0 ? (
          <EmptyState
            title={t('c2GfNoCompanies')}
            description={t('c2GfNoCompaniesNext')}
            data-testid="general-forms-no-companies"
          />
        ) : (
          <div style={cfStackStyle}>
            <ChoiceField
              label={t('c2GfCompany')}
              name="company"
              value={chosen}
              onChange={(next) => {
                if (next === '') return;
                setMessage(null);
                act.setError(null);
                setChosen(next);
              }}
              options={companies.map((row) => ({
                value: row.id,
                label: nameOfCompany(row),
              }))}
              emptyLabel={t('c2GfChooseCompany')}
              testId="general-forms-company"
            />
            {message ? (
              <Note tone="info" role="status" data-testid="general-forms-message">
                {message}
              </Note>
            ) : null}
            {act.error ? (
              <ErrorState
                title={act.error}
                data-testid="general-forms-act-error"
              />
            ) : null}
            {current?.error ? (
              <ErrorState title={current.error} />
            ) : forms === null ? (
              <SkeletonList rows={3} label={t('commonLoading')} />
            ) : forms.length === 0 ? (
              <EmptyState
                title={t('c2GfEmpty')}
                description={t('c2GfEmptyNext')}
                data-testid="general-forms-empty"
              />
            ) : (
              <>
                {inUse.length === 0 ? null : (
                  <section style={cfStackStyle} data-testid="general-forms-in-use">
                    <h2 style={cfHeadingStyle}>{t('c2GfInUseHeading')}</h2>
                    <ul style={cfListStyle}>{inUse.map(row)}</ul>
                  </section>
                )}
                {retired.length === 0 ? null : (
                  <section style={cfStackStyle} data-testid="general-forms-retired">
                    <h2 style={cfHeadingStyle}>{t('c2GfRetiredHeading')}</h2>
                    <ul style={cfListStyle}>{retired.map(row)}</ul>
                  </section>
                )}
              </>
            )}
          </div>
        )}
      </SettingsPage>
      {panel === null || company === null ? null : panel.kind === 'FIELDS' ? (
        <GeneralFormFieldsPanel
          form={panel.form}
          lineName={nameOfLine(panel.form.line)}
          onClose={() => setPanel(null)}
        />
      ) : (
        <FormPanel
          companyId={company.id}
          companyName={nameOfCompany(company)}
          from={panel.kind === 'VERSION' ? panel.form : null}
          withForm={withForm}
          nameOfLine={nameOfLine}
          onClose={() => setPanel(null)}
          onDone={({ insuranceLine: line, version }) =>
            done(
              t('c2GfSaved', {
                الفرع: nameOfLine(line),
                النسخة: formatNumber(version, language),
              }),
            )
          }
        />
      )}
    </main>
  );
}

function FormPanel({
  companyId,
  companyName,
  from,
  withForm,
  nameOfLine,
  onClose,
  onDone,
}: {
  companyId: string;
  companyName: string;
  /** The line's form this version follows, or null for a line that has none. */
  from: GeneralFormOfLine | null;
  /** The lines that have a form already: each changes by a new version. */
  withForm: ReadonlySet<string>;
  nameOfLine: (line: OfficeFormLineView | InsuranceLineOption) => string;
  onClose: () => void;
  onDone: (saved: GeneralInsurerForm) => Promise<void>;
}) {
  const { t } = useLanguage();
  const { busy, error, setError, run } = useAct('c2GfSaveError');
  const before = from?.versions[0] ?? null;
  const [lines, setLines] = useState<InsuranceLineOption[]>([]);
  const [lineId, setLineId] = useState('');
  const [reference, setReference] = useState('');
  const [draft, setDraft] = useState<DraftFormField[]>(() =>
    before === null ? [blankDraftField()] : draftOfFields(before.fields),
  );
  const isNew = from === null;
  useEffect(() => {
    if (!isNew) return;
    void (async () => {
      try {
        setLines(await listStandardInsuranceLines());
      } catch (err) {
        setError(actionErrorText(err, t, 'c2GfLinesError'));
      }
    })();
  }, [isNew, setError, t]);
  return (
    <SidePanel
      open
      onClose={onClose}
      heading={
        from === null
          ? withoutPlusSign(t('c2GfNew'))
          : t('c2GfNewVersionHeading', { الفرع: nameOfLine(from.line) })
      }
      closeLabel={t('commonClose')}
      error={error}
      testId="general-form-panel"
    >
      <Form
        labels={{
          lineId: t('insFormsLineLabel'),
          sourceDocumentRef: t('insFormsSourceRefLabel'),
          ...Object.fromEntries(
            draft.flatMap((_, index) => [
              [`labelAr-${index}`, t('insFormsColLabel')],
              [`labelEn-${index}`, t('insFormsColLabelEn')],
              [`options-${index}`, t('insFormsOptionsLabel')],
            ]),
          ),
        }}
        style={brPanelStackStyle}
        onValidSubmit={() =>
          void run(async () => {
            // Somebody else may have saved a version, or stopped the form, while this one was written.
            if (from !== null) {
              const now = await currentGeneralForm(companyId, from.line.id);
              if ((now?.version ?? null) !== (from.current?.version ?? null)) {
                setError(t('c2GfChangedMeanwhile'));
                return;
              }
            }
            await onDone(
              await saveGeneralForm(companyId, {
                insuranceLineId: from?.line.id ?? lineId,
                sourceDocumentRef: reference.trim() || undefined,
                fields: fieldsOfDraft(draft),
              }),
            );
          })
        }
      >
        <p style={cfQuietStyle}>
          {t(from === null ? 'c2GfNewIntro' : 'c2GfVersionIntro', {
            الشركة: companyName,
          })}
        </p>
        {from === null ? (
          <ChoiceField
            label={t('insFormsLineLabel')}
            name="lineId"
            required
            value={lineId}
            onChange={setLineId}
            options={lines
              .filter((line) => !withForm.has(line.id))
              .map((line) => ({ value: line.id, label: nameOfLine(line) }))}
            emptyLabel={t('insFormsLinePlaceholder')}
            testId="general-form-line"
          />
        ) : null}
        <TextField
          label={t('c2GfSourceRef')}
          hint={t('c2GfSourceRefHint')}
          name="sourceDocumentRef"
          maxLength={500}
          value={reference}
          onChange={setReference}
          testId="general-form-source"
        />
        <FormFieldsBuilder
          draft={draft}
          onChange={setDraft}
          testId="general-form"
          asksRequired
        />
        <PanelSubmit busy={busy} label={t('commonSave')} testId="general-form-save" />
      </Form>
    </SidePanel>
  );
}
