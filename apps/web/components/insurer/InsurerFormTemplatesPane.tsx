'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { lineDisplayName } from '../../lib/i18n/names';
import {
  Button,
  DetailPanel,
  EmptyState,
  ErrorState,
  Field,
  Note,
  OpenableCard,
  Select,
  SidePanel,
  SkeletonList,
  TextInput,
} from '../ui';
import {
  deriveFieldKeys,
  downloadFormSourceFile,
  FORM_FIELD_TYPE_LABEL_KEY,
  listOfficeInsurerForms,
  mapOfficeInsurerForm,
  mapOfficeInsurerFormFromWord,
  proposeFormFromWord,
  resolveOfficeInsurerForm,
  UNRECOGNISED_LABEL_KEY,
  WORD_FORM_MAX_BYTES,
  type InsurerFormFieldType,
  type MapOfficeFormField,
  type OfficeInsurerFormTemplate,
  type ResolvedOfficeForm,
  type WordFormProposal,
} from '../../lib/insurer/office-insurer-form-api';
import type { InsuranceLine } from '../../lib/insurer/insurance-line-api';
import { saveBlob } from '../../lib/download-blob';
import { visuallyHiddenFileInput } from '../customer/customer-import.styles';
import {
  formBuilderRowStyle,
  formBuilderMoveStyle,
  formWordBlockStyle,
  formFieldsGridStyle,
  formFieldsHeadStyle,
  formLineNameStyle,
  formRowStyle,
  formVersionStyle,
} from './insurer.styles';

/**
 * One row of the builder.
 *
 * ⛔ NEITHER `fieldKey` NOR `displayOrder` IS IN IT. Both are derived at save — the key from the
 * field's name, the order from the row's POSITION — and neither is ever edited, so a draft row
 * that CARRIED one would invite the next change to render it. That is walk finding A9 («the panel
 * asks an office administrator for «مفتاح الحقل»») coming straight back.
 */
/**
 * One row of the builder. `optionsText` is the ENUM's choices as the reader types them, comma
 * separated — split at save. ⚠️ The builder had NO box for them before module 5's last part, so
 * a «قائمة اختيار» field typed by hand was refused `FORM_MAPPING_ENUM_NEEDS_OPTIONS` with nothing
 * on screen to put right; a Word form proposes such fields, which is what made it unavoidable.
 */
type DraftField = Omit<
  MapOfficeFormField,
  'fieldKey' | 'displayOrder' | 'options'
> & { optionsText?: string };

