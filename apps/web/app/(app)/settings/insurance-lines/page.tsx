'use client';

import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { ENUM_LABEL } from '../../../../lib/i18n/enum-labels';
import { hasPermission } from '../../../../lib/auth/permissions';
/*
 * ⚠️ `lineNamesAreValid` AND `lineEditHasChanges` MOVED WITH THE CONTROLS THAT ASK THEM — they
 * are `InsuranceLineControls`' imports now. eslint named both as unused, which is the right way to
 * find out: a validity helper left imported here reads as «this page still decides what is
 * valid» to the next person changing the rule.
 */
import {
  addInsuranceLine,
  listInsuranceLines,
  updateInsuranceLine,
  type InsuranceLine,
} from '../../../../lib/insurer/insurance-line-api';
import { Button, ErrorState } from '../../../../components/ui';
import { ListPage } from '../../../../components/templates';
import {
  LineEditFields,
  LineRowActions,
  NewInsuranceLineForm,
} from '../../../../components/admin/InsuranceLineControls';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../../lib/i18n/action-error';

/*
 * THE OFFICE'S OWN ADDITIONS TO THE INSURANCE-LINE VOCABULARY.
 *
 * `POST /insurance-lines` and `PATCH /insurance-lines/:id` both shipped with no web
 * caller, and the POST was invisible to IMPROVEMENTS § 1.44's original measurement
 * because that pass compares PATHS: `GET /insurance-lines` is called by three
 * pickers, so a POST on the same path read as covered. The verb-aware second pass
 * found it (§ 1.65).
 *
 * What that cost: an office could pick from the vocabulary and could neither extend
 * nor correct it. For a broker that means a line of business it actually writes has no
 * entry at all, and every screen that groups by line has nowhere to put that business.
 *
 * WHY /settings, AND WHY GATED ON BOTH WRITE CODES
 * ----------------------------------------------
 * Measured: `insurance-line.create` and `insurance-line.update` are held by
 * OFFICE_ADMINISTRATOR alone, and that role also holds the `insurer.read` the list
 * needs — so the control sits on a screen every holder of its permission can open
 * (§ 1.61). Both codes gate the nav entry, following `/settings/org-units`: a future
 * role holding only one still gets in, and the column it cannot use renders read-only.
 *
 * STANDARD LINES ARE NOT EDITABLE HERE, AND THE SERVER AGREES STRUCTURALLY
 * ---------------------------------------------------------------------
 * `PATCH` resolves through `findOfficeLineById`, so a standard line's id reads as
 * ABSENT rather than forbidden — it is not an office addition. The screen therefore
 * offers the control only where `isStandard` is false, and says why on the rows it
 * does not, because a missing button with no explanation reads as a broken screen.
 */

const muted: CSSProperties = {
  fontSize: '0.8rem',
  color: 'var(--ink-secondary)',
  margin: 0,
};

type Draft = { nameEn: string; nameAr: string; category: 'GENERAL' | 'LIFE' };

const EMPTY: Draft = { nameEn: '', nameAr: '', category: 'GENERAL' };

