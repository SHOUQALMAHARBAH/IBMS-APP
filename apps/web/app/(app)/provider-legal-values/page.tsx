'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { useLanguage } from '../../../lib/i18n/language-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { ApiError } from '../../../lib/auth/api-client';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { useFieldErrors } from '../../../lib/i18n/use-field-errors';
import {
  correctInstrumentLegalValue,
  declareInstrumentLegalValue,
  listInstrumentLegalValues,
  type LegalValueKind,
  type LegalValueRow,
} from '../../../lib/compliance-risk/legal-value-api';
import {
  Badge,
  Button,
  DateInput,
  Field,
  FormCell,
  FormGrid,
  Hint,
  Select,
  SidePanel,
  Spinner,
  TextArea,
  TextInput,
  Form,
} from '../../../components/ui';
import { CentralBankContactCard } from '../../../components/customer-service/CentralBankContactCard';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { ListPage } from '../../../components/templates';
import { formatDate, formatMoney, formatNumber } from '../../../lib/i18n/format';
import { figureWithUnit } from '../../../lib/legal-value/legal-value-unit';
import {
  listStatutoryDeadlinePlaces,
  type StatutoryDeadlinePlace,
} from '../../../lib/sla/sla-policy-api';
import {
  legalValuesFooterStyle,
  legalValuesIntroStyle,
} from '../../../components/compliance/legal-values.styles';

/**
 * 🔴 «الأرقام القانونية» — OWNER DECISION 135, with decision 173 rows 1–4 for every word.
 *
 * The figures Instructions No. 9 of 2026 ITSELF states, entered once by the platform operator and
 * in force for every office from the date they say. «احنا ليش بدنا نصيب الكود خلص هو بيرفع القيمة
 * و بيرفق نص المادة و من اي تاريخ صار المكتب يمشي عليها.»
 *
 * ## THIS IS NOT THE OFFICE'S SCREEN, AND THE TWO MUST NOT BE CONFUSED
 *
 * Decision 123 splits the table by CODE. A figure the instrument STATES is the provider's — this
 * screen. A figure it DEFERS to a Central Bank decision nobody has issued is each office's, and
 * that is `/office-legal-values` (decision 138). An office cannot reach this one: the code is
 * PLATFORM-scoped, the service checks the caller's organization TYPE, and the database refuses the
 * write from any non-provider session — proven inside migration `20270102110000` by attempting it
 * as the api's own role.
 *
 * ## ⚠️ THE TABLE SHOWS THE WHOLE DATED HISTORY, WHICH IS WHAT HER COLUMNS ASK FOR
 *
 * Row 2's five headings include «انتهى العمل به في», and row 4 is a mark on a row that was
 * CORRECTED. A screen reading only what is in force today could render neither — and the dated
 * history is the thing decision 123's criterion 3 exists for: *read an old transaction and it
 * computes at the value in force on ITS day*, so an operator has to be able to see which row that
 * was.
 *
 * ## 🔴 AND A ROW IS IDENTIFIED BY ITS ARTICLE, NOT BY A NAME
 *
 * Her columns are «الرقم» (the FIGURE) and «المادة» — there is no name column, and that is not an
 * omission in her table: row 1's own source line quotes `legal-value.read`'s shipped description,
 * «يقرأ الأرقام القانونية التي يحسب بها النظام، **ومع كل رقم مادته** وتاريخ العمل به». A legal
 * value's identity, in her model, IS its article.
 *
 * ⟶ MEASURED, AND REPORTED rather than papered over: of the thirteen figures, decision 123's own
 *   reading table names five in Arabic, one of those names covers five codes, and four have no
 *   Arabic anywhere. See `legal-value-names.config.ts` on the api side. ⛔ No Arabic was invented
 *   for the missing nine, and the English `name` the catalogue carries stays OUT of the Arabic
 *   table entirely — decision 160 ruling 2: «الجملة العربية لا تحمل … كلمة لاتينية».
 *
 * ## TWO ACTS, ONE PANEL, AND THEY ARE DIFFERENT ACTS
 *
 * «إضافة رقم جديد» (row 3) is *the instrument changed*: the figure in force is closed at the new
 * one's date and KEPT. «تصحيح» (row 3) is *we typed it wrong*: the wrong row stays, marked, and the
 * right one takes its place from the SAME date. Her row 4 is the mark the second leaves behind.
 * ⛔ Neither is an edit — decision 123's third condition is «التغييرُ يُضاف ولا يُمحى».
 */