/** Arabic and Latin commas both separate: an Arabic keyboard types «،». */
function splitOptions(text: string | undefined): string[] {
  return (text ?? '')
    .split(/[,،]/)
    .map((option) => option.trim())
    .filter((option) => option !== '');
}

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
  onAddLines,
}: {
  insurerId: string;
  /** The lines this insurer writes — the only legitimate referents for a form. */
  lines: InsuranceLine[];
  /** `insurer.office-form.map`. ⛔ A control a role cannot use does not exist on their screen. */
  canMap: boolean;
  /**
   * OWNER DECISION 242 — opens the place this company's lines are added, for a reader who may add
   * them (`insurer.update`). Absent for one who may not: the pane then says who does.
   */
  onAddLines?: () => void;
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
  /*
   * 🔴 OWNER DECISION 204 RULING 2's SECOND SENTENCE, MADE VISIBLE — «إن لم يكن للشركة
   * نموذج، فللمكتب نموذج عام لذلك الفرع يُستعمَل بدلاً منه».
   *
   * Choosing a line asks the server WHICH mapping a submission would actually be written
   * against, and the screen says it: this office's own, the shared one from the companies
   * register, or neither. ⛔ Without it a reader saving a mapping cannot tell whether they are
   * replacing their own form or overriding a shared one for the first time — two different acts
   * that look identical on a blank panel.
   */
  const [resolved, setResolved] = useState<{
    lineId: string;
    answer: ResolvedOfficeForm;
  } | null>(null);
  const [sourceRef, setSourceRef] = useState('');
  /* ⚠️ `fieldKey` IS NOT IN THE DRAFT AT ALL — walk finding A9. It is derived at save, so a
     blank one cannot be left in a row and no reader is shown one. */
  const [draft, setDraft] = useState<DraftField[]>([
    { labelAr: '', labelEn: '', dataType: 'TEXT' },
  ]);
  /*
   * OWNER DECISION 215 — THE INSURER'S OWN WORD FILE.
   *
   * `wordFile` is the file the reader chose and `proposal` what the server made of it. ⛔ Reading
   * SAVES NOTHING: the proposal only fills the same builder a hand-typed form uses, and the same
   * «حفظ» is the one act that writes — «Nothing is saved without that review». The file travels
   * again WITH the save, and the server reads it again there rather than trusting this screen.
   */
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [wordFile, setWordFile] = useState<File | null>(null);
  const [proposal, setProposal] = useState<WordFormProposal | null>(null);
  const [reading, setReading] = useState(false);
  const [wordError, setWordError] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const load = useCallback(() => {
    /*
     * ⚠️ THE ERROR IS CLEARED IN THE `then`, NOT BEFORE THE REQUEST.
     * `react-hooks/set-state-in-effect` is what asked: this runs from an effect, and a
     * synchronous `setState` there triggers a cascading render. ⟶ Both outcomes set state from a
     * callback, which is also the honest order — the previous failure stops being true when the
     * next read SUCCEEDS, not when it is attempted.
     */
    listOfficeInsurerForms(insurerId)
      .then((rows) => {
        setForms(rows);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        setForms([]);
        setLoadError(actionErrorText(error, t, 'insFormsLoadError'));
      });
  }, [insurerId, t]);

  useEffect(load, [load]);

  useEffect(() => {
    /*
     * ⛔ RETURNS WITHOUT TOUCHING STATE when no line is chosen — the first draft called
     * `setResolved(undefined)` here and `react-hooks/set-state-in-effect` refused it.
     *
     * 🔴 AND THE FIX REMOVED A REAL BUG RATHER THAN SATISFYING A RULE. The answer is now KEYED
     * BY THE LINE IT IS ABOUT, and the note renders only while that key matches the chosen
     * line — so switching lines cannot leave the previous line's sentence on screen, which the
     * un-keyed version did for as long as the second request took. ⚠️ Nothing in a test would
     * have said so: both sentences are correct strings, and only one of them is about the line
     * the reader is looking at.
     */
    if (lineId === '') return;
    let live = true;
    /*
     * ⚠️ `live` RATHER THAN NOTHING. A reader can change the line twice before the first answer
     * returns, and without this the slower request wins — the screen would describe the fallback
     * for a line nobody has selected.
     */
    void resolveOfficeInsurerForm(insurerId, lineId)
      .then((answer) => {
        if (live) setResolved({ lineId, answer });
      })
      .catch(() => {
        /* ⛔ SILENT, AND DELIBERATELY. This sentence is an aid; a failed lookup must not stop a
           reader entering the form they came here to enter. The SAVE still reports its own
           failure, which is the act that matters. */
        if (live) setResolved(null);
      });
    return () => {
      live = false;
    };
  }, [insurerId, lineId]);

  function resetDraft() {
    setLineId('');
    setResolved(null);
    setSourceRef('');
    setDraft([{ labelAr: '', labelEn: '', dataType: 'TEXT' }]);
    setSaveError(null);
    clearWordFile();
  }
  function clearWordFile() {
    setWordFile(null);
    setProposal(null);
    setWordError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }
  async function chooseWordFile(file: File | null) {
    if (file === null) return;
    setWordError(null);
    setProposal(null);
    setWordFile(null);
    /* The store's ceiling, said BEFORE the upload. The sentence is the server's own refusal for
       the same file, so the reader is told one thing whichever side notices first. */
    if (file.size > WORD_FORM_MAX_BYTES) {
      setWordError(t('drWordFormFileTooLarge'));
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setReading(true);
    try {
      const answer = await proposeFormFromWord(insurerId, file);
      setWordFile(file);
      setProposal(answer);
      /* ⛔ A DOCUMENT WITH NO RECOGNISABLE FIELD IS NOT AN ERROR (decision 215 item 3): the
         builder opens EMPTY — one blank row, as for a form typed by hand — under one sentence. */
      setDraft(
        answer.fields.length === 0
          ? [{ labelAr: '', labelEn: '', dataType: 'TEXT' }]
          : answer.fields.map((f) => ({
              labelAr: f.labelAr ?? '',
              labelEn: f.labelEn ?? '',
              dataType: f.dataType,
              optionsText: f.options.join('، '),
            })),
      );
    } catch (error: unknown) {
      setWordError(actionErrorText(error, t, 'insWordReadError'));
      if (fileInputRef.current) fileInputRef.current.value = '';
    } finally {
      setReading(false);
    }
  }
  async function downloadSource(form: OfficeInsurerFormTemplate) {
    const source = form.sourceFile ?? null;
    if (source === null) return;
    setDownloadError(null);
    try {
      saveBlob(
        await downloadFormSourceFile(insurerId, form.id),
        source.fileName,
      );
    } catch (error: unknown) {
      setDownloadError(actionErrorText(error, t, 'insWordDownloadError'));
    }
  }
  function move(index: number, by: -1 | 1) {
    setDraft((rows) => {
      const target = index + by;
      if (target < 0 || target >= rows.length) return rows;
      const next = [...rows];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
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
      /*
       * ⚠️ A ROW IS KEPT WHEN IT HAS A NAME IN EITHER LANGUAGE — walk finding A9. It used to
       * require `fieldKey` AND `labelEn`, which is why the panel asked for both; the builder
       * opens with one blank row so a reader can see the shape of what they are filling, and
       * sending it would be a 422 about a field nobody tried to add.
       */
      const named = draft.filter(
        (f) =>
          (f.labelAr ?? '').trim() !== '' || (f.labelEn ?? '').trim() !== '',
      );
      /* ⛔ THE KEYS ARE DERIVED FROM THE KEPT ROWS, not from `draft` — numbering them by their
         position in the draft would leave a gap wherever a blank row sat, and two saves of the
         same form would produce different keys depending on where the reader happened to add. */
      const keys = deriveFieldKeys(named);
      const fields = named.map((f, index) => ({
        fieldKey: keys[index] ?? `field_${index + 1}`,
        labelEn: f.labelEn?.trim() ? f.labelEn.trim() : undefined,
        labelAr: f.labelAr?.trim() ? f.labelAr.trim() : undefined,
        dataType: f.dataType,
        options:
          f.dataType === 'ENUM' ? splitOptions(f.optionsText) : undefined,
        /* 🔴 WALK FINDING A8's SECOND HALF — this was MISSING and the DTO requires it, so every
           save answered 400 from the day the pane shipped. The order is the order the
           administrator built the rows in, which is the order they are reading them off the
           insurer's paper. */
        displayOrder: index,
      }));
      const body = {
        lineId,
        sourceDocumentRef: sourceRef.trim() ? sourceRef.trim() : undefined,
        fields,
      };
      /* With a Word file chosen the save carries it: ONE version, with its original linked. It
         is the same kind of version either way — «not a second kind of form». */
      const created =
        wordFile === null
          ? await mapOfficeInsurerForm(insurerId, body)
          : await mapOfficeInsurerFormFromWord(insurerId, body, wordFile);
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

  /*
   * ⚠️ THROUGH `lineDisplayName`, NOT A HAND-ROLLED TERNARY — and `check:rendered-stored-values`
   * is what asked, by name and line number.
   *
   * The ternary this replaces read `language === 'AR' ? nameAr : nameEn`, which renders an EMPTY
   * STRING whenever the Arabic name is blank: the shared helper falls back to the English rather
   * than to nothing, which is the whole reason it exists. ⛔ Re-deriving it per screen is how one
   * screen ends up with a different answer from every other to the same question.
   *
   * ⚠️ The shapes differ — the helper reads `{ insuranceLine, insuranceLineAr }` and this payload
   * carries `{ nameEn, nameAr }` — so the call adapts rather than the payload being reshaped: the
   * API's own view type is not this screen's to rename.
   */
  const lineName = (line: { nameEn: string; nameAr: string | null }) =>
    lineDisplayName(
      { insuranceLine: line.nameEn, insuranceLineAr: line.nameAr },
      language,
    );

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
          {t('insFormsNewForm')}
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
        forms.map((form) => {
          /*
           * ⚠️ DESTRUCTURED, AND `check:bilingual-names` IS WHY. That gate flags any line that
           * reads `.insuranceLine` without a display helper on the SAME line — because the defect
           * it catches is a stored English name reaching an Arabic reader, and a helper one hop
           * away cannot be seen from the render. ⛔ Adding this screen's own wrapper to the
           * gate's HELPERS list would weaken it for every screen; destructuring removes the read
           * instead.
           */
          const { insuranceLine } = form;
          return (
            <div key={form.id}>
              {/* ⚠️ THE WHOLE ROW IS PRESSABLE — 195/2, «every stage and every card is pressable».
                ⛔ And its accessible name is the line and the version rather than the card's whole
                text, which `OpenableCard` requires for exactly this reason. */}
              <OpenableCard
                label={`${lineName(insuranceLine)} — ${t('insFormsVersion')} ${form.version}`}
                onOpen={() =>
                  setOpenId((current) => (current === form.id ? null : form.id))
                }
                data-testid={`insurer-form-${form.id}`}
              >
                <div style={formRowStyle}>
                  <span style={formLineNameStyle}>
                    {lineName(insuranceLine)}
                  </span>
                  <span style={formVersionStyle}>
                    {t('insFormsVersion')} {form.version}
                    {form.sourceDocumentRef
                      ? ` · ${form.sourceDocumentRef}`
                      : ''}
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
                    {/*
                    OWNER DECISION 215 item 4 — the original stays linked to ITS version and is
                    downloaded by whoever may read the form: no permission of its own, and the
                    button is here, on the version, rather than on the tab.
                  */}
                    {form.sourceFile ? (
                      <p data-testid={`insurer-form-source-${form.id}`}>
                        {t('insWordSourceFile')}{' '}
                        <bdi>{form.sourceFile.fileName}</bdi>{' '}
                        <Button
                          variant="secondary"
                          onClick={() => void downloadSource(form)}
                          data-testid={`insurer-form-download-${form.id}`}
                        >
                          {t('insWordDownload')}
                        </Button>
                      </p>
                    ) : null}
                    {downloadError ? (
                      <ErrorState
                        title={downloadError}
                        data-testid="insurer-form-download-error"
                      />
                    ) : null}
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
          );
        })
      )}

      <SidePanel
        open={panelOpen}
        heading={t('insFormsNewForm')}
        closeLabel={t('commonClose')}
        onClose={() => setPanelOpen(false)}
        testId="insurer-forms-panel"
        footer={
          <>
            {/*
              🔴 WALK 2 ROW 14 — «يقول ذلك السبب».

              ⛔ NOT AN `ActForm`, and the reason is structural: this is a `SidePanel` FOOTER, which
              renders outside the panel's own content region — a form cannot wrap both the fields
              and a footer the primitive draws for it. ⟶ It keeps `disabled` and names the one
              field it is waiting for, with that field's own shipped label.
            */}
            <Button
              variant="primary"
              onClick={() => void save()}
              disabled={saving || lineId === ''}
              disabledReason={
                lines.length === 0
                  ? // Not «أدخل فرع التأمين»: there is no line to enter (owner decision 242).
                    t('m6PrNoLines')
                  : lineId === ''
                    ? t('errRequired', { الخانة: t('insFormsLineLabel') })
                    : undefined
              }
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
          <ErrorState
            title={saveError}
            data-testid="insurer-forms-save-error"
          />
        ) : null}
        {/*
          OWNER DECISION 215 — «يرفع المكتب نموذج الشركة Word». The browser's own English
          «Choose File / No file chosen» is taken off the screen and an Arabic button clicks the
          input, the way the customer import does it. `accept` is a courtesy to the file dialog
          and nothing else: the server decides what the file IS from its bytes.
        */}
        <div style={formWordBlockStyle} data-testid="insurer-forms-word">
          <p>{t('insWordIntro')}</p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => void chooseWordFile(e.target.files?.[0] ?? null)}
            data-testid="insurer-forms-word-file"
            style={visuallyHiddenFileInput}
            aria-label={t('insWordFileAria')}
            tabIndex={-1}
          />
          <Button
            variant="secondary"
            onClick={() => fileInputRef.current?.click()}
            disabled={reading}
            data-testid="insurer-forms-word-choose"
          >
            {reading ? t('insWordReading') : t('insWordChoose')}
          </Button>
          {wordError ? (
            <ErrorState
              title={wordError}
              data-testid="insurer-forms-word-error"
            />
          ) : null}
          {wordFile !== null && proposal !== null ? (
            <>
              <Note
                tone={proposal.fields.length === 0 ? 'warning' : 'info'}
                role="status"
                data-testid={
                  proposal.fields.length === 0
                    ? 'insurer-forms-word-none'
                    : 'insurer-forms-word-proposed'
                }
              >
                {proposal.fields.length === 0
                  ? t('insWordNoFields', { file: wordFile.name })
                  : t('insWordProposed', {
                      file: wordFile.name,
                      count: proposal.fields.length,
                    })}
              </Note>
              {/*
                ⛔ ITEM 3 — «State honestly on screen what was not recognised». Each kind in a
                sentence, with the document's own words where it had any, so the reader can find
                the place in the file and add the field by hand.
              */}
              {/*
                MODULE 6 PART 0 (c) — a file with more blanks than a form may hold. The first 300
                are proposed and BOTH numbers are said; a silent cut would read as «this is all».
              */}
              {(proposal.fieldsFound ?? 0) > proposal.fields.length ? (
                <Note tone="warning" data-testid="insurer-forms-word-capped">
                  {t('insWordCapped', {
                    found: proposal.fieldsFound ?? 0,
                    kept: proposal.fields.length,
                  })}
                </Note>
              ) : null}
              {proposal.unrecognised.length > 0 ? (
                <div data-testid="insurer-forms-word-unrecognised">
                  <strong>{t('insWordUnrecHeading')}</strong>
                  <ul>
                    {proposal.unrecognised.map((item, index) => (
                      <li key={index}>
                        {t(UNRECOGNISED_LABEL_KEY[item.kind])}
                        {item.text ? (
                          <>
                            {' — '}
                            <bdi>{item.text}</bdi>
                          </>
                        ) : null}
                        {item.count > 1
                          ? ` (${t('insWordUnrecCount', { count: item.count })})`
                          : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <Button
                variant="ghost"
                onClick={clearWordFile}
                data-testid="insurer-forms-word-remove"
              >
                {t('insWordRemoveFile')}
              </Button>
            </>
          ) : null}
        </div>

        {/*
          ⚠️ THE LINE IS A PICKER OVER THE LINES THIS INSURER WRITES, not a free id box. Decision
          195 ruling 5 — a field whose values are known is a pick list — and the server answers 422
          for a line that is not this insurer's, which a reader would meet as a refusal they could
          not have avoided.
        */}
        {lines.length === 0 ? (
          /*
           * 🔴 OWNER DECISION 242 — A COMPANY WITH NO LINE OPENED AN EMPTY LIST AND SAID NOTHING.
           * The list held its placeholder and no choice, the save button waited for a line, and
           * nothing on the screen said that the company has none or where one is added.
           *
           * ⟶ The fact, in the sentence the pane below this one already uses for it, and the
           *   next step: the button that opens the company's file for whoever may edit it, and
           *   otherwise who does. ⛔ No list is drawn: there is nothing to choose.
           */
          <Note tone="warning" data-testid="insurer-forms-no-lines">
            <p>{t('m6PrNoLines')}</p>
            {onAddLines ? (
              <>
                <p>{t('m18cNoLinesAddFirst')}</p>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setPanelOpen(false);
                    onAddLines();
                  }}
                  data-testid="insurer-forms-add-lines"
                >
                  {t('m18cNoLinesOpenEdit')}
                </Button>
              </>
            ) : (
              <p>{t('m18cNoLinesAskHolder')}</p>
            )}
          </Note>
        ) : (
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
                    {lineName(line)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}

        {resolved === null || resolved.lineId !== lineId ? null : (
          <p data-testid="insurer-forms-resolved">
            {resolved.answer === null
              ? t('insFormsResolvedNone')
              : resolved.answer.source === 'OFFICE'
                ? t('insFormsResolvedOffice')
                : t('insFormsResolvedShared')}
          </p>
        )}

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
            {/*
              🔴 WALK FINDING A9 — «نموذج الحقل يطلب «مفتاح الحقل» (مفهوم برمجي) من مدير المكتب».
              The key box is GONE. What is typed is the field's NAME, in Arabic, which is what
              whoever fills the insurer's form actually reads; the key is derived at save.
            */}
            <Field
              label={t('insFormsColLabel')}
              name={`labelAr-${index}`}
              required
            >
              {(fieldProps) => (
                <TextInput
                  {...fieldProps}
                  value={field.labelAr ?? ''}
                  onChange={(e) =>
                    setDraft((rows) =>
                      rows.map((r, i) =>
                        i === index ? { ...r, labelAr: e.target.value } : r,
                      ),
                    )
                  }
                  data-testid={`insurer-forms-label-ar-${index}`}
                />
              )}
            </Field>
            {/* ⚠️ OPTIONAL, AND NOT INVENTED WHERE IT IS BLANK. An insurer's own paper form may
                be English-only or Arabic-only, and `OfficeInsurerFormField` takes either —
                `labelEn` stopped being NOT NULL in the same commit. ⛔ Filling it with a
                transliteration of the Arabic would be the invented label the column's own
                comment has forbidden since it was written. */}
            <Field label={t('insFormsColLabelEn')} name={`labelEn-${index}`}>
              {(fieldProps) => (
                <TextInput
                  {...fieldProps}
                  value={field.labelEn ?? ''}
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
                    Object.keys(
                      FORM_FIELD_TYPE_LABEL_KEY,
                    ) as InsurerFormFieldType[]
                  ).map((type) => (
                    <option key={type} value={type}>
                      {t(FORM_FIELD_TYPE_LABEL_KEY[type])}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {field.dataType === 'ENUM' ? (
              <Field
                label={t('insFormsOptionsLabel')}
                name={`options-${index}`}
              >
                {(fieldProps) => (
                  <TextInput
                    {...fieldProps}
                    value={field.optionsText ?? ''}
                    onChange={(e) =>
                      setDraft((rows) =>
                        rows.map((r, i) =>
                          i === index
                            ? { ...r, optionsText: e.target.value }
                            : r,
                        ),
                      )
                    }
                    data-testid={`insurer-forms-options-${index}`}
                  />
                )}
              </Field>
            ) : null}
            <div style={formBuilderMoveStyle}>
              <Button
                variant="ghost"
                onClick={() => move(index, -1)}
                disabled={index === 0}
                data-testid={`insurer-forms-up-${index}`}
              >
                {t('insFormsMoveUp')}
              </Button>
              <Button
                variant="ghost"
                onClick={() => move(index, 1)}
                disabled={index === draft.length - 1}
                data-testid={`insurer-forms-down-${index}`}
              >
                {t('insFormsMoveDown')}
              </Button>
            </div>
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
              { labelAr: '', labelEn: '', dataType: 'TEXT' },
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
      {/*
        ⚠️ EITHER NAME, WITH THE OTHER AS THE FALLBACK — walk finding A9 made `labelEn` nullable,
        so `language === 'AR' && labelAr ? labelAr : labelEn` would render NOTHING for an
        Arabic-only field read in English. ⛔ An empty cell where a name belongs is the defect
        message 74 row 7i records; a name in the other language says what the field is.
      */}
      <span>
        {(language === 'AR' ? field.labelAr : field.labelEn) ??
          field.labelEn ??
          field.labelAr}
      </span>
      <span>{t(FORM_FIELD_TYPE_LABEL_KEY[field.dataType])}</span>
      {/* ⛔ A WORD, NOT A TICK OR A DASH — decision 125: every field says its state in words. */}
      <span>
        {field.isRequired ? t('insFormsRequiredYes') : t('insFormsRequiredNo')}
      </span>
    </>
  );
}
