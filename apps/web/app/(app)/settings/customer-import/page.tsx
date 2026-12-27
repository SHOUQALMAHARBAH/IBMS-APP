'use client';

/*
 * MODULE 3 items 7–12 — the customer files this office has imported, and the way to import another
 * (owner decisions 208 and 213). The report of one file is its own page, so it is there tomorrow.
 *
 * Two readers meet here: whoever brings a file in (`customer.bulk-import`) and whoever corrects what
 * was refused from it (`customer-import.correct`). Only the first is offered the template and the
 * upload.
 */
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import {
  importLineStyle,
  importQuietStyle,
  importStackStyle,
} from '../../../../components/customer/customer-import-report.styles';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { ListPage } from '../../../../components/templates';
import {
  ActForm,
  Badge,
  Button,
  ErrorState,
  Field,
  Note,
  SidePanel,
} from '../../../../components/ui';
import { FileChoice } from '../../../../components/ui/FileChoice';
import type { Paginated } from '../../../../lib/api/paginated';
import { useAuth } from '../../../../lib/auth/auth-context';
import { hasPermission } from '../../../../lib/auth/permissions';
import {
  downloadImportTemplate,
  importCustomers,
  listImportBatches,
  type ImportBatchView,
} from '../../../../lib/customer/legacy-import-api';
import { saveBlob } from '../../../../lib/download-blob';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { formatDate, formatNumber } from '../../../../lib/i18n/format';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../../../lib/i18n/permission-refusal';

const PAGE_SIZE = 25;

export default function CustomerImportPage() {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const router = useRouter();
  const canImport = hasPermission(user, 'customer.bulk-import');
  const canRead = canImport || hasPermission(user, 'customer-import.correct');

  const [list, setList] = useState<Paginated<ImportBatchView> | null>(null);
  const [page, setPage] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!canRead) return;
    try {
      setList(await listImportBatches(page, PAGE_SIZE));
      setLoadError(null);
    } catch (err) {
      setLoadError(actionErrorText(err, t, 'm3ImpListError'));
    }
  }, [canRead, page, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (!user) return null;
  if (!canRead) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm3ImpAct', [
            'customer.bulk-import',
            'customer-import.correct',
          ])}
        />
      </main>
    );
  }

  async function takeTemplate() {
    setTemplateError(null);
    try {
      saveBlob(await downloadImportTemplate(), t('m3ImpTemplateFile'));
    } catch (err) {
      setTemplateError(actionErrorText(err, t, 'm3ImpTemplateFailed'));
    }
  }

  async function submit() {
    if (file === null) return;
    setBusy(true);
    setPanelError(null);
    try {
      const { id } = await importCustomers(file);
      router.push(`/settings/customer-import/${id}`);
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm3ImpFailed'));
      setBusy(false);
    }
  }

  const n = (value: number) => formatNumber(value, language);

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('impHeading')}
        description={t(canImport ? 'm3ImpIntro' : 'm3ImpIntroCorrect')}
        createAction={
          canImport ? (
            <>
              <Button
                variant="secondary"
                onClick={() => void takeTemplate()}
                data-testid="import-template"
              >
                {t('m3ImpTemplate')}
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setFile(null);
                  setPanelError(null);
                  setOpen(true);
                }}
                data-testid="import-new"
              >
                {t('m3ImpNew')}
              </Button>
            </>
          ) : null
        }
        above={templateError ? <ErrorState title={templateError} /> : null}
        list={{
          testId: 'customer-imports',
          stages: [],
          columns: [t('m3ImpColIn'), t('m3ImpColRefused')],
          rows:
            list?.items?.map((batch) => ({
              id: batch.id,
              name: batch.fileName,
              href: `/settings/customer-import/${batch.id}`,
              meta: t('m3ImpByOn', {
                who: batch.importedBy ?? '—',
                when: formatDate(batch.startedAt, language),
              }),
              cells: [
                t('m3ImpInOf', {
                  imported: n(batch.imported),
                  total: n(batch.totalDataRows),
                }),
                n(batch.refused),
              ],
              stage:
                batch.state !== 'FINISHED' ? (
                  <Badge tone={batch.state === 'RUNNING' ? 'info' : 'danger'}>
                    {t(
                      batch.state === 'RUNNING'
                        ? 'm3ImpRunning'
                        : 'm3ImpStopped',
                    )}
                  </Badge>
                ) : batch.waiting > 0 ? (
                  <Badge tone="warning">
                    {t('m3ImpWaiting', { count: n(batch.waiting) })}
                  </Badge>
                ) : (
                  <Badge tone="success">
                    {t(batch.refused === 0 ? 'm3ImpAllIn' : 'm3ImpNoneWaiting')}
                  </Badge>
                ),
            })) ?? null,
          loadError,
          page,
          pageSize: PAGE_SIZE,
          total: list?.total ?? 0,
          onPageChange: setPage,
          labels: {
            name: t('m3ImpColFile'),
            stage: t('m3ImpColState'),
            empty: t(canImport ? 'm3ImpEmpty' : 'm3ImpEmptyCorrect'),
            stripLabel: t('m3ImpListLabel'),
            terminalStripLabel: t('m3ImpListLabel'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
        }}
      />
      <SidePanel
        open={open}
        heading={t('m3ImpPanel')}
        closeLabel={t('commonClose')}
        onClose={() => {
          // The answer of an import that is still running is drawn in this panel.
          if (!busy) setOpen(false);
        }}
        error={panelError}
        testId="import-panel"
      >
        <ActForm
          labels={{ file: t('m3ImpFile') }}
          onValidSubmit={submit}
          submitLabel={t('m3ImpSubmit')}
          busyLabel={t('commonWorking')}
          busy={busy}
          variant="primary"
          submitTestId="import-submit"
        >
          <div style={importStackStyle}>
            <p style={importLineStyle}>
              {t('m3ImpNoTemplate')}{' '}
              <Button
                type="button"
                variant="ghost"
                onClick={() => void takeTemplate()}
                data-testid="import-panel-template"
              >
                {t('m3ImpTemplate')}
              </Button>
            </p>
            <Field
              label={t('m3ImpFile')}
              name="file"
              required
              hint={t('m3ImpLimits')}
            >
              {(fp) => (
                <FileChoice
                  control={fp}
                  name="file"
                  accept=".xlsx"
                  required
                  file={file}
                  onChoose={setFile}
                  testId="import-file"
                />
              )}
            </Field>
            <p style={importQuietStyle}>{t('m3ImpNotKept')}</p>
            {busy ? (
              <Note tone="info" data-testid="import-busy">
                {t('m3ImpBusy')}
              </Note>
            ) : null}
          </div>
        </ActForm>
      </SidePanel>
    </main>
  );
}
