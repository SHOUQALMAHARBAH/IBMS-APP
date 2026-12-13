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
} from '../../../../components/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, isMfaEnrolmentError } from '../../../../lib/auth/api-client';
import { hasPermission } from '../../../../lib/auth/permissions';
import { useAuth } from '../../../../lib/auth/auth-context';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { formatDate } from '../../../../lib/i18n/format';
import { pageStackStyle, sectionStyle } from '../../../../components/lead/lead.styles';
import {
  importFileNameStyle,
  importFileRowStyle,
  importHintStyle,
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
      setResult(await importCustomers(file, trimmed));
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

      <form
        style={sectionStyle}
        data-testid="customer-import-form"
        onSubmit={(event) => {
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
            },
            {
              label: t('impFileLabel'),
              state: file !== null ? 'done' : templateTaken ? 'current' : 'todo',
              testId: 'import-step-file',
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
            },
            {
              label: t('impSubmit'),
              state: result !== null ? 'done' : 'todo',
              testId: 'import-step-import',
            },
          ]}
          stateLabels={{
            done: t('commonStageDone'),
            current: t('commonStageCurrent'),
            todo: t('commonStageTodo'),
          }}
          pathLabel={t('impUploadLegend')}
          data-import-steps
        />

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

        <Card title={t('impMappingHeading')}>
          <p style={importHintStyle}>{t('impMappingIntro')}</p>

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

        {error !== null && <ErrorState title={error} />}

        <Button
          type="submit"
          disabled={busy || file === null || missingRequired.length > 0}
          data-testid="import-submit"
        >
          {busy ? t('impImporting') : t('impSubmit')}
        </Button>
      </form>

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
