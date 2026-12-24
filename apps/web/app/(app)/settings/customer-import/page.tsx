'use client';

/*
 * Load an office's legacy customer file — `POST /imports/customers`, which had no web caller.
 *
 * ## Why its own screen under Settings rather than a section on /customers
 *
 * § 1.61, measured: `customer.bulk-import` is held by OFFICE_ADMINISTRATOR and
 * SYSTEM_SECURITY_ADMINISTRATOR, and NEITHER holds `customer.create` — nor, for the administrator,
 * any code that reads a customer at all. So a section on `/customers` would sit on a screen its
 * only two permission-holders cannot use. Both are administrator roles, so the screen lives where
 * they already work.
 *
 * That asymmetry is itself recorded (§ 1.74): the roles that may import five hundred customers
 * cannot create one by hand, and cannot then read what they imported. Defensible as
 * segregation — a migration tool is not a data-entry path — but it is a decision, not something to
 * discover.
 *
 * ## The screening count is not an error count
 *
 * Every imported row is screened through the SAME `ScreeningService.run` the intake flow uses, and
 * a potential match does not stop the import — the row is written and the match joins the sanctions
 * review queue. So `screeningFlagged` is reported apart from `rejected`, and worded as work to
 * review. Folding it in with the refusals would teach an office to treat a real hit as a data
 * problem.
 *
 * (This paragraph said "`rejected` and `failures`" until 2026-10-23. `failures` had not existed on
 * the api since Phase 2 item 1 replaced it, which is the same drift that made the result panel throw
 * — see the comment on that panel.)
 *
 * ## The durable report is on this screen now
 *
 * `GET /imports/customers/batches` and `.../batches/:id` were built with no reader and recorded as a
 * defect: an officer who imported 2,000 rows read its refusals once. The register at the bottom is
 * what makes them readable tomorrow, which is the whole reason `LegacyImportBatch` exists.
 */

import { errorStyle } from '../../../../components/auth/auth-form.styles';
import {
  Button,
  Card,
  ErrorState,
  PageHeader,
  Select,
  SkeletonList,
  Stepper,
  Table,
  Td,
  TextInput,
  Th,
  Tr,
  Form,
} from '../../../../components/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, isMfaEnrolmentError } from '../../../../lib/auth/api-client';
import { hasPermission } from '../../../../lib/auth/permissions';
import { useAuth } from '../../../../lib/auth/auth-context';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { ENUM_LABEL } from '../../../../lib/i18n/enum-labels';
import { formatDate } from '../../../../lib/i18n/format';
import { pageStackStyle, sectionStyle } from '../../../../components/lead/lead.styles';
import {
  importFileNameStyle,
  importFileRowStyle,
  importHintStyle,
  importStepNavStyle,
  visuallyHiddenFileInput,
} from '../../../../components/customer/customer-import.styles';
import {
  getImportBatch,
  importCustomers,
  listImportBatches,
  IMPORT_FIELDS,
  IMPORT_REQUIRED_FIELDS,
  type ImportBatch,
  type ImportField,
  type ImportIssue,
  type ImportResult,
} from '../../../../lib/customer/legacy-import-api';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { buildImportTemplate } from '../../../../lib/customer/import-template';
import { actionErrorText } from '../../../../lib/i18n/action-error';

/**
 * A TOTAL map from field to label key.
 *
 * `satisfies` rather than a concatenated `t(\`impField_${field}\`)`: § 1.45 is the case where an
 * `as never` on exactly that shape hid a label missing from BOTH dictionaries, and the raw key
 * rendered on screen. Adding a field to the importer is now a build error until it is named in
 * both languages.
 */
