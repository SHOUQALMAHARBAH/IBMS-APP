'use client';

import { useState } from 'react';
import {
  closeRecertificationCycle,
  listRecertificationCycles,
  type RecertificationCycle,
} from '../../lib/access-recertification/access-recertification-api';
import { formatDate, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { NoteField, PanelSubmit, useAct } from '../employee/staff-form';
import { rrFiguresStyle } from '../regulatory-returns/regulatory-returns.styles';
import {
  FigureBox,
  LoadFailed,
  ShowAllButton,
  useShownRows,
  useTabData,
  type TabRefusal,
} from '../regulatory-returns/shared';
import {
  Badge,
  Button,
  EmptyState,
  Form,
  SidePanel,
  SkeletonList,
} from '../ui';

const refusal: TabRefusal = (t) =>
  permissionRefusalAnyOf(t, 'c1rReviews', [
    'access-recertification.cycle.start',
    'privacy-round.record',
  ]);

const FIRST_ROWS = 4;

/** Every review of the office's access, and closing one once each person in it is decided on. */
export function CyclesTab({ canClose }: { canClose: boolean }) {
  const { t, language } = useLanguage();
  const { data, error, reload } = useTabData(
    listRecertificationCycles,
    refusal,
  );
  const [closing, setClosing] = useState<RecertificationCycle | null>(null);
  const rows = useShownRows(data ?? [], FIRST_ROWS);

  if (error) {
    return (
      <LoadFailed
        message={error}
        onRetry={() => void reload()}
        testId="cycles-error"
      />
    );
  }
  if (data === null) {
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  }
  if (data.length === 0) {
    return (
      <EmptyState
        title={t('c1rReviewsEmpty')}
        description={t('c1rReviewsEmptyNext')}
        data-testid="cycles-empty"
      />
    );
  }

  const names = (people: string[], sentence: TranslationKey) =>
    people.length === 0 ? null : (
      <p style={cfLineStyle}>
        {t(sentence, {
          الأسماء: people.join(language === 'AR' ? '، ' : ', '),
        })}
      </p>
    );
  const figure = (term: TranslationKey, value: number, testId: string) => (
    <FigureBox term={t(term)} testId={testId}>
      {formatNumber(value, language)}
    </FigureBox>
  );

  const card = (cycle: RecertificationCycle) => {
    const ready = cycle.closedAt === null && cycle.waiting.length === 0;
    return (
      <li key={cycle.id} style={cfCardStyle} data-cycle={cycle.id}>
        <div style={cfRowStyle}>
          <h3 style={cfHeadingStyle}>
            <bdi>{cycle.cycleLabel}</bdi>
          </h3>
          <Badge
            tone={cycle.closedAt ? 'neutral' : ready ? 'warning' : 'success'}
          >
            {t(
              cycle.closedAt
                ? 'c1rReviewClosed'
                : ready
                  ? 'c1rReviewReady'
                  : 'c1rReviewOpen',
            )}
          </Badge>
          {cycle.closedAt ? null : (
            <span style={cfQuietStyle}>
              {t('c1rReviewDue', {
                التاريخ: formatDate(cycle.dueAt, language),
              })}
            </span>
          )}
        </div>
        <dl style={rrFiguresStyle}>
          {figure('c1rReviewed', cycle.reviewed, `reviewed-${cycle.id}`)}
          {figure('c1rTakenFrom', cycle.takenFrom.length, `taken-${cycle.id}`)}
          {figure(
            'c1rChangedFor',
            cycle.changedFor.length,
            `changed-${cycle.id}`,
          )}
          {cycle.closedAt
            ? null
            : figure(
                'c1rStillWaiting',
                cycle.waiting.length,
                `waiting-${cycle.id}`,
              )}
        </dl>
        {names(cycle.waiting, 'c1rNamesWaiting')}
        {names(cycle.takenFrom, 'c1rNamesTaken')}
        {names(cycle.changedFor, 'c1rNamesChanged')}
        {cycle.summary === null ? null : (
          <p style={cfLineStyle}>
            <bdi>{cycle.summary}</bdi>
          </p>
        )}
        {cycle.reviewers.length === 0 ? null : (
          <p style={cfQuietStyle}>
            {t('c1rReviewers', {
              الأسماء: cycle.reviewers.join(language === 'AR' ? '، ' : ', '),
            })}
          </p>
        )}
        {cycle.closedAt === null ? null : (
          <p style={cfQuietStyle}>
            {t('c1rClosedBy', {
              الاسم: cycle.closedBy ?? t('commonEmptyField'),
              التاريخ: formatDate(cycle.closedAt, language),
            })}
          </p>
        )}
        {ready && canClose ? (
          <div>
            <Button
              variant="primary"
              onClick={() => setClosing(cycle)}
              data-testid={`cycle-close-${cycle.id}`}
            >
              {t('c1rClose')}
            </Button>
          </div>
        ) : null}
      </li>
    );
  };

  return (
    <div style={cfStackStyle}>
      <p style={cfLineStyle}>{t('c1rReviewsIntro')}</p>
      <ul style={cfListStyle}>{rows.shown.map(card)}</ul>
      <ShowAllButton
        total={data.length}
        all={rows.all}
        hidden={rows.hidden}
        onToggle={() => rows.setAll(!rows.all)}
        testId="cycles-all"
      />
      {closing ? (
        <ClosePanel
          cycle={closing}
          onClose={() => setClosing(null)}
          onSaved={() => {
            setClosing(null);
            void reload();
          }}
        />
      ) : null}
    </div>
  );
}

function ClosePanel({
  cycle,
  onClose,
  onSaved,
}: {
  cycle: RecertificationCycle;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useLanguage();
  const { busy, error, run } = useAct('c1rCloseError');
  const [summary, setSummary] = useState('');
  return (
    <SidePanel
      open
      heading={t('c1rCloseTitle', { الدورة: cycle.cycleLabel })}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={error}
      testId="cycle-close-panel"
    >
      <Form
        style={cfFormStyle}
        labels={{ summary: t('c1rFieldSummary') }}
        onValidSubmit={() =>
          void run(async () => {
            await closeRecertificationCycle(cycle.id, summary.trim());
            onSaved();
          })
        }
      >
        <NoteField
          label={t('c1rFieldSummary')}
          name="summary"
          value={summary}
          onChange={setSummary}
          testId="cycle-summary"
        />
        <PanelSubmit
          label={t('c1rCloseSave')}
          busy={busy}
          testId="cycle-close-save"
        />
      </Form>
    </SidePanel>
  );
}