const KINDS: readonly LegalValueKind[] = [
  'MONEY_JOD',
  'COUNT',
  'CALENDAR_DAYS',
  /* 🔴 THE THREE art. 15 NEEDS — walk finding O5, «الأنواع بلا «أيام عمل/شهر/ساعة»». They sit
     beside CALENDAR_DAYS rather than at the end, because the choice a reader is making is
     «which kind of day», and an option four rows below the one it is being told apart from is
     an option nobody compares it with. */
  'WORKING_DAYS',
  'MONTHS',
  'HOURS',
  'YEARS',
  'PERCENT',
  'DATE',
  'TEXT_LIST',
];

export default function ProviderLegalValuesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();

  const [rows, setRows] = useState<LegalValueRow[] | null>(null);
  /**
   * 🔴 THE FOUR STATUTORY PLACES — WALK FINDING O5's LAST CLAUSE, «والأماكن الأربعة للمُهل ليست
   * صفوفاً تنتظر التعبئة».
   *
   * Message 74 row 8 built the places and showed them ABOVE `/sla-policies`, which is where an
   * office reads its own durations. The owner's instruction in message 77 puts them HERE, on the
   * screen she enters a figure from: *«On `/provider-legal-values`: the four appear as named rows
   * «بانتظار الإدخال»; the owner opens the row and enters the figure, article and page — she does
   * not type a code or an English name»*.
   *
   * ⛔ AND THEY ARE NOT A SECOND HOME FOR THE FIGURES. A place with a figure entered IS a
   * `LegalValue` row and arrives in `rows`; what is listed below is only the places that have
   * none, which is a fact about this database rather than a second copy of anything.
   *
   * ⚠️ A FAILED READ IS SILENT, deliberately. These rows are an invitation; a screen that refused
   * to show thirteen entered figures because an invitation did not load would be worse than one
   * that shows them with the invitation missing.
   */
  const [places, setPlaces] = useState<StatutoryDeadlinePlace[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Which panel is open: the add form, a correction of one row, or nothing. */
  const [panel, setPanel] = useState<
    { kind: 'add' } | { kind: 'correct'; row: LegalValueRow } | null
  >(null);

  const errors = useFieldErrors({
    code: t('legalValuesCode'),
    name: t('legalValuesName'),
    kind: t('legalValuesKind'),
    numericValue: t('legalValuesValue'),
    dateValue: t('legalValuesValue'),
    sourceInstrument: t('legalValuesInstrument'),
    sourceArticle: t('legalValuesColArticle'),
    sourcePrintedPage: t('legalValuesColPage'),
    effectiveFrom: t('legalValuesColEffectiveFrom'),
    note: t('legalValuesNote'),
  });

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<LegalValueKind>('MONEY_JOD');
  const [value, setValue] = useState('');
  const [instrument, setInstrument] = useState('');
  const [article, setArticle] = useState('');
  const [page, setPage] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const next = await listInstrumentLegalValues();
      setRows(next);
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        /*
         * The 403 branch names the ACT rather than rendering the api's English — decision 172's
         * rule, and `check:error-sentences`' budget of zero. ⚠️ A single code rather than an
         * any-of: all three routes carry `provider.legal-value.declare`, this read included, and
         * the controller states why a write code gates a read here.
         */
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(
              t,
              'legalValuesRefusalAct',
              'provider.legal-value.declare',
            )
          : actionErrorText(err, t, 'legalValuesLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    /* ⚠️ ITS OWN EFFECT, and its failure does not touch `loadError`: see `places`. */
    void listStatutoryDeadlinePlaces()
      .then(setPlaces)
      .catch(() => setPlaces([]));
  }, []);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load]);

  if (isLoading || !user) return null;

  const canDeclare = hasPermission(user, 'provider.legal-value.declare');

  function close() {
    /*
     * EVERY PATH OUT OF THE PANEL GOES THROUGH HERE — message 66 §65's lesson: a reset written in
     * an effect BODY is a `react-hooks/set-state-in-effect` error, and the fix is to reset where
     * the panel actually closes rather than to react to it having closed.
     */
    setPanel(null);
    errors.clear();
    setCode('');
    setName('');
    setKind('MONEY_JOD');
    setValue('');
    setInstrument('');
    setArticle('');
    setPage('');
    setEffectiveFrom('');
    setNote('');
  }

  /**
   * 🔴 OPEN THE ENTRY PANEL FOR ONE STATUTORY PLACE — walk finding O5.
   *
   * Her instruction: *«the owner opens the row and enters the figure, article and page — she does
   * not type a code or an English name»*. ⟶ The code and the English name come from the place;
   * what is left blank is exactly the three things she supplies.
   *
   * ## 🔴 THE KIND IS PRE-CHOSEN NOW — WALK 2 ROW 55, AND THE OWNER OVERRULED THIS PARAGRAPH
   *
   * It read: *«⛔ AND THE KIND IS NOT PRE-CHOSEN. `unitFromThePaper` records what the instrument
   * SAYS, which is evidence; choosing the stored kind from it would be this screen deciding a
   * legal fact on her behalf, and the whole of §٤.٥ is that it does not.»* — kept here because
   * every clause of it is true and the conclusion is not hers.
   *
   *   > «القيمة القانونية بلا وحدة (٧ ماذا؟)، **والنوع يبدأ على «مبلغ بالدينار» حتى لو فُتحت من
   *   >  مهلة**» — and message 78 row 10: *«the form opens on the kind that matches the deadline
   *   >  it was opened from»*.
   *
   * ⚠️ AND WHAT THE OLD PARAGRAPH GOT WRONG IS WHICH FACT IS BEING DECIDED. The FIGURE is the
   * owner's — §٤.٥'s «قيمٌ من جدولِ م١، لا أرقامٌ هنا» is about the number — and the UNIT is the
   * instrument's, already transcribed from the printed page and already printed on the row she
   * pressed. Opening on `MONEY_JOD` did not leave the question open: it answered it WRONGLY, on a
   * form whose other defaults she would reasonably trust.
   *
   * ⛔ IT IS STILL A SELECT AND SHE MAY CHANGE IT. The panel opens on the transcription's answer;
   * nothing stops her overriding it, which is what makes this a default rather than a decision.
   *
   * ⚠️ AND `null` FALLS BACK TO `MONEY_JOD`, the select's own first option — a place whose paper
   * states no unit opens exactly as it did before. No place is in that state today.
   */
  function openAddForPlace(place: StatutoryDeadlinePlace) {
    setPanel({ kind: 'add' });
    errors.clear();
    setCode(place.code);
    setName(place.nameEn);
    setKind((place.kindFromThePaper as LegalValueKind | null) ?? 'MONEY_JOD');
    setValue('');
    setInstrument('');
    setArticle('');
    setPage('');
    setEffectiveFrom('');
    setNote('');
  }

  function openAdd() {
    setPanel({ kind: 'add' });
    errors.clear();
  }

  function openCorrection(row: LegalValueRow) {
    /*
     * The correction form OPENS WITH THE WRONG ROW'S CITATION already in it, because the likeliest
     * reason to be here is a misread PAGE — the schema's own note records that our OCR of this
     * instrument publishes two wrong figures marked «موثوق».
     *
     * ⛔ THE VALUE IS LEFT BLANK DELIBERATELY. Pre-filling the figure being corrected invites a
     * press that changes nothing, which the api refuses by name with
     * `LEGAL_VALUE_CORRECTION_CHANGES_NOTHING` — and a form whose default state is a refusal is a
     * form that teaches the reader to distrust the button.
     */
    setPanel({ kind: 'correct', row });
    errors.clear();
    setValue('');
    setInstrument(row.sourceInstrument ?? '');
    setArticle(row.sourceArticle ?? '');
    setPage(
      row.sourcePrintedPage === null ? '' : String(row.sourcePrintedPage),
    );
    setNote('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (panel === null) return;
    setBusy(true);
    errors.clear();
    try {
      if (panel.kind === 'add') {
        await declareInstrumentLegalValue({
          code: code.trim(),
          name: name.trim(),
          kind,
          ...(kind === 'DATE'
            ? { dateValue: value.trim() }
            : value.trim() === ''
              ? {}
              : { numericValue: value.trim() }),
          sourceInstrument: instrument.trim(),
          sourceArticle: article.trim(),
          sourcePrintedPage: Number(page),
          effectiveFrom: effectiveFrom.trim(),
          ...(note.trim() === '' ? {} : { note: note.trim() }),
        });
      } else {
        await correctInstrumentLegalValue(panel.row.id, {
          ...(panel.row.kind === 'DATE'
            ? { dateValue: value.trim() }
            : value.trim() === ''
              ? {}
              : { numericValue: value.trim() }),
          sourceInstrument: instrument.trim(),
          sourceArticle: article.trim(),
          sourcePrintedPage: Number(page),
          ...(note.trim() === '' ? {} : { note: note.trim() }),
        });
      }
      close();
      await load();
    } catch (err) {
      errors.capture(err, 'legalValuesLoadError');
    } finally {
      setBusy(false);
    }
  }

  /**
   * The figure as a reader reads it — the reader's own digits, never a raw wire string.
   *
   * 🔴 WALK 2 ROW 55 — «القيمة القانونية بلا وحدة (٧ ماذا؟)». This returned the numeral alone, so
   * art. 15/ي/١'s seven WORKING days, art. 15/ن's one month and art. 15/ل's fifteen hours were
   * three bare numbers on the register of the instrument's own figures. ⚠️ `row.kind` was on the
   * wire the whole time and this function never read it.
   *
   * ⛔ AND MONEY BRANCHES BEFORE THE UNIT MAP, because `formatMoney` writes the currency itself —
   * see `LEGAL_VALUE_UNIT_KEY`'s note on `MONEY_JOD`.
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

  const correcting = panel?.kind === 'correct' ? panel.row : null;

  return (
    <main style={pageStackStyle}>
      {/*
       * `ListPage` — owner decision 195 ruling 1.
       *
       * ⚠️ AND THE WORKLIST'S TEMPLATE COLUMN IS CORRECTED, the same measurement as its sibling
       * `/office-legal-values`: `SettingsPage` is a TAB STRIP over several panels, and this screen
       * is ONE register of the instrument's figures with a side panel that adds or corrects one.
       *
       * ⛔ AND THE TWO ROUTES ARE NOT MERGED INTO ONE SETTINGS SCREEN WITH TWO TABS, which is the
       * `/settings/users` call: they have DIFFERENT AUDIENCES. This register is the provider's and
       * the sibling is the office's own three figures, so one screen would show each audience the
       * other's work.
       */}
      <ListPage
        title={t('legalValuesHeading')}
        description={t('legalValuesIntro')}
        createAction={
          canDeclare ? (
            <Button variant="primary" onClick={openAdd}>
              {t('legalValuesAdd')}
            </Button>
          ) : null
        }
        above={
          <>
            {/*
              🔴 THE LOAD ERROR IS THE LIST'S, NOT BOTH. `Pipeline` renders `loadError`
              itself, so passing it here as well printed the refusal TWICE — decision 153
              ruling 1's two copies in one viewport, and `legal-values.spec.ts` caught it as
              a strict-mode violation on a sentence that should appear once.
            */}
            {!loadError && rows === null ? (
              <Spinner label={t('legalValuesHeading')} />
            ) : null}
            {/* Owner decision 236 (M12/4) — the provider's one box for the complaints page. */}
            {canDeclare ? <CentralBankContactCard /> : null}
          </>
        }
        list={{
          testId: 'legal-values',
          /* ⛔ NO STAGES: a figure is in force, superseded or corrected — three FACTS the state
             column carries, not three positions anybody walks a row along. */
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            /* 🔴 THE NAME COLUMN — walk finding O4, her own instruction in message 77. It is
               FIRST, because it is what a reader looks for: the figure is the row's own name (see
               the note below) and «2» tells nobody which 2 it is. */
            t('legalValuesColName'),
            t('legalValuesColArticle'),
            t('legalValuesColPage'),
            t('legalValuesColEffectiveFrom'),
            t('legalValuesColEffectiveTo'),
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
              : rows.map((row) => ({
                  id: row.id,
                  /*
                   * ⚠️ THE FIGURE IS THE ROW'S NAME, WHICH IS THE SHIPPED SHAPE — it was
                   * this table's first column, headed «الرقم».
                   *
                   * 🔴 AND IT LOSES `legalValuesFigureStyle`'s `tabular-nums`, WHICH IS
                   * REPORTED RATHER THAN WORKED AROUND. `PipelineRow.name` is a `string` by
                   * design — it is what an `href` wraps and what becomes the row's
                   * accessible name — so a styled figure cannot go there.
                   *
                   * ⛔ Three ways out were refused: naming the row `row.name` (which is on
                   * the wire but was NEVER rendered here, and heading a new column for it
                   * needs an Arabic word for information this screen has never shown);
                   * repeating the figure as a styled cell beside its own name (153/1); and
                   * widening the primitive to take a `ReactNode` name, which would trade a
                   * guarantee every list depends on for one screen's numeral alignment.
                   * ⚠️ `legalValuesFigureStyle` keeps its reader on the sibling screen,
                   * where the figure is a cell because the ROW is named by which value it
                   * is. eslint naming it unused here is how the loss surfaced at all.
                   */
                  name: figureOf(row),
                  /*
                   * HER ROW 4's MARK, AND IT IS A SENTENCE rather than a colour — the «راكد»
                   * lesson from message 66 §3 one screen over: a reader cannot be told a figure
                   * never applied by a shade of grey alone, and this one also names WHO corrected
                   * it, which is the half her sentence exists for.
                   *
                   * ⚠️ IT IS THE ROW'S `meta` LINE NOW, which is the slot for exactly this — a
                   * quieter line under the name. ⛔ AND THE ROW TINT GOES WITH THE CONVERSION:
                   * `legalValuesCorrectedRowStyle` has no slot in `Pipeline`, and widening the
                   * primitive for a shade would be a template changed for the half of this mark
                   * that the comment above says cannot carry the fact on its own.
                   */
                  ...(row.correctedAt !== null
                    ? {
                        meta: (
                          <Hint id={`lv-corrected-${row.id}`}>
                            {t('legalValuesCorrectedMark', {
                              date: formatDate(row.correctedAt, language),
                              name: row.correctedByNameShown ?? '—',
                            })}
                          </Hint>
                        ),
                      }
                    : {}),
                  cells: [
                    /* ⚠️ `nameAr` AND NOT `name`. The English `name` the catalogue carries stays
                       out of the Arabic table entirely — decision 160 ruling 2, «الجملة العربية لا
                       تحمل … كلمة لاتينية» — and the api falls back to the ARTICLE for a figure
                       nobody has named, so this cell is never blank. */
                    row.nameAr,
                    row.sourceArticle ?? t('commonEmptyField'),
                    /* Module 19 part 0 item 4 — a figure read from a LAW has no page of the
                       Instructions; the page stays empty, never guessed, and the row says where
                       it was read instead. */
                    row.sourcePrintedPage === null
                      ? (row.sourceReference ?? t('commonEmptyField'))
                      : formatNumber(row.sourcePrintedPage, language),
                    formatDate(row.effectiveFrom, language),
                    /*
                     * THREE STATES, AND THEY ARE THREE DIFFERENT FACTS — which is the whole reason
                     * `correctedAt` is a separate column from `effectiveTo` in the schema. A row
                     * that was CORRECTED never applied; a row that was SUPERSEDED applied and then
                     * stopped; a row with neither is the law today.
                     */
                    row.correctedAt !== null ? (
                      <Badge tone="warning">{t('legalValuesCorrected')}</Badge>
                    ) : row.effectiveTo !== null ? (
                      <span>{formatDate(row.effectiveTo, language)}</span>
                    ) : (
                      <Badge tone="success">{t('legalValuesInForce')}</Badge>
                    ),
                  ],
                  /*
                   * ⛔ ONLY A ROW THAT IS IN FORCE AND NOT ALREADY CORRECTED OFFERS THE CONTROL.
                   * The api refuses the other two cases by name, and a button that exists in order
                   * to be refused is decision 170's empty-beneath-its-own-gate defect at the row
                   * level.
                   */
                  action:
                    canDeclare &&
                    row.correctedAt === null &&
                    row.effectiveTo === null ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openCorrection(row)}
                      >
                        {t('legalValuesCorrect')}
                      </Button>
                    ) : null,
                })).concat(
                  /*
                   * 🔴 THE PLACES WITH NO FIGURE YET — walk finding O5. Appended AFTER the
                   * entered figures, because a reader opens this screen to read what the
                   * instrument says and these are the rows that say nothing yet.
                   *
                   * ⛔ «بانتظار الإدخال», NEVER A DASH. Decision 125: «—» reads as «there is
                   * none», and none is not what is true — one is a fact about the law, the other
                   * about this database.
                   *
                   * ⚠️ A PLACE WHOSE FIGURE IS ENTERED IS NOT HERE: it is a `LegalValue` and is
                   * already in the list above, so the filter is on the codes `rows` carries.
                   */
                  places
                    .filter(
                      (place) =>
                        !(rows ?? []).some((row) => row.code === place.code),
                    )
                    .map((place) => ({
                      id: `place-${place.code}`,
                      name: place.nameAr,
                      /* ⚠️ THE ROW IS PRESSABLE AND OPENS THE ENTRY PANEL FOR THIS PLACE, with
                         the code and the name already in it — «she does not type a code or an
                         English name». */
                      onOpen: () => openAddForPlace(place),
                      cells: [
                        t('legalValuesAwaitingEntry'),
                        t('commonEmptyField'),
                        t('commonEmptyField'),
                        t('commonEmptyField'),
                      ],
                      /* ⛔ NO «تصحيح» ON A ROW WITH NOTHING TO CORRECT — and `null` rather than
                         omitted, because the entered rows above always supply the key and
                         `concat` needs one element type. */
                      action: null,
                    })),
                ),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /legal-values` returns the register. */
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          labels: {
            name: t('legalValuesColFigure'),
            /* ⛔ NO `stage` AND NO `daysInStage` — see `stages` above. */
            action: t('legalValuesCorrect'),
            empty: t('legalValuesEmpty'),
            stripLabel: t('legalValuesHeading'),
            terminalStripLabel: t('legalValuesHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('legalValuesHeading'),
          },
        }}
      />

      <SidePanel
        open={panel !== null}
        heading={
          correcting !== null
            ? t('legalValuesCorrectHeading')
            : t('legalValuesAdd')
        }
        closeLabel={t('legalValuesCancel')}
        onClose={close}
        testId="legal-value-panel"
        footer={
          <div style={legalValuesFooterStyle}>
            <Button variant="secondary" onClick={close}>
              {t('legalValuesCancel')}
            </Button>
            <Button
              variant="primary"
              loading={busy}
              onClick={(e) => void submit(e)}
            >
              {t('legalValuesSave')}
            </Button>
          </div>
        }
      >
        <Form
          labels={{ note: t('legalValuesNote'), sourcePrintedPage: t('legalValuesColPage'), sourceArticle: t('legalValuesColArticle'), sourceInstrument: t('legalValuesInstrument'), numericValue: t('legalValuesValue'), effectiveFrom: t('legalValuesColEffectiveFrom'), kind: t('legalValuesKind'), name: t('legalValuesName'), code: t('legalValuesCode') }}
          onValidSubmit={(e) => void submit(e)}>
          {correcting !== null ? (
            <p style={legalValuesIntroStyle}>{t('legalValuesCorrectIntro')}</p>
          ) : null}
          {/* DECISION 176 RULING 2 — the line above the form, for TWO OR MORE wrong fields only. */}
          {errors.banner ? <p role="alert">{errors.banner}</p> : null}
          <FormGrid>
            {/*
             * ⛔ THE CODE, NAME, KIND AND DATE ARE THE ADD FORM'S ALONE. A correction takes all
             * four from the row it corrects: the right figure was owed from the moment the wrong
             * one was entered, so a date field here would let somebody "correct" a figure into a
             * different period — which is exactly the dated history criterion 3 reads an old
             * transaction against.
             */}
            {correcting === null ? (
              <>
                <FormCell span={6}>
                  <Field
                    name="code"
                    label={t('legalValuesCode')}
                    error={errors.fieldError('code')}
                    required
                  >
                    {(props) => (
                      <TextInput
                        {...props}
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        required
                      />
                    )}
                  </Field>
                </FormCell>
                <FormCell span={6}>
                  <Field
                    name="name"
                    label={t('legalValuesName')}
                    error={errors.fieldError('name')}
                    required
                  >
                    {(props) => (
                      <TextInput
                        {...props}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                      />
                    )}
                  </Field>
                </FormCell>
                <FormCell span={6}>
                  <Field
                    name="kind"
                    label={t('legalValuesKind')}
                    error={errors.fieldError('kind')}
                    required
                  >
                    {(props) => (
                      <Select
                        {...props}
                        value={kind}
                        onChange={(e) =>
                          setKind(e.target.value as LegalValueKind)
                        }
                      >
                        {KINDS.map((k) => (
                          <option key={k} value={k}>
                            {t(LEGAL_VALUE_KIND_KEY[k])}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                </FormCell>
                <FormCell span={6}>
                  <Field
                    name="effectiveFrom"
                    label={t('legalValuesColEffectiveFrom')}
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
              </>
            ) : null}
            <FormCell span={6}>
              <Field
                name="numericValue"
                label={t('legalValuesValue')}
                error={
                  errors.fieldError('numericValue') ??
                  errors.fieldError('dateValue')
                }
                required
              >
                {/* 🔴 A COMPUTED `type` IS STILL A NATIVE DATE INPUT — message 74 row 7j.
                    See `office-legal-values`' twin: a budget-ZERO gate matching a LITERAL
                    `type="date"` is blind to an expression, and four screens shipped the
                    browser's `mm/dd/yyyy` on an Arabic page while it reported nothing. */}
                {(props) =>
                  (correcting?.kind ?? kind) === 'DATE' ? (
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
                name="sourceInstrument"
                label={t('legalValuesInstrument')}
                error={errors.fieldError('sourceInstrument')}
                required
              >
                {(props) => (
                  <TextInput
                    {...props}
                    value={instrument}
                    onChange={(e) => setInstrument(e.target.value)}
                    required
                  />
                )}
              </Field>
            </FormCell>
            <FormCell span={6}>
              <Field
                name="sourceArticle"
                label={t('legalValuesColArticle')}
                error={errors.fieldError('sourceArticle')}
                required
              >
                {(props) => (
                  <TextInput
                    {...props}
                    value={article}
                    onChange={(e) => setArticle(e.target.value)}
                    required
                  />
                )}
              </Field>
            </FormCell>
            {/*
             * THE PAGE IS NOT DECORATION, and the schema says why in its own words: our OCR
             * extraction of this instrument publishes two wrong figures marked «موثوق», so a
             * citation without a page cannot be checked against the printed document.
             */}
            <FormCell span={6}>
              <Field
                name="sourcePrintedPage"
                label={t('legalValuesColPage')}
                error={errors.fieldError('sourcePrintedPage')}
                required
              >
                {(props) => (
                  <TextInput
                    {...props}
                    type="number"
                    min={1}
                    value={page}
                    onChange={(e) => setPage(e.target.value)}
                    required
                  />
                )}
              </Field>
            </FormCell>
            <FormCell span={12}>
              <Field
                name="note"
                label={t('legalValuesNote')}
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

/**
 * A figure's KIND, as a word.
 *
 * ⛔ NOT `String(kind)`, which is the defect message 65 §4 shipped once and corrected: an enum
 * value on a screen is an internal identifier, and the design system's content rules forbid it in
 * as many words («Never show an internal id or a permission code»). A total `Record`, so a kind
 * added to the schema without a word is a COMPILE error rather than `MONEY_JOD` in a dropdown.
 */
const LEGAL_VALUE_KIND_KEY: Record<
  LegalValueKind,
  | 'legalValueKindMoney'
  | 'legalValueKindCount'
  | 'legalValueKindDays'
  | 'legalValueKindWorkingDays'
  | 'legalValueKindMonths'
  | 'legalValueKindHours'
  | 'legalValueKindYears'
  | 'legalValueKindPercent'
  | 'legalValueKindDate'
  | 'legalValueKindList'
> = {
  MONEY_JOD: 'legalValueKindMoney',
  COUNT: 'legalValueKindCount',
  CALENDAR_DAYS: 'legalValueKindDays',
  WORKING_DAYS: 'legalValueKindWorkingDays',
  MONTHS: 'legalValueKindMonths',
  HOURS: 'legalValueKindHours',
  YEARS: 'legalValueKindYears',
  PERCENT: 'legalValueKindPercent',
  DATE: 'legalValueKindDate',
  TEXT_LIST: 'legalValueKindList',
};
