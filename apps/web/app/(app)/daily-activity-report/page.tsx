'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { ApiError } from '../../../lib/auth/api-client';
import { useLanguage } from '../../../lib/i18n/language-context';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { ltrIsolate } from '../../../lib/i18n/bidi';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { formatDate } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { auditTypeWordKey } from '../../../lib/audit-trail/record-entity-types';
import {
  isWorkflowEntityType,
  workflowEntityRecordHref,
} from '../../../lib/audit-trail/workflow-entity-types';
import {
  getDailyActivityReport,
  type DailyActivityReport,
  type DailyRecordGroup,
} from '../../../lib/regulatory-returns/regulatory-returns-api';
import {
  DateField,
  EmptyState,
  ErrorState,
  Note,
  SkeletonList,
} from '../../../components/ui';
import { SettingsPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  cfCardStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../../../components/claim/claim-follow.styles';
import { brPanelStackStyle } from '../../../components/broker-relations/broker-relations.styles';
import { hourAndMinute } from '../../../components/module12/Module12bShared';
import {
  m12bNameStyle,
  m12bNarrowFieldStyle,
  m12bRecordLineStyle,
} from '../../../components/module12/module12b.styles';

/*
 * MODULE 12 part 3 item 14 — what each employee did on a day that has ENDED, grouped by the
 * record he worked on. With no day chosen it is yesterday; today is not offered, and the api
 * refuses it, because the day is not over.
 *
 * ⛔ A RECORD IS NAMED BY ITS OWN NAME OR BY ITS KIND — never by its id, and never by the stored
 * word for its kind or for the act: both are worded here from the maps the audit trail reads.
 */

const READ_CODE = 'audit.daily-report.read';
const WHOLE_DAY = /^\d{4}-\d{2}-\d{2}$/;

const ACTION_LABEL: Readonly<Record<string, TranslationKey | undefined>> =
  ENUM_LABEL.AuditAction;

export default function DailyActivityReportPage() {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const canRead = hasPermission(user, READ_CODE);

  const [report, setReport] = useState<DailyActivityReport | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  /* What the date box holds. Empty until the first answer says which day «yesterday» is. */
  const [chosen, setChosen] = useState('');
  /* The latest day the reader may choose: the api's own «yesterday», kept across a failed read. */
  const [latest, setLatest] = useState<string | undefined>(undefined);
  /* A slow answer for a day the reader has already left must not replace the day on screen. */
  const asked = useRef(0);

  const load = useCallback(
    async (date?: string) => {
      const mine = (asked.current += 1);
      try {
        const answer = await getDailyActivityReport(date);
        if (mine !== asked.current) return;
        setReport(answer);
        setLatest(answer.yesterday);
        setChosen(answer.date);
        setLoadError(null);
      } catch (err) {
        if (mine !== asked.current) return;
        setLoadError(
          err instanceof ApiError && err.status === 403
            ? permissionRefusal(
                t,
                'm12bDrRefusalAct',
                'audit.daily-report.read',
              )
            : actionErrorText(err, t, 'm12bLoadError'),
        );
      }
    },
    [t],
  );

  useEffect(() => {
    if (!canRead) return;
    void (async () => {
      await load();
    })();
  }, [canRead, load]);

  if (!user) return null;

  if (!canRead) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusal(
            t,
            'm12bDrRefusalAct',
            'audit.daily-report.read',
          )}
        />
      </main>
    );
  }

  function chooseDay(next: string) {
    setChosen(next);
    // A half-typed date is not a day to ask about; the same day again is not a question.
    if (!WHOLE_DAY.test(next)) return;
    if (!loadError && report !== null && next === report.date) return;
    setLoadError(null);
    setReport(null);
    void load(next);
  }

  function recordKind(group: DailyRecordGroup): string {
    const key = auditTypeWordKey(group.entityType);
    return t(key ?? 'm12bDrOtherRecord');
  }

  function recordHref(group: DailyRecordGroup): string | null {
    return isWorkflowEntityType(group.entityType)
      ? workflowEntityRecordHref(group.entityType, group.entityId)
      : null;
  }

  function recordLine(group: DailyRecordGroup) {
    const href = recordHref(group);
    const what = (
      <>
        {recordKind(group)}
        {group.recordName === null ? null : (
          <>
            {' — '}
            <bdi>{group.recordName}</bdi>
          </>
        )}
      </>
    );
    const first = hourAndMinute(group.firstAt);
    const last = hourAndMinute(group.lastAt);
    return (
      <li
        key={`${group.entityType}:${group.entityId}`}
        style={m12bRecordLineStyle}
        data-daily-record={group.entityType}
      >
        <p style={cfLineStyle} data-daily-record-name="">
          {href === null ? what : <Link href={href}>{what}</Link>}
        </p>
        <p style={cfRowStyle} data-daily-acts="">
          {group.acts.map((act) => (
            <span key={act.action} style={cfQuietStyle} data-act={act.action}>
              {t('m12bDrActLine', {
                الإجراء: t(ACTION_LABEL[act.action] ?? 'm12bDrOtherAct'),
                العدد: act.count,
              })}
            </span>
          ))}
        </p>
        <p style={cfQuietStyle} data-daily-times="">
          {first === last
            ? t('m12bDrTimeOnce', { الوقت: ltrIsolate(first) })
            : t('m12bDrTimeRange', {
                من: ltrIsolate(first),
                إلى: ltrIsolate(last),
              })}
        </p>
      </li>
    );
  }

  const body = loadError ? (
    <ErrorState
      title={loadError}
      description={t('m12bDrErrorNext')}
      data-testid="daily-error"
    />
  ) : report === null ? (
    <SkeletonList rows={4} label={t('commonLoading')} />
  ) : (
    <>
      <p style={cfLineStyle} data-testid="daily-day-line">
        {t('m12bDrDayLine', {
          التاريخ: formatDate(report.date, language),
          العدد: report.totalActs,
        })}
      </p>
      {report.truncated ? (
        <Note tone="warning" data-testid="daily-truncated">
          {t('m12bDrTruncated')}
        </Note>
      ) : null}
      {report.employees.length === 0 ? (
        <EmptyState
          title={t('m12bDrEmpty')}
          description={t('m12bDrEmptyNext')}
          data-testid="daily-empty"
        />
      ) : (
        <ul style={cfListStyle} data-testid="daily-list">
          {report.employees.map((employee) => (
            <li
              key={employee.userId}
              style={cfCardStyle}
              data-daily-employee={employee.userId}
            >
              <h3 style={m12bNameStyle}>
                <bdi>{employee.name ?? t('m12bUnknownPerson')}</bdi>
              </h3>
              <p style={cfQuietStyle} data-daily-totals="">
                {t('m12bDrEmployeeLine', {
                  الإجراءات: employee.total,
                  الدخول: employee.signIns,
                })}
              </p>
              {employee.records.length === 0 ? (
                <p style={cfQuietStyle}>{t('m12bDrNoRecords')}</p>
              ) : (
                <ul style={cfListStyle}>{employee.records.map(recordLine)}</ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m12bDrHeading')}
        description={t('m12bDrIntro')}
        tabs={[]}
        activeTab=""
        onSelectTab={() => undefined}
        tabStripLabel={t('m12bDrHeading')}
        data-testid="daily-report"
      >
        <div style={brPanelStackStyle} data-testid="daily-body">
          <DateField
            label={t('m12bDrDate')}
            value={chosen}
            onChange={chooseDay}
            notFuture
            max={latest}
            hint={t('m12bDrDateHint')}
            testId="daily-date"
            style={m12bNarrowFieldStyle}
          />
          {body}
        </div>
      </SettingsPage>
    </main>
  );
}
