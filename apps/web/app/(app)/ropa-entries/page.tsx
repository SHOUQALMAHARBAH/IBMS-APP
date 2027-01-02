'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  createRopaEntry,
  exportRopaRegister,
  listRopaEntries,
  updateRopaEntry,
  type RopaEntry,
} from '../../../lib/pdpl/ropa-entry-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Button,
  ErrorState,
  Field,
  TextInput,
  Form,
} from '../../../components/ui';
import { PIPELINE_ALL_OPEN } from '../../../components/ui/Pipeline';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasAnyPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

const ROLES = [
  'ropa.manage',
];


function splitList(value: string): string[] {
  // The Arabic comma is the one on an Arabic keyboard: without it a whole list was one entry.
  return value
    .split(/[,،]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

const joined = (values: readonly string[]) => values.join('، ');

/*
 * 🔴 §5 — THIS SCREEN IS A قائمة, AND BEFORE MESSAGE 74 ROW 9c IT WORE NO BOARD AT ALL.
 *
 * It opened on a wrapping `<form>` of raw `<label>`/`<input>` pairs with the register it exists to
 * show BELOW it — the shape decision 195 ruling 2 rules out: the data comes first and the create
 * form opens in a side panel.
 *
 * ⚠️ AND NOTHING WENT RED ABOUT IT. `check:section-5-worklist` carried a DECLARED list of 76
 * routes that did not include this one, so «76 of 76» was true while thirty-five screens wore no
 * board and were absent from the list that would have said so. That gate reads the FILESYSTEM now.
 *
 * ⛔ NO STAGE STRIP. A register entry is a record of something decided, not a record moving through
 * a path, so `stages` is empty and the stage/days columns switch off by their labels being absent —
 * `Pipeline`'s own mechanism, and the call `/vendors` and `/prospects` already record.
 */
export default function RopaEntriesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, tPlural } = useLanguage();
  const canManage = hasAnyPermission(user, ROLES);

  const [rows, setRows] = useState<RopaEntry[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  /** The entry being corrected, or null while a new one is written. */
  const [editing, setEditing] = useState<RopaEntry | null>(null);
  const [exportedCount, setExportedCount] = useState<number | null>(null);

  const [processingActivity, setProcessingActivity] = useState('');
  const [categoriesOfData, setCategoriesOfData] = useState('');
  const [purpose, setPurpose] = useState('');
  const [recipients, setRecipients] = useState('');
  const [retentionPeriodMonths, setRetentionPeriodMonths] = useState('');

  const load = useCallback(async () => {
    try {
      setRows(await listRopaEntries());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'ropaRefusalAct', 'ropa.manage')
          : actionErrorText(err, t, 'ropaLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, editing ? 'm11dEditNotSaved' : 'ropaActionError'),
      );
    } finally {
      setBusy(false);
    }
  }

  function openPanel(entry: RopaEntry | null) {
    setEditing(entry);
    setProcessingActivity(entry?.processingActivity ?? '');
    setCategoriesOfData(joined(entry?.categoriesOfData ?? []));
    setPurpose(entry?.purpose ?? '');
    setRecipients(joined(entry?.recipients ?? []));
    setRetentionPeriodMonths(entry?.retentionPeriodMonths?.toString() ?? '');
    setActionError(null);
    setPanelOpen(true);
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (editing) {
      const months = retentionPeriodMonths.trim();
      await run(async () => {
        // Only what was changed goes out, so a list nobody touched is never cut again at its commas.
        await updateRopaEntry(editing.id, {
          ...(processingActivity.trim() === editing.processingActivity
            ? {}
            : { processingActivity: processingActivity.trim() }),
          ...(categoriesOfData === joined(editing.categoriesOfData)
            ? {}
            : { categoriesOfData: splitList(categoriesOfData) }),
          ...(purpose.trim() === editing.purpose
            ? {}
            : { purpose: purpose.trim() }),
          ...(recipients === joined(editing.recipients)
            ? {}
            : { recipients: splitList(recipients) }),
          ...(months === (editing.retentionPeriodMonths?.toString() ?? '')
            ? {}
            : { retentionPeriodMonths: months === '' ? null : Number(months) }),
        });
        setPanelOpen(false);
      });
      return;
    }
    await run(async () => {
      await createRopaEntry({
        processingActivity: processingActivity.trim(),
        categoriesOfData: splitList(categoriesOfData),
        purpose: purpose.trim(),
        recipients: splitList(recipients),
        retentionPeriodMonths: retentionPeriodMonths.trim()
          ? Number(retentionPeriodMonths)
          : undefined,
      });
      setProcessingActivity('');
      setCategoriesOfData('');
      setPurpose('');
      setRecipients('');
      setRetentionPeriodMonths('');
      setPanelOpen(false);
    });
  }

  async function doExport() {
    setBusy(true);
    setActionError(null);
    try {
      const summary = await exportRopaRegister();
      setExportedCount(summary.entryCount);
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'ropaExportError'),
      );
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('ropaHeading')}
        description={t('ropaIntro')}
        createAction={
          canManage ? (
            <Button onClick={() => openPanel(null)} data-new-ropa-entry="">
              {t('ropaAddButton')}
            </Button>
          ) : null
        }
        above={
          <>
            {actionError && !panelOpen ? (
              <ErrorState title={actionError} />
            ) : null}
            {exportedCount !== null ? (
              /*
               * ⚠️ `--ink-secondary` RATHER THAN `opacity: 0.75`. This line is the only
               * confirmation an export happened, and muting by opacity is what
               * `check:opacity-muting` holds at a falling budget — it dims the text against
               * whatever is behind it instead of naming a colour the design system owns.
               */
              <p role="status" style={ropaExportedStyle}>
                {tPlural('ropaExportedEntries', exportedCount)}
              </p>
            ) : null}
          </>
        }
        list={{
          stages: [],
          selected: PIPELINE_ALL_OPEN,
          onSelectStage: () => undefined,
          columns: [
            t('ropaColDataCategories'),
            t('ropaPurposeLabel'),
            t('ropaColRecipients'),
            t('ropaColRetentionMonths'),
          ],
          rows:
            rows?.map((r) => ({
              id: r.id,
              name: r.processingActivity,
              cells: [
                r.categoriesOfData.join(', '),
                r.purpose,
                r.recipients.join(', '),
                r.retentionPeriodMonths ?? '—',
              ],
              action: canManage ? (
                <Button
                  variant="ghost"
                  onClick={() => openPanel(r)}
                  data-edit-ropa-entry={r.id}
                >
                  {t('m11dEditRopa')}
                </Button>
              ) : undefined,
            })) ?? null,
          loadError,
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          filters: canManage ? (
            /*
             * ⚠️ THE EXPORT IS A FILTER-BAR CONTROL, NOT A CREATE BUTTON. `createAction` is the
             * named create control (195/2) and there is exactly one; exporting the register is a
             * second act on the list below, so it sits on the list's own control line.
             */
            <Button variant="ghost" disabled={busy} onClick={() => void doExport()}>
              {t('ropaExportButton')}
            </Button>
          ) : undefined,
          labels: {
            name: t('ropaColActivity'),
            action: canManage ? t('commonActions') : undefined,
            empty: t('ropaNone'),
            stripLabel: t('ropaHeading'),
            terminalStripLabel: t('ropaHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('ropaLoading'),
          },
          panel: {
            open: panelOpen,
            heading: t(editing ? 'm11dEditRopa' : 'ropaAddButton'),
            error: actionError,
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <Form
                labels={{ retentionPeriodMonths: t('ropaRetentionMonthsLabel'), recipients: t('ropaRecipientsLabel'), purpose: t('ropaPurposeLabel'), categoriesOfData: t('ropaDataCategoriesLabel'), processingActivity: t('ropaActivityLabel') }}
                onValidSubmit={(ev) => void submit(ev)} style={panelFormStyle}>
                <Field label={t('ropaActivityLabel')} name="processingActivity" hint={t('c1RopaActivityHint')} required>
                  {(p) => (
                    <TextInput
                      {...p}
                      name="processingActivity"
                      dir="auto"
                      value={processingActivity}
                      onChange={(e) => setProcessingActivity(e.target.value)}
                      required
                    />
                  )}
                </Field>
                <Field label={t('ropaDataCategoriesLabel')} name="categoriesOfData" hint={t('c1RopaDataHint')} required>
                  {(p) => (
                    <TextInput
                      {...p}
                      name="categoriesOfData"
                      dir="auto"
                      value={categoriesOfData}
                      onChange={(e) => setCategoriesOfData(e.target.value)}
                      required
                    />
                  )}
                </Field>
                <Field label={t('ropaPurposeLabel')} name="purpose" hint={t('c1RopaPurposeHint')} required>
                  {(p) => (
                    <TextInput
                      {...p}
                      name="purpose"
                      dir="auto"
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      required
                    />
                  )}
                </Field>
                <Field label={t('ropaRecipientsLabel')} name="recipients" hint={t('c1RopaRecipientsHint')} required>
                  {(p) => (
                    <TextInput
                      {...p}
                      name="recipients"
                      dir="auto"
                      value={recipients}
                      onChange={(e) => setRecipients(e.target.value)}
                      required
                    />
                  )}
                </Field>
                <Field label={t('ropaRetentionMonthsLabel')} name="retentionPeriodMonths">
                  {(p) => (
                    <TextInput
                      {...p}
                      name="retentionPeriodMonths"
                      type="number"
                      min={1}
                      value={retentionPeriodMonths}
                      onChange={(e) => setRetentionPeriodMonths(e.target.value)}
                    />
                  )}
                </Field>
                <Button type="submit" variant="primary" disabled={busy}>
                  {busy
                    ? t('ropaSavingButton')
                    : t(editing ? 'commonSave' : 'ropaAddButton')}
                </Button>
              </Form>
            ),
          },
          testId: 'ropa-entries',
        }}
      />
    </main>
  );
}

/** The export confirmation's own colour — a token, never an opacity. */
const ropaExportedStyle = { color: 'var(--ink-secondary)' } as const;

/** The panel's own column. One declaration, where the old screen had one per field. */
const panelFormStyle = {
  display: 'grid',
  gap: 'var(--space-3)',
} as const;