const FIELD_LABEL = {
  legalName: 'impFieldLegalName',
  customerType: 'impFieldCustomerType',
  registrationNumber: 'impFieldRegistrationNumber',
  nationality: 'impFieldNationality',
  contactEmail: 'impFieldContactEmail',
  contactPhone: 'impFieldContactPhone',
  registeredAddress: 'impFieldRegisteredAddress',
  /*
   * 🔴 WALK FINDING A26's EIGHT — «القالب سبعة أعمدة فقط (جملة المشية ٢٣ طلبت كل معلومات العميل)».
   *
   * ⛔ EVERY WORD BELOW ALREADY SHIPS. Seven are the intake wizard's own `customerField*` labels —
   * the same questions, asked of the same customer — and the tax number is `companyTaxNumber`.
   * ⛔ Nothing is written here; decision 180 ruling 1 leaves the engineer refusals and errors.
   *
   * ⚠️ AND `preferredContactChannel` IS ABSENT FOR EXACTLY THAT REASON: the api accepts it and
   * the wizard asks it, and NO Arabic label for it exists anywhere in the product. A column needs
   * a heading, a heading is a label, so it is REPORTED rather than invented — as is `nationalId`,
   * for the different reason `LEGACY_IMPORT_FIELDS` records (Highly Confidential, the owner's
   * call whether it may travel in a spreadsheet at all).
   */
  givenName: 'customerFieldGivenName',
  fatherName: 'customerFieldFatherName',
  grandfatherName: 'customerFieldGrandfatherName',
  familyName: 'customerFieldFamilyName',
  dateOfBirth: 'customerFieldDateOfBirth',
  taxRegistrationNumber: 'companyTaxNumber',
  natureOfBusiness: 'customerFieldNatureOfBusiness',
  languagePreference: 'customerFieldLanguagePreference',
  /* 🔴 Owner decision 214, answer 11 — her own heading for the new column. */
  preferredContactChannel: 'customerFieldPreferredContactChannel',
} satisfies Record<ImportField, TranslationKey>;

/**
 * THE WORD FOR EACH ISSUE KIND — all three worded now, the last two by the owner (register entry
 * 123). They rendered their MEMBER NAME until 2026-10-23 because nothing in the i18n tree carried a
 * word for *duplicate* to derive one from, and inventing either is what the eighteen-workflow-words
 * procedure forbids.
 *
 * `BAD_DATA` IS AN INSTRUCTION AND NOT A LABEL — «تأكد من شكل البيانات التي أضفتها», *check the
 * format of the data you added* — which is the owner's decision and not an oddity to tidy into a
 * noun phrase: a rejected row is useless to a broker unless it says what to do about it. The English
 * is written the same way for the same reason.
 *
 * The map is TOTAL over the union now, so a fourth kind is a build error rather than a row that
 * quietly renders its own member name.
 */
const ISSUE_KIND_LABEL = {
  DUPLICATE: 'impIssueKindDuplicate',
  BAD_DATA: 'impIssueKindBadData',
  IMPORTED_NEEDS_REVIEW: 'impIssueKindNeedsReview',
} satisfies Record<ImportIssue['kind'], TranslationKey>;

/**
 * Why «التالي» is not available on each step — message 73 row 4.
 *
 * ⚠️ A `disabledReason` AND NOT A HIDDEN BUTTON. A control that vanishes teaches nothing, and the
 * reason IS the content of the step: a reader who has chosen no file needs to be told that is what
 * is missing. `Button` already carries that shape, which is why this is a map of keys rather than
 * a branch at the call site.
 *
 * ⛔ The last step has none: there is no «next» after the import, and a reason for a control that
 * does not render would be dead text.
 */
const STEP_BLOCKED: readonly TranslationKey[] = [
  'impStepNextTemplate',
  'impStepNextFile',
  'impStepNextMapping',
  'impStepNextFile',
];

