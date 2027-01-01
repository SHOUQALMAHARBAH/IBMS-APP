'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMoneyAct } from '../../../components/finance/money-act';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { DataSetForm } from '../../../components/pdpl/DataSetForm';
import { LastReview } from '../../../components/pdpl/LastReview';
import { departmentWord } from '../../../components/pdpl/OwnerDepartment';
import { RegisterFigures } from '../../../components/pdpl/RegisterFigures';
import { RegisterFile } from '../../../components/pdpl/RegisterFile';
import { ListPage } from '../../../components/templates';
import { Badge, Button, ErrorState } from '../../../components/ui';
import { PIPELINE_ALL_OPEN } from '../../../components/ui/Pipeline';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { useAuth } from '../../../lib/auth/auth-context';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import {
  createDataSet,
  listDataSets,
  reviewDataSet,
  updateDataSet,
  type DataSet,
} from '../../../lib/supporting-operations/data-inventory-api';

/** PRIV-SOP-02, step 9 — what personal data the office holds, where, and who answers for it. */
export default function DataInventoryPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const act = useMoneyAct('c1vActFailed');
  const [rows, setRows] = useState<DataSet[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** The line being corrected, `null` within an open panel while a new one is written. */
  const [panel, setPanel] = useState<{ before: DataSet | null } | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await listDataSets());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusalAnyOf(t, 'c1vSetRefusalAct', [
              'ropa.manage',
              'information-asset.manage',
            ])
          : actionErrorText(err, t, 'c1vSetLoadError'),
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

  const show = (before: DataSet | null) => {
    act.start();
    setPanel({ before });
  };
  const done = (step: () => Promise<unknown>, said: string) =>
    void act.run(async () => {
      await step();
      setPanel(null);
      act.say(said);
      await load();
    });

  return (
    <main style={pageStackStyle}>
      {act.toast}
      <ListPage
        title={t('c1vSetHeading')}
        description={t('c1vSetIntro')}
        createAction={
          loadError ? null : (
            <Button
              variant="primary"
              onClick={() => show(null)}
              data-testid="data-set-new"
            >
              {t('c1vSetAdd')}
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
                    title: 'c1vSetCount',
                    count: rows.length,
                    testId: 'data-set-count',
                  },
                  {
                    title: 'c1vSetTopGrade',
                    count: rows.filter(
                      (r) => r.classification === 'HIGHLY_CONFIDENTIAL',
                    ).length,
                    testId: 'data-set-top',
                  },
                  {
                    title: 'c1vYearDueCount',
                    count: rows.filter((r) => r.reviewDue).length,
                    testId: 'data-set-due',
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
            t('c1vSetGrade'),
            t('c1vSetPlace'),
            t('c1vSetSize'),
            t('c1vLastReview'),
          ],
          rows:
            rows?.map((r) => ({
              id: r.id,
              name: r.name,
              onOpen: () => show(r),
              cells: [
                r.ownerDepartment
                  ? departmentWord(r.ownerDepartment, language)
                  : t('c1vNotRecorded'),
                <Badge key="grade" tone="neutral">
                  {t(ENUM_LABEL.DataClassification[r.classification])}
                </Badge>,
                r.storageLocation ?? t('c1vNotRecorded'),
                r.approximateSize ?? t('c1vNotRecorded'),
                <LastReview
                  key="review"
                  on={r.lastReviewedOn}
                  due={r.reviewDue}
                />,
              ],
              action: (
                <Button
                  size="sm"
                  disabled={act.busy}
                  onClick={() =>
                    done(() => reviewDataSet(r.id), t('c1vYearSaved'))
                  }
                  data-testid={`data-set-review-${r.id}`}
                >
                  {t('c1vYearToday')}
                </Button>
              ),
            })) ?? null,
          loadError,
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          filters: <RegisterFile name="data-inventory" />,
          labels: {
            name: t('c1vSetName'),
            action: t('commonActions'),
            empty: t('c1vSetNone'),
            stripLabel: t('c1vSetHeading'),
            terminalStripLabel: t('c1vSetHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
          panel: {
            open: panel !== null,
            heading: t(panel?.before ? 'c1vSetEdit' : 'c1vSetAdd'),
            error: act.error,
            closeLabel: t('commonClose'),
            onClose: () => setPanel(null),
            children: panel ? (
              <DataSetForm
                key={panel.before?.id ?? ''}
                before={panel.before}
                busy={act.busy}
                onSave={(body) => {
                  const { before } = panel;
                  done(
                    () =>
                      before
                        ? updateDataSet(before.id, body)
                        : createDataSet(body),
                    t('c1vSaved'),
                  );
                }}
              />
            ) : null,
          },
          testId: 'data-inventory',
        }}
      />
    </main>
  );
}
