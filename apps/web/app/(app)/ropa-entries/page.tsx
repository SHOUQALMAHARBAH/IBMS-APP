'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMoneyAct } from '../../../components/finance/money-act';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { LastReview } from '../../../components/pdpl/LastReview';
import { departmentWord } from '../../../components/pdpl/OwnerDepartment';
import { RegisterFigures } from '../../../components/pdpl/RegisterFigures';
import { RegisterFile } from '../../../components/pdpl/RegisterFile';
import { RopaEntryFile } from '../../../components/pdpl/RopaEntryFile';
import {
  LEGAL_BASIS_WORD,
  RopaEntryForm,
} from '../../../components/pdpl/RopaEntryForm';
import { ListPage } from '../../../components/templates';
import { Button, ErrorState } from '../../../components/ui';
import { PIPELINE_ALL_OPEN } from '../../../components/ui/Pipeline';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { useAuth } from '../../../lib/auth/auth-context';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import {
  createRopaEntry,
  getRopaEntry,
  listRopaEntries,
  reviewRopaEntry,
  updateRopaEntry,
  type RopaEntry,
} from '../../../lib/pdpl/ropa-entry-api';

type Panel = { of: 'write' | 'file'; id: string | null };

/** PRIV-STD-01 — every activity that processes personal data, on what ground, and who receives it. */
export default function RopaEntriesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const act = useMoneyAct('c1vActFailed');
  const [rows, setRows] = useState<RopaEntry[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);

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
  }, [isLoading, user, router]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load]);

  if (isLoading || !user) return null;

  const show = (next: Panel) => {
    act.start();
    setPanel(next);
    // Opened from a list read a while ago: the file says what the line says now.
    if (next.of === 'file' && next.id)
      void getRopaEntry(next.id).then(
        (now) =>
          setRows(
            (list) => list?.map((r) => (r.id === now.id ? now : r)) ?? null,
          ),
        () => undefined,
      );
  };
  const done = (step: () => Promise<unknown>, said: string) =>
    void act.run(async () => {
      await step();
      setPanel(null);
      act.say(said);
      await load();
    });
  const open = rows?.find((r) => r.id === panel?.id) ?? null;

  return (
    <main style={pageStackStyle}>
      {act.toast}
      <ListPage
        title={t('ropaHeading')}
        description={t('ropaIntro')}
        createAction={
          loadError ? null : (
            <Button
              variant="primary"
              onClick={() => show({ of: 'write', id: null })}
              data-new-ropa-entry=""
            >
              {t('ropaAddButton')}
            </Button>
          )
        }
        above={
          <>
            {act.error && !panel ? <ErrorState title={act.error} /> : null}
            {rows && rows.length > 0 ? (
              <RegisterFigures
                figures={[
                  {
                    title: 'c1vRopaCount',
                    count: rows.length,
                    testId: 'ropa-count',
                  },
                  {
                    title: 'c1vYearDueCount',
                    count: rows.filter((r) => r.reviewDue).length,
                    testId: 'ropa-due',
                  },
                  {
                    title: 'c1vRopaNoBasis',
                    count: rows.filter((r) => r.legalBasis === null).length,
                    testId: 'ropa-no-basis',
                  },
                ]}
              />
            ) : null}
          </>
        }
        list={{
          stages: [],
          selected: PIPELINE_ALL_OPEN,
          onSelectStage: () => undefined,
          columns: [
            t('c1vOwnerDepartment'),
            t('c1vBasis'),
            t('ropaColRecipients'),
            t('ropaColRetentionMonths'),
            t('c1vLastReview'),
          ],
          rows:
            rows?.map((r) => ({
              id: r.id,
              name: r.processingActivity,
              onOpen: () => show({ of: 'file', id: r.id }),
              cells: [
                r.ownerDepartment
                  ? departmentWord(r.ownerDepartment, language)
                  : t('c1vNotRecorded'),
                r.legalBasis
                  ? t(LEGAL_BASIS_WORD[r.legalBasis])
                  : t('c1vNotRecorded'),
                r.recipients.join('، '),
                r.retentionPeriodMonths ?? '—',
                <LastReview
                  key="review"
                  on={r.lastReviewedOn}
                  due={r.reviewDue}
                />,
              ],
              action: (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => show({ of: 'write', id: r.id })}
                  data-edit-ropa-entry={r.id}
                >
                  {t('m11dEditRopa')}
                </Button>
              ),
            })) ?? null,
          loadError,
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          filters: <RegisterFile name="processing" />,
          labels: {
            name: t('ropaColActivity'),
            action: t('commonActions'),
            empty: t('c1vRopaNone'),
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
            open: panel !== null,
            heading:
              panel?.of === 'file'
                ? (open?.processingActivity ?? '')
                : t(panel?.id ? 'm11dEditRopa' : 'ropaAddButton'),
            error: act.error,
            closeLabel: t('commonClose'),
            onClose: () => setPanel(null),
            children:
              panel?.of === 'file' && open ? (
                <RopaEntryFile
                  entry={open}
                  busy={act.busy}
                  onEdit={() => show({ of: 'write', id: open.id })}
                  onReview={() =>
                    done(() => reviewRopaEntry(open.id), t('c1vYearSaved'))
                  }
                />
              ) : panel?.of === 'write' ? (
                <RopaEntryForm
                  key={panel.id ?? ''}
                  before={open}
                  busy={act.busy}
                  onSave={(body) =>
                    done(
                      () =>
                        open
                          ? updateRopaEntry(open.id, body)
                          : createRopaEntry(body),
                      t('c1vSaved'),
                    )
                  }
                />
              ) : null,
          },
          testId: 'ropa-entries',
        }}
      />
    </main>
  );
}
