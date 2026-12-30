'use client';

import { ClaimStaleUndecidedNote } from '../../../components/claim/ClaimStaleUndecidedNote';
import { OfficeValueHistory } from '../../../components/compliance/OfficeValueHistory';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { useLanguage } from '../../../lib/i18n/language-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { useFieldErrors } from '../../../lib/i18n/use-field-errors';
import {
  declareOfficeLegalValue,
  listLegalValuesInForce,
  type LegalValueRow,
} from '../../../lib/compliance-risk/legal-value-api';
import {
  Badge,
  Button,
  DateInput,
  ErrorState,
  Field,
  FormCell,
  FormGrid,
  SidePanel,
  Spinner,
  TextArea,
  TextInput,
  Form,
} from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { ListPage } from '../../../components/templates';
import {
  formatDate,
  formatMoney,
  formatNumber,
} from '../../../lib/i18n/format';
import { figureWithUnit } from '../../../lib/legal-value/legal-value-unit';
import {
  legalValuesFigureStyle,
  legalValuesFooterStyle,
  officeValuesReminderNoteStyle,
  officeValuesReminderRowStyle,
  officeValuesReminderStyle,
} from '../../../components/compliance/legal-values.styles';
import {
  OFFICE_SUPPLIED_CODES,
  type OfficeSuppliedCode,
} from '../../../lib/compliance-risk/office-supplied-values';

/**
 * 🔴 «أرقام يقرّرها مكتبك» — OWNER DECISION 138, with decision 173 rows 7–12 for every word.
 *
 * «القيم الثلاث التي لم يصدرها البنك المركزي يُدخلها المكتب من شاشة واحدة في مديول ١، والنظام
 * ينبّه المكتب بكل ما عليه أن يعبّيه أو يقرّره بيده قبل أن يبدأ العمل.»
 *
 * ## THE THREE FIGURES THE INSTRUMENT DEFERS, AND WHY THEY HAVE NO ROW UNTIL AN OFFICE ACTS
 *
 * Decision 123's third form: the instrument DEFERS these to a Central Bank decision that has not
 * been issued, so each office supplies its own — with its own reference and its own date, under
 * its own permission. MEASURED on dev, 2 December 2026: thirteen `LegalValue` rows, all
 * `INSTRUMENT`, and **all three office codes have no row at all**. ⟶ So the screen cannot be a
 * list of rows: it is a list of the three CODES from the catalogue, each either filled or not.
 *
 * ## ⛔ AND IT WARNS WITHOUT BLOCKING, WHICH IS DECISION 126's RULE AND HER ROW 12
 *
 * «المكتب يعمل قبل أن تُعبّأ، لكنها تلزم ليمشي المكتب كله على ما قرّره.» An empty value is DORMANT
 * (decision 123 criterion 6): no exemption rests on it, nothing is refused because of it, and no
 * alert is built on it. The reminder is information, not a gate — which is why this screen has no
 * blocking state at all.
 *
 * ## 🔴 THE THREE NAMES ARE HERS, AND THE SCREEN WOULD NOT HAVE SHIPPED WITHOUT THEM
 *
 * Decision 173 row 9: «أسماء الأرقام الثلاثة **تُؤخَذ بحرفها من ورقة القرار ١٢٣** … **ولا يُركَّب
 * اسم جديد**». All three are sliced from decision 123's own sentence and re-sliced at test time.
 * ⚠️ Contrast the PROVIDER screen one route over, where nine of thirteen figures have no Arabic
 * name and the row is identified by its article instead — that is a reported empty cell, and this
 * screen does not have it.
 *
 * ## ⚠️ IT LANDS BEHIND A GATE NO SEEDED ROLE HOLDS, AND THAT IS DELIBERATE
 *
 * MEASURED against the fixture generated from the seeded database: `legal-value.declare` and
 * `legal-value.read` hold ZERO grants across all twelve seeded roles. So in a real office this
 * screen is unreachable until the office grants the code — which is decision 138 ruling 4 in her
 * own words («من لا يحمل الصلاحية لا يرى التنبيه ولا الشاشة») and the standing rule that ⛔ no
 * role is granted a code to make a screen work (module-1 paper §٧.٣).
 *
 * ⟶ REPORTED rather than fixed by a grant: decision 181 ruling 1's precedent is that a grant with
 *   no word behind it does not ship, and nothing in decision 138 or 173 names a holder.
 */
