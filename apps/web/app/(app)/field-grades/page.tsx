'use client';

import { useCallback, useEffect, useState } from 'react';

import { useMoneyData } from '../../../components/finance/money-list';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { ListPage } from '../../../components/templates';
import {
  ActionStatus,
  Button,
  ErrorState,
  Field,
  PickList,
  TextInput,
} from '../../../components/ui';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { saveBlob } from '../../../lib/download-blob';
import {
  downloadFieldGrades,
  GRADE_LABEL,
  GRADES,
  listFieldGrades,
  type Grade,
} from '../../../lib/field-grade/field-grade-api';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';

/** Every field of the system and of the office's forms, with a mark under the one grade it holds. */
export default function FieldGradesPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  if (!user) return null;
  return (
    <main style={pageStackStyle}>
      {hasPermission(user, 'field-grade.read') ? (
        <FieldGrades
          mayChangeForms={hasPermission(user, 'office-form.manage')}
        />
      ) : (
        <ErrorState
          title={permissionRefusal(t, 'c1tGradesAct', 'field-grade.read')}
          data-testid="field-grades-refused"
        />
      )}
    </main>
  );
}

function FieldGrades({ mayChangeForms }: { mayChangeForms: boolean }) {
  const { t, language } = useLanguage();
  const arabic = language === 'AR';
  const [grade, setGrade] = useState<Grade | undefined>();
  const [of, setOf] = useState('');
  const [term, setTerm] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [file, setFile] = useState<{ busy: boolean; failed: string | null }>({
    busy: false,
    failed: null,
  });

  useEffect(() => {
    const later = setTimeout(() => {
      setQ(term.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(later);
  }, [term]);

  const fetcher = useCallback(
    () => listFieldGrades({ q, grade, of }, page),
    [q, grade, of, page],
  );
  const { data, current, failed, busy } = useMoneyData(
    fetcher,
    'c1tGradesLoadFailed',
  );

  async function download() {
    setFile({ busy: true, failed: null });
    try {
      saveBlob(
        await downloadFieldGrades({ q, grade, of }),
        `${t('c1tGradesFile')}.xlsx`,
      );
      setFile({ busy: false, failed: null });
    } catch (err) {
      setFile({
        busy: false,
        failed: actionErrorText(err, t, 'c1tFileFailed'),
      });
    }
  }

  const named = (row: { nameAr: string; nameEn: string }) =>
    arabic ? row.nameAr : row.nameEn;
  return (
    <ListPage
      title={t('c1tGradesTitle')}
      description={t(
        mayChangeForms ? 'c1tGradesIntroManage' : 'c1tGradesIntro',
      )}
      createAction={
        <Button
          onClick={() => void download()}
          loading={file.busy}
          disabled={!data || data.total === 0}
          data-testid="field-grades-file"
        >
          {t('c1tDownloadExcel')}
        </Button>
      }
      above={<ActionStatus error={file.failed} />}
      list={{
        testId: 'field-grades',
        stages: [
          { key: 'ALL', label: t('c1tGradesAll'), count: data?.counts.ALL },
          ...GRADES.map((key) => ({
            key,
            label: t(GRADE_LABEL[key]),
            count: data?.counts[key],
          })),
        ],
        selected: grade ?? 'ALL',
        onSelectStage: (key) => {
          setGrade(GRADES.find((g) => g === key));
          setPage(0);
        },
        columns: [t('c1tColOf'), ...GRADES.map((g) => t(GRADE_LABEL[g]))],
        columnKinds: ['name', null, null, null, null],
        filters: (
          <>
            <Field label={t('c1tGradesSearch')} name="q">
              {(fp) => (
                <TextInput
                  {...fp}
                  type="search"
                  name="q"
                  value={term}
                  maxLength={120}
                  onChange={(e) => setTerm(e.target.value)}
                  data-testid="field-grades-search"
                />
              )}
            </Field>
            <Field label={t('c1tColOf')} name="of">
              {() => (
                <PickList
                  label={t('c1tColOf')}
                  options={[
                    { value: '', label: t('c1tOfAll') },
                    ...(data?.choices ?? []).map((choice) => ({
                      value: choice.of,
                      label: named(choice),
                      detail: t(
                        choice.source === 'FORM' ? 'c1tOfForm' : 'c1tOfSystem',
                      ),
                    })),
                  ]}
                  selected={[of]}
                  onChange={([next]) => {
                    setOf(next ?? '');
                    setPage(0);
                  }}
                  testId="field-grades-of"
                />
              )}
            </Field>
          </>
        ),
        rows:
          data?.items.map((row) => ({
            id: row.id,
            name: named(row),
            href:
              row.source === 'FORM' && mayChangeForms
                ? `/settings/forms/${row.of}`
                : undefined,
            cells: [
              arabic ? row.ofAr : row.ofEn,
              ...GRADES.map((g) =>
                g === row.grade ? (
                  <span key={g} role="img" aria-label={t('c1tHolds')}>
                    ✓
                  </span>
                ) : null,
              ),
            ],
          })) ?? null,
        loadError: failed,
        page,
        pageSize: data?.pageSize ?? 25,
        total: data?.total ?? 0,
        onPageChange: setPage,
        busy: busy || !current,
        labels: {
          name: t('c1tColField'),
          empty: t('c1tGradesEmpty'),
          stripLabel: t('c1tGradesTitle'),
          terminalStripLabel: t('c1tGradesTitle'),
          stageStates: {
            done: t('commonStageDone'),
            current: t('commonStageCurrent'),
            todo: t('commonStageTodo'),
          },
          busy: t('commonLoading'),
        },
      }}
    />
  );
}