export default function InsuranceLinesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t } = useLanguage();

  const canCreate = hasPermission(user, 'insurance-line.create');
  const canUpdate = hasPermission(user, 'insurance-line.update');

  const [rows, setRows] = useState<InsuranceLine[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [edit, setEdit] = useState<Draft>(EMPTY);

  const load = useCallback(async () => {
    try {
      setRows(await listInsuranceLines());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        actionErrorText(err, t, 'lineAdminLoadError'),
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

  const add = useCallback(async () => {
    setBusy(true);
    setActionError(null);
    try {
      await addInsuranceLine(draft);
      setDraft(EMPTY);
      setPanelOpen(false);
      await load();
    } catch (err) {
      // The server's own sentence when it has one: a collision with a standard line
      // and a collision with this office's own addition are different problems.
      setActionError(
        actionErrorText(err, t, 'lineAdminAddError'),
      );
    } finally {
      setBusy(false);
    }
  }, [draft, load, t]);

  const save = useCallback(
    async (id: string) => {
      setBusy(true);
      setActionError(null);
      try {
        await updateInsuranceLine(id, edit);
        setEditingId(null);
        setEdit(EMPTY);
        await load();
      } catch (err) {
        setActionError(
          actionErrorText(err, t, 'lineAdminSaveError'),
        );
      } finally {
        setBusy(false);
      }
    },
    [edit, load, t],
  );

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1, on a STAGE-LESS reference list.
        *
        * ## 🔴 THE ADD FORM WAS THE FIRST THING IN THE VIEWPORT
        *
        * Three bare controls and a bare button in a wrapping flex row, under their own `<h2>`,
        * above the table they add to — so an administrator opening this screen to CHECK which
        * lines exist met a form for making a new one. ⟶ The lines come first and «إضافة فرع
        * تأمين» opens the form in the row panel; ⛔ no new Arabic, `lineAdminAddHeading` already
        * names its object (195/2).
        *
        * ## ⚠️ AND THE ACTIONS COLUMN IS STILL CONDITIONAL, WHICH TOOK A PRIMITIVE CHANGE
        *
        * This screen drew `lineAdminColActions` only for a holder of `insurance-line.update`, and
        * it is right to: a column headed «الإجراء» whose every cell is empty tells a reader their
        * controls failed to draw, where no column tells them the truth — that this list is a
        * reference they read. `Pipeline` REQUIRED the label, so `PipelineLabels.action` is
        * optional now, the same mechanism as `stage` and `daysInStage`.
        *
        * ## ⚠️ AND THE TWO NAMES STAY SIDE BY SIDE, WHICH IS A DEPARTURE FROM `/knowledge-base`
        *
        * That screen collapsed two title columns into one in the reader's own language, because an
        * Arabic reader met two adjacent columns with the identical heading. ⛔ NOT here: this is
        * the screen where the names themselves are the subject — an administrator checks that both
        * exist and corrects them — so the English leads and the Arabic is the `meta` line under
        * it, exactly as it shipped. Collapsing them would hide the field being administered.
        */}
      <ListPage
        title={t('lineAdminHeading')}
        description={t('lineAdminIntro')}
        createAction={
          canCreate ? (
            <Button onClick={() => setPanelOpen(true)} data-testid="line-add">
              {t('lineAdminAddHeading')}
            </Button>
          ) : null
        }
        above={
          <>
            {actionError ? (
              <ErrorState title={actionError} data-testid="line-admin-error" />
            ) : null}
            {/*
              * 🔴 THE STANDARD-LINE NOTE, SAID ONCE — owner decision 199 ruling 2, item 11: «The
              * actions column repeats «فرع تأمين قياسي — لا تُصحَّح من هنا» on every row: say it
              * once above the table, and leave the cell empty for standard lines.»
              *
              * 🔴 AND THE SENTENCE IS HERS NOW — OWNER DECISION 204 RULING 1, which answers walk
              * sentence 27 («from where IS an insurance line corrected?»). The shipped sentence
              * said «فرع تأمين قياسي — لا يُصحَّح من هنا»: true, and it answered the half she was
              * not asking. It named no owner, so a reader who met it learned the row was locked
              * and still had nowhere to go — which is why the question was asked at all.
              *
              * ⟶ «هذا فرع قياسي يديره مزوّد النظام، ولا يُعدَّل من المكتب», her words, which name
              * WHO holds the row and therefore where a correction would have to come from.
              *
              * ⛔ AND NO «بلّغ المزوّد» BUTTON. Her ruling says it is not built now and is
              * recorded for the support module — measured 2026-12-17, zero such control exists
              * anywhere in `apps/web`, so this is a state kept rather than a thing removed.
              *
              * It was rendered per ROW by `LineRowActions`, so a catalogue of thirty-two standard
              * lines carried the same sentence thirty-two times down the action column — which is
              * decision 153 ruling 1's two copies in one viewport, thirty times over.
              *
              * ⛔ It renders only where it is TRUE of something on screen: a list of the office's
              * own lines alone needs no explanation of a lock nothing here is under.
              */}
            {canUpdate && (rows ?? []).some((l) => l.isStandard) ? (
              <p style={muted} data-testid="line-admin-standard-note">
                {t('lineAdminStandardLocked')}
              </p>
            ) : null}
            {canCreate ? null : (
              /* ⚠️ THE REFUSAL STAYS, and above the list rather than where the form was: a reader
                 who cannot add one still needs to know that is WHY there is no control, which is
                 the difference between a gated screen and a broken one. */
              <p style={muted} data-testid="line-admin-readonly">
                {permissionRefusal(
                  t,
                  'lineAdminRefusalAct',
                  'insurance-line.create',
                )}
              </p>
            )}
          </>
        }
        list={{
          testId: 'insurance-lines',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [t('lineAdminColCategory'), t('lineAdminColOrigin')],
          rows:
            rows === null
              ? null
              : rows.map((l) => ({
                  id: l.id,
                  /*
                   * 🔴 ARABIC FIRST AND LARGE, ENGLISH UNDER IT — owner decision 199 ruling 2,
                   * item 11. It was the other way round, so on an Arabic-first platform the row's
                   * NAME was the Latin one and the Arabic was the quiet line beneath it.
                   *
                   * ⛔ `lineDisplayName` is NOT used here, deliberately: this is the screen where
                   * an office ADMINISTERS the pair, so both names must be visible at once —
                   * collapsing them to the reader's own language would hide the field being
                   * administered, which is the call `/knowledge-base` records in reverse.
                   */
                  name: l.nameAr,
                  meta: l.nameEn,
                  cells: [
                    editingId === l.id ? (
                      <LineEditFields
                        key="edit"
                        line={l}
                        edit={edit}
                        onEdit={setEdit}
                      />
                    ) : (
                      /*
                       * 🔴 §3 FINDING 11 — *«شاشة فروع التامين الي بهذا الحساب بتطلع انجليزي في
                       * خانة الفئة»*. This rendered the STORED ENUM — `GENERAL` / `LIFE` — at an
                       * Arabic reader, four lines from the `<select>` that translates the identical
                       * two values.
                       *
                       * ⛔ NO NEW ARABIC: `ENUM_LABEL.InsuranceLineCategory` carries both.
                       * ⚠️ And a DIRECT lookup rather than `lookupOptional`, which is a property of
                       * the type: `category` is the narrow union `'GENERAL' | 'LIFE'` and the map is
                       * a TOTAL `Record` over it, so a third category is a compile error rather
                       * than a blank cell.
                       */
                      t(ENUM_LABEL.InsuranceLineCategory[l.category])
                    ),
                    l.isStandard ? (
                      <span key="origin">
                        {t('lineAdminStandard')}
                        {/*
                         * ⛔ THE CODE IS GONE — owner decision 199 ruling 2, item 11: «Remove the
                         * «المصدر» column of codes (`MOTOR_TPL_COMPULSORY`)».
                         *
                         * It rendered `l.code` beside the word, so every standard row carried a
                         * machine identifier an office administrator has no use for and cannot
                         * act on. ⚠️ The COLUMN stays and its word with it: «قياسي» against
                         * «خاص بالمكتب» is the one fact on this screen that decides whether a row
                         * can be corrected at all, and it is what the note above the table
                         * explains. The code was the part nobody reads.
                         */}
                      </span>
                    ) : (
                      t('lineAdminOwn')
                    ),
                  ],
                  action: !canUpdate ? undefined : (
                    <LineRowActions
                      line={l}
                      edit={edit}
                      editing={editingId === l.id}
                      busy={busy}
                      onStart={() => {
                        setEditingId(l.id);
                        /* PREFILLED FROM THE ROW, unlike the customer correction: these values
                           are plain text, not masked, so the current name is what a corrector
                           starts from. */
                        setEdit({
                          nameEn: l.nameEn,
                          nameAr: l.nameAr,
                          category: l.category,
                        });
                        setActionError(null);
                      }}
                      onCancel={() => {
                        setEditingId(null);
                        setEdit(EMPTY);
                        setActionError(null);
                      }}
                      onSave={() => void save(l.id)}
                    />
                  ),
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /insurance-lines` returns the array. */
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          panel: {
            open: panelOpen,
            heading: t('lineAdminAddHeading'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <NewInsuranceLineForm
                draft={draft}
                onDraft={setDraft}
                busy={busy}
                onSubmit={() => void add()}
              />
            ),
          },
          labels: {
            name: t('lineAdminColName'),
            /* ⛔ NO `stage`, NO `daysInStage`, and NO `action` for a reader who may not update —
               see the note above. */
            action: canUpdate ? t('lineAdminColActions') : undefined,
            empty: t('lineAdminNone'),
            stripLabel: t('lineAdminHeading'),
            terminalStripLabel: t('lineAdminHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('lineAdminLoading'),
          },
        }}
      />
    </main>
  );
}
