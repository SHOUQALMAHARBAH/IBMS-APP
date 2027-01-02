'use client';

import { useState } from 'react';

import { useAuth } from '../../lib/auth/auth-context';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import type { ReportFigure } from '../../lib/privacy-report/privacy-report-api';
import { canReachHref } from '../app/destinations';
import { Badge, Field, PickList } from '../ui';
import { Pipeline } from '../ui/Pipeline';

type Stage = 'ALL' | 'MISSED' | 'MET' | 'FOLLOWED';
const STAGE_LABEL: Record<Stage, TranslationKey> = {
  ALL: 'c1tFiguresAll',
  MISSED: 'c1tFiguresMissed',
  MET: 'c1tFiguresMet',
  FOLLOWED: 'c1tFiguresOther',
};
const IN_STAGE: Record<Stage, (f: ReportFigure) => boolean> = {
  ALL: () => true,
  MISSED: (f) => f.met === false,
  MET: (f) => f.met === true,
  FOLLOWED: (f) => f.met === null,
};
const STAGES = ['ALL', 'MISSED', 'MET', 'FOLLOWED'] as const;
const PAGE_SIZE = 12;
const UNIT: Record<ReportFigure['kind'], TranslationKey> = {
  SHARE: 'c1tValueShare',
  COUNT: 'c1tValueCount',
  DAYS: 'c1tValueDays',
  WORKING_DAYS: 'c1tValueWorkingDays',
  HOURS: 'c1tValueHours',
};

/** The indicators of every standard and procedure, each with its target and its figure. */
export function FiguresList({
  figures,
  failed,
  busy = false,
}: {
  figures: readonly ReportFigure[] | null;
  failed?: string | null;
  busy?: boolean;
}) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const [stage, setStage] = useState<Stage>('ALL');
  const [paper, setPaper] = useState('');
  const [page, setPage] = useState(0);
  const all = figures ?? [];
  const ofPaper = all.filter((f) => !paper || f.paper === paper);
  const rows = ofPaper.filter(IN_STAGE[stage]);
  const number = (n: number | null) => formatNumber(n ?? 0, language);

  function figureOf(f: ReportFigure): string {
    if (f.notCounted) return t('c1tNotCounted');
    if (f.value === null) return t('c1tNoCases');
    const value = t(UNIT[f.kind], { القيمة: number(f.value) });
    if (f.kind === 'COUNT') return value;
    return f.kind === 'SHARE'
      ? t('c1tValueOf', {
          القيمة: value,
          العدد: number(f.count),
          المجموع: number(f.total),
        })
      : t('c1tValueCases', { القيمة: value, العدد: number(f.total) });
  }
  const opens = (f: ReportFigure) =>
    f.opens && !f.notCounted && canReachHref(user, f.opens.split('?')[0])
      ? f.opens
      : undefined;

  return (
    <Pipeline
      testId="privacy-figures"
      stages={STAGES.map((key) => ({
        key,
        label: t(STAGE_LABEL[key]),
        count: figures ? ofPaper.filter(IN_STAGE[key]).length : undefined,
      }))}
      selected={stage}
      onSelectStage={(next) => {
        setStage(STAGES.find((key) => key === next) ?? 'ALL');
        setPage(0);
      }}
      columns={[t('c1tColFigure'), t('c1tColTarget'), t('c1tColPaper')]}
      filters={
        <Field label={t('c1tColPaper')} name="paper">
          {() => (
            <PickList
              label={t('c1tColPaper')}
              options={[
                { value: '', label: t('c1tPapersAll') },
                ...[...new Map(all.map((f) => [f.paper, f.paperTitle]))].map(
                  ([value, label]) => ({ value, label }),
                ),
              ]}
              selected={[paper]}
              onChange={([next]) => {
                setPaper(next ?? '');
                setPage(0);
              }}
              testId="privacy-figures-paper"
            />
          )}
        </Field>
      }
      rows={
        figures &&
        rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((f) => ({
          id: f.key,
          name: f.text,
          href: opens(f),
          meta: f.notCounted ?? f.how ?? undefined,
          cells: [
            <strong key="figure">{figureOf(f)}</strong>,
            f.target.replace(/^[≤≥](\s*\d+%?)?/, ltrIsolate),
            f.paperTitle,
          ],
          stage:
            f.met === null ? null : (
              <Badge tone={f.met ? 'success' : 'warning'}>
                {t(f.met ? 'c1tMet' : 'c1tMissed')}
              </Badge>
            ),
        }))
      }
      loadError={failed}
      page={page}
      pageSize={PAGE_SIZE}
      total={rows.length}
      onPageChange={setPage}
      busy={busy}
      labels={{
        name: t('c1tColIndicator'),
        stage: t('c1tColState'),
        empty: t('c1tFiguresEmpty'),
        stripLabel: t('c1tReportTitle'),
        terminalStripLabel: t('c1tReportTitle'),
        stageStates: {
          done: t('commonStageDone'),
          current: t('commonStageCurrent'),
          todo: t('commonStageTodo'),
        },
        busy: t('commonLoading'),
      }}
    />
  );
}