export default function CustomerImportPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const canImport = !!user && hasPermission(user, 'customer.bulk-import');

  const [file, setFile] = useState<File | null>(null);
  /*
   * ── OWNER DECISION 199 RULING 2, ITEM 10 — the three things the stepped screen needs. ──
   *
   * `templateTaken` drives the FIRST step's state and nothing else; ⛔ it is not a «current step»
   * counter, because a step is `done` when the thing it asks for is true and a counter is a
   * second home for that fact, free to disagree with the screen.
   */
  const [templateTaken, setTemplateTaken] = useState(false);
  /*
   * 🔴 WHICH STEP IS ON SCREEN — §0c of message 73: *«The stepper is drawn and all four sections
   * are open underneath in one long page. One step visible at a time, «السابق / التالي».»*
   *
   * ⛔ IT IS NOT THE «current step» COUNTER THE COMMENT ABOVE REFUSES, and the difference is the
   * question each answers. The chain asks «is this step DONE», which the DATA answers —
   * `templateTaken`, `file`, `missingRequired`, `result`. This asks «which one am I looking at»,
   * which only the reader answers. Two questions, so they cannot contradict each other; one
   * counter driving both would let the chain claim a step is done because somebody walked past it.
   */
  const [shownStep, setShownStep] = useState(0);

  /** The chosen file's own column headings, read from its first line. Empty = not read. */
  const [headings, setHeadings] = useState<string[]>([]);
  /*
   * ⚠️ A REF ON THE NATIVE CONTROL, because `<input type="file">` draws the BROWSER'S OWN button
   * with the BROWSER'S OWN English words and no stylesheet can reach them. The input stays in the
   * DOM and stays the control; a `Button` opens it.
   */
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [mapping, setMapping] = useState<Partial<Record<ImportField, string>>>(
    {},
  );
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [batches, setBatches] = useState<ImportBatch[] | null>(null);
  const [batchesError, setBatchesError] = useState<string | null>(null);
  /** Which past import is expanded, and its lines once they have arrived. */
  const [openBatch, setOpenBatch] = useState<string | null>(null);
  const [openIssues, setOpenIssues] = useState<ImportIssue[] | null>(null);

  const kindLabel = (kind: ImportIssue['kind']): string => t(ISSUE_KIND_LABEL[kind]);

  /*
   * THE DURABLE REPORT, LOADED ON MOUNT. Gated by nothing of its own: the whole screen is behind
   * `customer.bulk-import` and so is the route, which is the api's own argument — whoever may run an
   * import may read what theirs did, and nobody else has any use for it. So there is no permission
   * branch here and no refusal sentence; the one at the top of the screen already covers it.
   */
  const loadBatches = useCallback(async () => {
    try {
      setBatches(await listImportBatches());
      setBatchesError(null);
    } catch (err) {
      setBatches(null);
      setBatchesError(
        actionErrorText(err, t, 'impPastLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!canImport) return;
    void (async () => {
      await loadBatches();
    })();
  }, [canImport, loadBatches]);

  // Every required field must name a column. The server refuses otherwise, naming the field — this
  // just says so before the upload rather than after it.
  const missingRequired = IMPORT_REQUIRED_FIELDS.filter(
    (field) => (mapping[field] ?? '').trim() === '',
  );

  /*
   * ⚠️ DECLARED AFTER `missingRequired` AND `file`, NOT BESIDE `shownStep`. Its first home was at
   * the top with the state, and it READ two consts declared sixty lines below it — which works at
   * runtime (it is only called during render, after they exist) and made the React Compiler bail
   * on the whole component: «Existing memoization could not be preserved … inferred different
   * dependency than source», reported against a `useCallback` nothing here touched. A helper
   * belongs under the facts it reads.
   */
  /**
   * Whether the reader may move on from `step`.
   *
   * ⚠️ IT READS THE SAME FACTS THE CHAIN READS, deliberately: `templateTaken`, `file`,
   * `missingRequired`. So «the chain says this step is done» and «the Next button is enabled» are
   * the same statement rather than two that can drift.
   *
   * ⛔ The TEMPLATE step does not require the download. The office may already have a CSV of their
   * own — which is how the owner arrived at this screen («لما أجيت أضيف ملف ما عندي واحد بصيغة
   * csv») — so requiring it would lock out the reader who came prepared.
   */
  const stepSatisfied = (step: number): boolean => {
    if (step === 0) return true;
    if (step === 1) return file !== null;
    if (step === 2) return file !== null && missingRequired.length === 0;
    return true;
  };

  async function submit() {
    if (file === null) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const trimmed: Partial<Record<ImportField, string>> = {};
      for (const field of IMPORT_FIELDS) {
        const heading = (mapping[field] ?? '').trim();
        // An unmapped field must be ABSENT from the mapping, never ''. An empty heading would
        // instruct the server to look for a column named "", which is a different request from
        // "this file does not carry that field".
        if (heading !== '') trimmed[field] = heading;
      }
      /*
       * 🔴 WALK FINDING A26 — THE TWO TYPE WORDS TRAVEL WITH THE REQUEST.
       *
       * The api parses the CSV, so a cell reading «شركة» can only be understood server-side — and
       * ⛔ the api may not hold a copy of that vocabulary: `ENUM_LABEL` and the i18n tree own it,
       * and a second home is the defect this repository keeps paying for.
       *
       * ⟶ So the words are SENT, exactly as the column headings already are. The api holds
       *   nothing and still accepts its own tokens, so a template filled the old way still works.
       */
      setResult(
        await importCustomers(
          file,
          trimmed,
          {
            individual: t(ENUM_LABEL.CustomerType.INDIVIDUAL),
            corporate: t(ENUM_LABEL.CustomerType.CORPORATE),
          },
          /*
           * 🔴 OWNER DECISION 214, ANSWER 11 — the channel words, sent the way the type words are.
           *
           * ⛔ READ FROM `ENUM_LABEL`, never written here: a clerk types «اتصال» or «بريد
           * إلكتروني» in their own template, and only the api — which parses the CSV — can match
           * the cell. ⚠️ The five are the ones a customer can PREFER; `InteractionChannel` also
           * carries things that HAPPEN (a claim, a renewal, a proposal), which are not ways to
           * reach somebody and are not offered as one.
           */
          {
            CALL: t(ENUM_LABEL.InteractionChannel.CALL),
            EMAIL: t(ENUM_LABEL.InteractionChannel.EMAIL),
            WHATSAPP: t(ENUM_LABEL.InteractionChannel.WHATSAPP),
            VISIT: t(ENUM_LABEL.InteractionChannel.VISIT),
            PORTAL: t(ENUM_LABEL.InteractionChannel.PORTAL),
          },
        ),
      );
      // The import just wrote a batch, so the register below is stale the moment the panel appears.
      await loadBatches();
    } catch (err) {
      if (err instanceof ApiError && isMfaEnrolmentError(err)) {
        router.push('/settings/security');
        return;
      }
      setError(actionErrorText(err, t, 'impFailed'));
    } finally {
      setBusy(false);
    }
  }

  /**
   * Take the chosen file, and read its column headings out of the first line.
   *
   * ⚠️ THE HEADINGS ARE WHAT TURNS «type the column name» INTO «pick your column», which is what
   * ruling 2 item 10 asks for. ⛔ And a failure to read them is NOT an error the reader is shown:
   * the mapping falls back to text boxes and the file is still importable, because the heading
   * they would type is the same string either way.
   *
   * ⚠️ `split(',')` AND NOT A CSV PARSER. This reads a HEADING ROW to offer as options; a quoted
   * comma inside a heading would split one option into two, which is a worse option list and not
   * a wrong import -- the server parses the file itself. ⛔ Pulling a CSV library into the bundle
   * for the first line of a file is not a trade this screen needs to make.
   */
  async function chooseFile(next: File | null) {
    setFile(next);
    setHeadings([]);
    if (next === null) return;
    try {
      const text = await next.text();
      const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
      const cells = firstLine
        .split(',')
        .map((cell) => cell.trim().replace(/^"|"$/g, ''))
        .filter((cell) => cell.length > 0);
      setHeadings(cells);
    } catch {
      // Left empty on purpose: the mapping falls back to text boxes. See the note above.
    }
  }

  function downloadTemplate() {
    const { csv, headings } = buildImportTemplate({
      label: (field) => t(FIELD_LABEL[field]),
      requiredWord: t('commonRequired'),
      exampleWord: t('impTemplateExampleWord'),
      /*
       * 🔴 WALK FINDING A26 — «وسطر المثال يكتب «CORPORATE» … والجنسية رمز «JO»».
       *
       * ⛔ BOTH WORDS ARE SHIPPED: the type word is `ENUM_LABEL.CustomerType`'s own, which this
       * screen's heading already uses, and the country is the ISO register's `nameAr` for Jordan.
       * `translateImportValues` turns them back into `CORPORATE` and `JO` before the upload, so
       * ⛔ the api is not loosened and the database constraint still holds.
       */
      exampleCustomerType: t(ENUM_LABEL.CustomerType.CORPORATE),
      /*
       * ⚠️ AND THE NATIONALITY EXAMPLE IS STILL THE CODE — a REPORTED empty cell, not an oversight.
       *
       * `translateImportValues` accepts a country's Arabic NAME now, so «الأردن» in that cell
       * imports correctly. ⛔ But the example cannot SAY «الأردن»: the word lives in the ISO
       * register's `nameAr` (seed data the web does not import), and the i18n tree carries it only
       * inside longer phrases («البنك المركزي الأردني»). Slicing «الأردن» out of an adjective is
       * authoring a word, which decision 180 ruling 1 does not cover. ⟶ Reported in
       * `docs/questions-for-owner-after-77.md`: the example needs either a web-visible country
       * register or one word from her.
       */
      /*
       * 🔴 OWNER DECISION 214, ANSWER 12 — «الأردن» IN THE EXAMPLE ROW.
       *
       * It read `JO`, and the paragraph here recorded why: the word lives in the ISO
       * register's `nameAr`, which the web does not import, and the i18n tree carried it only
       * inside longer phrases — so slicing it would have been authoring a word. ⚠️ She has
       * written it, so it is a dictionary key now like every other word on this screen.
       */
      exampleNationality: t('impExampleNationality'),
    });
    // THE MAPPING IS PRE-FILLED FROM THE SAME CALL, not from a second copy of the
    // headings. `mapRows` matches on `header.indexOf(heading.trim())` — an exact
    // string — so a template whose columns nobody mapped is a template that
    // imports nothing, and two sources for one heading is how they drift.
    setMapping(headings);
    setTemplateTaken(true);
    // `charset=utf-8`, and the bytes already carry a BOM, because every heading is
    // Arabic and Excel on Windows reads a BOM-less UTF-8 CSV as mojibake. `parseCsv`
    // strips a leading BOM already, with a comment saying it survives an Excel
    // "Save as CSV" — so emitting one is both necessary and safe.
    const url = URL.createObjectURL(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ibms-customer-import-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  if (isLoading) return <main style={pageStackStyle}>{t('impLoading')}</main>;

  if (!canImport) {
    return (
      <main style={pageStackStyle}>
        <PageHeader title={t('impHeading')} />
        <p role="alert" style={errorStyle}>
          {permissionRefusal(t, 'impRefusalAct', 'customer.bulk-import')}
        </p>
      </main>
    );
  }

  return (
    <main style={pageStackStyle}>
      <PageHeader title={t('impHeading')} />
      <p style={{ color: 'var(--ink-secondary)', maxWidth: '50rem' }}>
        {t('impIntro')}
      </p>

      <Form
        labels={{  }}
       
        style={sectionStyle}
        data-testid="customer-import-form"
        onValidSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {/*
          * 🔴 FOUR STEPS, NOT ONE FIELDSET — OWNER DECISION 199 RULING 2, ITEM 10: «It has no
          * design: a raw «Choose File / No file chosen», fields overlapping. Build it as steps:
          * download template → choose file → map columns → preview → import.»
          *
          * `docs/message-72-shots/baseline-settings-customer-import.png` is literally that: a bare
          * `<input type="file">` with the browser's own English button, and eight bare
          * `<label><input>` pairs laid out by nothing, so every label sat ON TOP of the box beside
          * it. The whole import -- a thing done in a sequence -- was one undifferentiated block.
          *
          * ⚠️ THE CHAIN IS DERIVED FROM STATE rather than from a step counter, so it cannot
          * disagree with the screen: a step is `done` when the thing it asks for is true. ⛔ No
          * `currentStep` variable to keep in sync -- that is a second home for one fact.
          */}
        <Stepper
          steps={[
            {
              label: t('impTemplateButton'),
              state: templateTaken ? 'done' : 'current',
              testId: 'import-step-template',
              onSelect: () => setShownStep(0),
            },
            {
              label: t('impFileLabel'),
              state: file !== null ? 'done' : templateTaken ? 'current' : 'todo',
              testId: 'import-step-file',
              onSelect: () => setShownStep(1),
            },
            {
              label: t('impMappingHeading'),
              state:
                file !== null && missingRequired.length === 0
                  ? 'done'
                  : file !== null
                    ? 'current'
                    : 'todo',
              testId: 'import-step-mapping',
              onSelect: () => setShownStep(2),
            },
            {
              label: t('impSubmit'),
              state: result !== null ? 'done' : 'todo',
              testId: 'import-step-import',
              onSelect: () => setShownStep(3),
            },
          ]}
          stateLabels={{
            skipped: t('commonStageSkipped'),
            done: t('commonStageDone'),
            current: t('commonStageCurrent'),
            todo: t('commonStageTodo'),
          }}
          pathLabel={t('impUploadLegend')}
          data-import-steps
        />

        {shownStep === 0 && (
        <Card title={t('impTemplateButton')}>
          {/* THE TEMPLATE COMES FIRST, because chronologically it does: the owner opened this
              screen with no CSV to give it. «لما أجيت أضيف ملف ما عندي واحد بصيغة csv… احنا
              احكينا مش رح يطلع من النظام زي قالب عشان المكتب يعبّيه بمعلومات عملائه كاملين و
              يرفعهم مرة وحدة». Downloading it also FILLS THE MAPPING below, so the round trip
              needs no mapping step at all. */}
          <Button
            variant="secondary"
            onClick={downloadTemplate}
            data-testid="import-template-download"
          >
            {t('impTemplateButton')}
          </Button>
        </Card>
        )}

        {shownStep === 1 && (
        <Card title={t('impFileLabel')}>
          {/*
            * ⚠️ THE NATIVE CONTROL IS HIDDEN AND A `Button` DRIVES IT, because `<input
            * type="file">` renders the BROWSER'S OWN button with the BROWSER'S OWN English words
            * («Choose File», «No file chosen») and no stylesheet can reach them. That is the one
            * control on this screen a reader cannot be given in Arabic any other way.
            *
            * ⛔ The input is still in the DOM and still `required` -- it is the control, and
            * `customer-import.spec.ts` sets files on it. Hiding it visually is not removing it.
            */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => void chooseFile(e.target.files?.[0] ?? null)}
            required
            data-testid="import-file"
            style={visuallyHiddenFileInput}
            aria-label={t('impFileLabel')}
          />
          <div style={importFileRowStyle}>
            <Button
              variant="secondary"
              onClick={() => fileInputRef.current?.click()}
              data-testid="import-file-choose"
            >
              {t('impFileChoose')}
            </Button>
            <span data-testid="import-file-name" style={importFileNameStyle}>
              {file === null ? t('impFileNone') : file.name}
            </span>
          </div>
        </Card>
        )}

        {shownStep === 2 && (
        <Card title={t('impMappingHeading')}>
          {/*
            ⚠️ THE INTRO FOLLOWS THE CONTROL, on the SAME condition. The shipped sentence says
            «اكتب» — type — which is right for the fallback text box and wrong beside a picker, and
            §0c names that picker by contrast with «a box to type a header into». A card that shows
            one and says the other is the two-copies-disagreeing defect inside one block.
          */}
          <p style={importHintStyle}>
            {/*
              ⚠️ TWO `t()` CALLS, NOT ONE `t()` OVER A TERNARY OF KEYS. `check:hardcoded-english`
              refuses the second shape by name — a bare quoted string in markup is what it is
              written to find, and it cannot tell a dictionary KEY from a sentence. The same call
              message 70 made for `railToggleLabel`, and the gate's own self-test says «a ternary
              of TRANSLATED calls is clean».
            */}
            {headings.length > 0
              ? t('impMappingIntroPicked')
              : t('impMappingIntro')}
          </p>

          {/*
            * 🔴 A TABLE OF «our field · their column», WHICH IS WHAT RULING 2 ITEM 10 ASKS FOR.
            * It was eight bare label/input pairs in a row, which is why they overlapped.
            *
            * ⚠️ AND THE COLUMN IS A PICKER WHEN THE FILE'S HEADINGS ARE KNOWN. `chooseFile` reads
            * the first line of the chosen CSV, so the office picks from the columns their own file
            * actually has instead of retyping a heading and discovering the typo at import time.
            * ⛔ It falls back to a text box when the headings could not be read -- an empty picker
            * would be a control that cannot be used, and the file is still importable by typing.
            */}
          <Table>
            <thead>
              <tr>
                <Th>{t('impMappingOurField')}</Th>
                <Th>{t('impMappingTheirColumn')}</Th>
              </tr>
            </thead>
            <tbody>
              {IMPORT_FIELDS.map((field) => (
                <Tr key={field}>
                  <Td>
                    {t(FIELD_LABEL[field])}
                    {IMPORT_REQUIRED_FIELDS.includes(field) ? ' *' : ''}
                  </Td>
                  <Td>
                    {headings.length > 0 ? (
                      <Select
                        value={mapping[field] ?? ''}
                        aria-label={t(FIELD_LABEL[field])}
                        onChange={(e) =>
                          setMapping((prev) => ({ ...prev, [field]: e.target.value }))
                        }
                        data-testid={`import-map-${field}`}
                      >
                        <option value="">{t('impMappingUnmapped')}</option>
                        {headings.map((heading) => (
                          <option key={heading} value={heading}>
                            {heading}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <TextInput
                        value={mapping[field] ?? ''}
                        aria-label={t(FIELD_LABEL[field])}
                        onChange={(e) =>
                          setMapping((prev) => ({ ...prev, [field]: e.target.value }))
                        }
                        data-testid={`import-map-${field}`}
                      />
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>

          {missingRequired.length > 0 && (
            <p style={importHintStyle} data-testid="import-missing-required">
              {t('impMissingRequired', {
                fields: missingRequired
                  .map((field) => t(FIELD_LABEL[field]))
                  .join(', '),
              })}
            </p>
          )}
        </Card>
        )}

        {error !== null && <ErrorState title={error} />}

        {/*
          🔴 THE SUBMIT IS THE FOURTH STEP'S OWN CARD, NOT A BUTTON UNDER EVERYTHING — §0c.
          The chain already named a fourth step and nothing was behind it: the submit sat at the
          foot of a page that showed all three other steps at once, so the chain's last link
          pointed at a control the reader was already looking at.
        */}
        {shownStep === 3 && (
          <Card title={t('impSubmit')}>
            <p style={importHintStyle}>{t('impSubmitIntro')}</p>
            <Button
              type="submit"
              variant="primary"
              disabled={busy || file === null || missingRequired.length > 0}
              disabledReason={t('impSubmitNeedsMapping')}
              data-testid="import-submit"
            >
              {busy ? t('impImporting') : t('impSubmit')}
            </Button>
          </Card>
        )}

        {/*
          🔴 «السابق / التالي» — §0c's own words, and the only way through a stepped screen.

          ⚠️ «التالي» IS DISABLED WITH A REASON RATHER THAN HIDDEN, because the reason is the whole
          content of this step: a reader who has chosen no file needs to be told that is what is
          missing, and a control that vanishes teaches nothing. `Button`'s `disabledReason` is the
          shape this product already uses for exactly that.

          ⛔ AND THE FIRST STEP'S «السابق» IS ABSENT, not disabled: there is nothing before it, so a
          greyed control would be a promise about a step that does not exist.
        */}
        <div style={importStepNavStyle} data-import-step-nav>
          {shownStep > 0 ? (
            <Button
              variant="ghost"
              onClick={() => setShownStep((n) => n - 1)}
              data-testid="import-step-previous"
            >
              {t('commonPrevious')}
            </Button>
          ) : null}
          {shownStep < 3 ? (
            <Button
              variant="secondary"
              onClick={() => setShownStep((n) => n + 1)}
              disabled={!stepSatisfied(shownStep)}
              disabledReason={t(STEP_BLOCKED[shownStep])}
              data-testid="import-step-next"
            >
              {t('commonNext')}
            </Button>
          ) : null}
        </div>
      </Form>

      {result !== null && (
        <section style={sectionStyle} data-testid="import-result">
          <h2>{t('impResultHeading', { fileName: result.fileName })}</h2>
          <p data-testid="import-counts">
            {t('impResultCounts', {
              imported: String(result.imported),
              total: String(result.totalDataRows),
              rejected: String(result.rejected),
            })}
          </p>

          {/* Reported APART from the rejections, and as work rather than as an error: the row was
              imported and its match is in the sanctions queue. */}
          <p data-testid="import-screening">
            {result.screeningFlagged === 0
              ? t('impScreeningClear', { screened: String(result.screened) })
              : t('impScreeningFlagged', {
                  screened: String(result.screened),
                  flagged: String(result.screeningFlagged),
                })}
          </p>

          {/*
            THE CRASH THIS REPLACES. This read `result.rejections.length +
            result.failures.length`, and Phase 2 item 1 had replaced both of those with one `issues`
            list carrying a `kind` — so both were `undefined`, and the panel threw during render on
            EVERY SUCCESSFUL IMPORT. The rows went in; the report on them died.

            Nothing caught it for three weeks and the reasons are both worth keeping. TypeScript
            cannot check an interface a screen declares by hand over an HTTP response. And the
            Playwright fixture SUPPLIED THE OLD FIELDS ITSELF, so the suite was green against a
            shape the server had stopped sending — a mock cannot drop a field the api dropped.
            `packages/db/prisma/legacy-import-shape-parity.spec.ts` is the answer to both: it is the
            only place that can read the api's declaration and this one together.
          */}
          {result.issues.length > 0 && (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <Th>{t('impColLine')}</Th>
                    <Th>{t('impColReason')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {/* ONE table for all three kinds, because to the person fixing the file they are
                      the same sitting — but the KIND leads each reason, because a duplicate needs an
                      identity decision and bad data needs a typo fixed, and the api's own comment
                      says that distinction decays the moment it becomes prose. Each row keeps the
                      line number the office sees in their own spreadsheet, which is why the API
                      counts the header as line 1. */}
                  {result.issues.map((row, i) => (
                    <Tr
                      key={`${row.lineNumber}-${i}`}
                      data-import-issue={row.lineNumber}
                      data-import-issue-kind={row.kind}
                    >
                      <Td>{row.lineNumber}</Td>
                      <Td>
                        {kindLabel(row.kind)} — {row.detail}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/*
        THE DURABLE REPORT — owner decision 43, and recorded as a defect on 2026-10-02: *"DEFECT 2:
        THE DURABLE REPORT HAS NO SCREEN"*. `batchId`, both batch routes and the
        DUPLICATE-versus-BAD_DATA split all worked, were proven over real HTTP, and nothing reachable
        by clicking read any of them. So an officer who imported 2,000 rows read its refusals ONCE —
        in a panel that then threw.

        Each past import renders the SAME two sentences the office was shown on the day, which is a
        derivation rather than a shortcut: `impResultCounts` and the two screening sentences already
        exist, already say exactly this, and reusing them means a reader cannot be told two different
        things about one import. The file name is the BUTTON that opens the lines — no new label, and
        the counts beside it are the affordance that says there is something to open.
      */}
      <Card title={t('impPastHeading')} data-testid="import-register">
        {batchesError !== null ? (
          <ErrorState title={batchesError} data-testid="import-register-error" />
        ) : batches === null ? (
          <SkeletonList rows={4} label={t('impLoading')} />
        ) : batches.length === 0 ? (
          <p
            data-testid="import-register-none"
            style={{ color: 'var(--ink-secondary)' }}
          >
            {t('impPastNone')}
          </p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {batches.map((b) => (
              <li
                key={b.id}
                data-import-batch={b.fileName}
                style={{
                  borderBottom: '1px solid var(--border-subtle)',
                  padding: '0.6rem 0',
                }}
              >
                <button
                  type="button"
                  aria-expanded={openBatch === b.id}
                  data-testid={`import-batch-open-${b.fileName}`}
                  onClick={() => {
                    if (openBatch === b.id) {
                      setOpenBatch(null);
                      setOpenIssues(null);
                      return;
                    }
                    setOpenBatch(b.id);
                    setOpenIssues(null);
                    void (async () => {
                      try {
                        const full = await getImportBatch(b.id);
                        setOpenIssues(full.issues);
                      } catch (err) {
                        setBatchesError(
                          actionErrorText(err, t, 'impPastLoadError'),
                        );
                      }
                    })();
                  }}
                >
                  {b.fileName}
                </button>{' '}
                <span style={{ color: 'var(--ink-secondary)' }}>
                  {formatDate(b.startedAt, language)}
                </span>
                {/* THE SAME SENTENCES THE OFFICE SAW ON THE DAY. `refused` is the batch row's own
                    column name for what the import response calls `rejected`. */}
                <p style={{ margin: '0.25rem 0 0' }}>
                  {t('impResultCounts', {
                    imported: String(b.imported),
                    total: String(b.totalDataRows),
                    rejected: String(b.refused),
                  })}
                </p>
                <p style={{ margin: 0, color: 'var(--ink-secondary)' }}>
                  {b.needsReview === 0
                    ? t('impScreeningClear', { screened: String(b.screened) })
                    : t('impScreeningFlagged', {
                        screened: String(b.screened),
                        flagged: String(b.needsReview),
                      })}
                </p>
                {openBatch === b.id ? (
                  openIssues === null ? (
                    <SkeletonList rows={4} label={t('impLoading')} />
                  ) : openIssues.length === 0 ? (
                    <p style={{ color: 'var(--ink-secondary)' }}>
                      {t('impScreeningClear', { screened: String(b.screened) })}
                    </p>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table
                        data-testid={`import-batch-issues-${b.fileName}`}
                        style={{ width: '100%', borderCollapse: 'collapse' }}
                      >
                        <thead>
                          <tr>
                            <Th>
                              {t('impColLine')}
                            </Th>
                            <Th>
                              {t('impColReason')}
                            </Th>
                          </tr>
                        </thead>
                        <tbody>
                          {openIssues.map((row, i) => (
                            <Tr
                              key={`${row.lineNumber}-${i}`}
                              data-import-issue={row.lineNumber}
                              data-import-issue-kind={row.kind}
                            >
                              <Td>{row.lineNumber}</Td>
                              <Td>
                                {kindLabel(row.kind)} — {row.detail}
                              </Td>
                            </Tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </main>
  );
}