export default function OfficeLegalValuesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();

  const [rows, setRows] = useState<LegalValueRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [filling, setFilling] = useState<OfficeSuppliedCode | null>(null);
  /** The figure whose declarations are being read in the side panel (module 8). */
  const [reading, setReading] = useState<OfficeSuppliedCode | null>(null);
  const [readError, setReadError] = useState<string | null>(null);

  const errors = useFieldErrors({
    numericValue: t('officeValuesValue'),
    dateValue: t('officeValuesValue'),
    sourceReference: t('officeValuesReference'),
    effectiveFrom: t('officeValuesEffectiveFrom'),
    note: t('officeValuesNote'),
  });

  const [value, setValue] = useState('');
  const [reference, setReference] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const next = await listLegalValuesInForce();
      setRows(next);
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        /*
         * ⚠️ THE READ IS `legal-value.read` AND THE WRITE IS `legal-value.declare`, so a reader
         * holding only the read gets the screen with no «عبّئه الآن» control — the split
         * `/settings/roles` makes with `role.read`, and for the same reason: somebody who may see
         * what the office decided but not change it is better served read-only than refused.
         */
        isPermissionRefused(err)
          ? permissionRefusal(t, 'officeValuesRefusalAct', 'legal-value.read')
          : actionErrorText(err, t, 'officeValuesLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load]);

  if (isLoading || !user) return null;

  const canDeclare = hasPermission(user, 'legal-value.declare');

  /**
   * THIS OFFICE'S OWN ROW for one code, or null.
   *
   * ⛔ `organizationId !== null` IS LOAD-BEARING. `GET /legal-values` returns the provider's rows
   * AND this office's together — the tenant extension's declared read-widening for this model —
   * so a lookup by code alone would match an instrument figure and report the office as having
   * decided something it never did.
   */
  function officeRowFor(code: string): LegalValueRow | null {
    return (
      rows?.find((r) => r.code === code && r.organizationId !== null) ?? null
    );
  }

  const unfilled = OFFICE_SUPPLIED_CODES.filter(
    (c) => officeRowFor(c.code) === null,
  );

  function close() {
    // Every path out goes through here — the `set-state-in-effect` lesson, as on the sibling.
    setFilling(null);
    errors.clear();
    setValue('');
    setReference('');
    setEffectiveFrom('');
    setNote('');
  }

  function openFill(code: OfficeSuppliedCode) {
    setFilling(code);
    errors.clear();
    setValue('');
    setReference('');
    setEffectiveFrom('');
    setNote('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (filling === null) return;
    setBusy(true);
    errors.clear();
    try {
      await declareOfficeLegalValue({
        code: filling.code,
        /*
         * ⚠️ THE `name` SENT IS THE CATALOGUE'S ENGLISH, NOT HER ARABIC. The DTO requires one and
         * the column is documented «English only»; her Arabic is what this SCREEN renders, from
         * the dictionary. Sending the Arabic would put it in a column every other row holds
         * English in, and the screen would then have two sources for one name.
         */
        name: filling.englishName,
        kind: filling.kind,
        ...(filling.kind === 'DATE'
          ? { dateValue: value.trim() }
          : value.trim() === ''
            ? {}
            : { numericValue: value.trim() }),
        sourceReference: reference.trim(),
        effectiveFrom: effectiveFrom.trim(),
        ...(note.trim() === '' ? {} : { note: note.trim() }),
      });
      close();
      await load();
    } catch (err) {
      errors.capture(err, 'officeValuesLoadError');
    } finally {
      setBusy(false);
    }
  }

  /**
   * 🔴 WALK 2 ROW 55 — «القيمة القانونية بلا وحدة (٧ ماذا؟)», AND THIS IS THE SIBLING SCREEN.
   *
   * She read it on `/provider-legal-values`; this is the office's own register of the three
   * figures the instrument defers to it, and it printed the numeral alone for the same reason —
   * `row.kind` was on the wire and the function never read it. ⛔ Fixing one of the two would
   * leave the next reader with two registers that state a figure differently.
   *
   * ⚠️ ONE IMPLEMENTATION: `figureWithUnit` is the shared mapping, and `MONEY_JOD` branches ahead
   * of it because `formatMoney` writes the currency itself.
   */
  function figureOf(row: LegalValueRow): string {
    if (row.dateValue !== null) return formatDate(row.dateValue, language);
    if (row.numericValue === null) return '—';
    if (row.kind === 'MONEY_JOD') {
      return formatMoney(row.numericValue, language);
    }
    return figureWithUnit(
      formatNumber(Number(row.numericValue), language),
      row.kind,
      t,
    );
  }

  return (
    <main style={pageStackStyle}>
      {/*
       * `ListPage` — owner decision 195 ruling 1.
       *
       * ⚠️ AND THE WORKLIST'S TEMPLATE COLUMN IS CORRECTED, which is a measurement rather than a
       * liberty — the `/company-record` precedent. My transcription filed this route under
       * `SettingsPage`, and that template is a TAB STRIP over several panels: this screen is ONE
       * table of the figures decision 123 defers to the office, with a side panel that fills one.
       * A strip of a single tab is noise, and `SettingsPage.activeTab` is not even nullable.
       *
       * ⛔ `createAction={null}`: the rows are `OFFICE_SUPPLIED_CODES`, a FIXED set the instrument
       * defines. Nothing is created here — a figure is DECLARED against a code that already
       * exists, which is what the row's own panel is for.
       *
       * ⛔ NO STAGES: a legal value is filled or it is not, and that is the figure column's own
       * badge. There is no position anybody walks one along.
       */}
      <ListPage
        title={t('officeValuesHeading')}
        description={t('officeValuesIntro')}
        createAction={null}
        above={
          <>
            {/*
              🔴 THE LOAD ERROR IS THE LIST'S, NOT BOTH. `Pipeline` renders `loadError`
              itself, so passing it here as well printed the refusal TWICE — decision 153
              ruling 1's two copies in one viewport, and `legal-values.spec.ts` caught it as
              a strict-mode violation on a sentence that should appear once.
            */}
            {!loadError && rows === null ? (
              <Spinner label={t('officeValuesHeading')} />
            ) : null}
            {/*
             * 🔴 HER ROW 10's REMINDER — «على مكتبك أن يقرّر هذه بنفسه».
             *
             * ⛔ IT RENDERS ONLY WHILE SOMETHING IS UNFILLED, which is the difference between a reminder
             * and wallpaper: decision 131's own mark records that a notice an office sees every day is a
             * notice its administrator learns to dismiss, and «the mark only works while it is rare».
             *
             * ⚠️ AND IT IS NOT AN `<ErrorState>` OR A REFUSAL. Decision 126's rule is «ينبّه ولا يمنع»,
             * and her row 12 says it out loud: the office works before these are filled.
             */}
            {rows !== null && unfilled.length > 0 ? (
              <section
                style={officeValuesReminderStyle}
                role="note"
                aria-label={t('officeValuesReminderHeading')}
                data-office-values-reminder="true"
              >
                <strong>{t('officeValuesReminderHeading')}</strong>
                {unfilled.map((c) => (
                  <div key={c.code} style={officeValuesReminderRowStyle}>
                    <span>{t(c.labelKey)}</span>
                    <span style={officeValuesReminderRowStyle}>
                      <Badge tone="warning">{t('officeValuesNotFilled')}</Badge>
                      {/*
                       * ⛔ THE WAY IN APPEARS ONLY FOR A HOLDER OF THE WRITE. Without it the control
                       * would be one that answers 403 — decision 170's empty-beneath-its-own-gate
                       * defect, and the measured reason `/customers`' owner filter renders conditionally.
                       */}
                      {canDeclare ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openFill(c)}
                        >
                          {t('officeValuesFillNow')}
                        </Button>
                      ) : null}
                    </span>
                  </div>
                ))}
                <p style={officeValuesReminderNoteStyle}>
                  {t('officeValuesReminderNote')}
                </p>
              </section>
            ) : null}
            {/*
             * ⚠️ AND WHEN ALL THREE ARE FILLED THE SCREEN SAYS SO, rather than rendering nothing.
             *
             * This is NOT an empty state — the table below has three rows. It is the answer to «is my
             * office done here», which a reader who arrived from the reminder came to ask, and silence
             * reads as «the reminder failed to load».
             */}
            {rows !== null && unfilled.length === 0 ? (
              <p style={officeValuesReminderNoteStyle}>
                {t('officeValuesAllFilled')}
              </p>
            ) : null}
          </>
        }
        list={{
          testId: 'office-values',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('officeValuesValue'),
            t('officeValuesEffectiveFrom'),
            t('officeValuesReference'),
          ],
          rows:
            /*
             * 🔴 `null`, NOT `[]` — AND THAT WAS A FOUR-STATES DEFECT IN EVERY CONVERSION
             * THIS MESSAGE MADE. `Pipeline` renders `labels.busy` while `rows` is `null` and
             * the empty sentence when it is an empty ARRAY, so passing `[]` for a list that
             * has not arrived told the reader THERE ARE NONE — a false claim, and the
             * loading state the frontend directive requires, gone.
             *
             * ⚠️ Found by eslint naming `SkeletonList` as an unused import on `/complaints`:
             * the old render had a loading branch, the new one had quietly dropped it.
             */
            rows === null
              ? null
              : OFFICE_SUPPLIED_CODES.map((c) => {
                  const row = officeRowFor(c.code);
                  return {
                    id: c.code,
                    name: t(c.labelKey),
                    /* The row opens what the office declared for this figure: the list reads only
                       what is in force today. */
                    onOpen: () => {
                      setReadError(null);
                      setReading(c);
                    },
                    cells: [
                      row === null ? (
                        <Badge tone="warning">
                          {t('officeValuesNotFilled')}
                        </Badge>
                      ) : (
                        <span style={legalValuesFigureStyle}>
                          {figureOf(row)}
                        </span>
                      ),
                      row === null
                        ? t('commonEmptyField')
                        : formatDate(row.effectiveFrom, language),
                      row?.sourceReference ?? t('commonEmptyField'),
                    ],
                  };
                }),
          loadError,
          /* ⚠️ ONE PAGE, STATED: the rows ARE the instrument's fixed code list. */
          page: 0,
          pageSize: OFFICE_SUPPLIED_CODES.length,
          total: OFFICE_SUPPLIED_CODES.length,
          onPageChange: () => undefined,
          labels: {
            name: t('officeValuesHeading'),
            /* ⛔ NO `stage`, NO `daysInStage` AND NO `action` COLUMN. A row's name opens what the
             * office declared for it, to READ (module 8).
             *
             * 🔴 AND THE MISSING ACTION IS REPORTED RATHER THAN BUILT, which is the sharper half.
             * Measured: `openFill` has exactly ONE caller — the reminder's «fill now» control,
             * which renders only while a value is UNFILLED. So once a figure is declared there is
             * no way back into the panel, and an office whose legal figure CHANGES cannot record
             * the new one from this screen, even though `declareOfficeLegalValue` posts an
             * `effectiveFrom` and the api would accept a later declaration.
             *
             * ⛔ NOT FIXED HERE. Whether an office may supersede a declared legal value, and on
             * what evidence, is a decision about a legal register rather than a layout question —
             * and the sibling path says the owner has already weighed exactly this hazard:
             * `correctInstrumentLegalValue`'s own header refuses a field for the effective date
             * «a field for it would let somebody "correct" a figure into a different period».
             * ⟶ Reported, with the one-caller measurement, for her to rule on.
             */
            empty: t('officeValuesHeading'),
            stripLabel: t('officeValuesHeading'),
            terminalStripLabel: t('officeValuesHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('officeValuesHeading'),
          },
        }}
      />

      {/* Decision 229 answer 10 — one more value the office decides, said while it is empty. */}
      <ClaimStaleUndecidedNote />

      <SidePanel
        open={reading !== null}
        heading={reading === null ? '' : t(reading.labelKey)}
        closeLabel={t('officeValuesHistoryClose')}
        onClose={() => setReading(null)}
        testId="office-value-history-panel"
        error={readError}
      >
        {reading === null ? null : (
          <OfficeValueHistory
            code={reading.code}
            inForceId={officeRowFor(reading.code)?.id ?? null}
            figureOf={figureOf}
            onLoadError={setReadError}
          />
        )}
      </SidePanel>

      <SidePanel
        open={filling !== null}
        heading={filling === null ? '' : t(filling.labelKey)}
        closeLabel={t('officeValuesCancel')}
        onClose={close}
        testId="office-value-panel"
        footer={
          <div style={legalValuesFooterStyle}>
            <Button variant="secondary" onClick={close}>
              {t('officeValuesCancel')}
            </Button>
            <Button
              variant="primary"
              loading={busy}
              onClick={(e) => void submit(e)}
            >
              {t('officeValuesSave')}
            </Button>
          </div>
        }
      >
        <Form
          labels={{
            note: t('officeValuesNote'),
            sourceReference: t('officeValuesReference'),
            effectiveFrom: t('officeValuesEffectiveFrom'),
            numericValue: t('officeValuesValue'),
          }}
          onValidSubmit={(e) => void submit(e)}
        >
          {errors.banner ? <p role="alert">{errors.banner}</p> : null}
          <FormGrid>
            <FormCell span={6}>
              <Field
                name="numericValue"
                label={t('officeValuesValue')}
                error={
                  errors.fieldError('numericValue') ??
                  errors.fieldError('dateValue')
                }
              >
                {/* 🔴 A COMPUTED `type` IS STILL A NATIVE DATE INPUT — message 74 row 7j.
                    `check:native-date-inputs` is at budget ZERO and matches a LITERAL
                    `type="date"`, so this expression shipped the browser's own `mm/dd/yyyy` on an
                    Arabic page and the gate reported nothing. */}
                {(props) =>
                  filling?.kind === 'DATE' ? (
                    <DateInput
                      {...props}
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                    />
                  ) : (
                    <TextInput
                      {...props}
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                    />
                  )
                }
              </Field>
            </FormCell>
            <FormCell span={6}>
              <Field
                name="effectiveFrom"
                label={t('officeValuesEffectiveFrom')}
                error={errors.fieldError('effectiveFrom')}
                required
              >
                {(props) => (
                  <DateInput
                    {...props}
                    value={effectiveFrom}
                    onChange={(e) => setEffectiveFrom(e.target.value)}
                    required
                  />
                )}
              </Field>
            </FormCell>
            {/*
             * 🔴 DECISION 123's SECOND CONDITION, AND A DATABASE CHECK ENFORCES IT TOO.
             *
             * The office's own reference for what it declared. Without one the row asserts a
             * legal value on nobody's authority, which is the state decision 123 exists to make
             * impossible: the system never says *this is the legal ceiling*, it says *this is the
             * ceiling your office declared, and here is who declared it and from what*.
             */}
            <FormCell span={12}>
              <Field
                name="sourceReference"
                label={t('officeValuesReference')}
                hint={t('officeValuesReferenceHint')}
                error={errors.fieldError('sourceReference')}
                required
              >
                {(props) => (
                  <TextInput
                    {...props}
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    required
                  />
                )}
              </Field>
            </FormCell>
            <FormCell span={12}>
              <Field
                name="note"
                label={t('officeValuesNote')}
                error={errors.fieldError('note')}
              >
                {(props) => (
                  <TextArea
                    {...props}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={3}
                  />
                )}
              </Field>
            </FormCell>
          </FormGrid>
        </Form>
      </SidePanel>
    </main>
  );
}
