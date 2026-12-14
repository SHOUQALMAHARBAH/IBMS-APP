'use client';

import { useCallback, useEffect, useState } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import {
  readExtendedDeadlines,
  type ExtendedDeadline,
} from '../../lib/calendar/working-calendar-api';
import {
  EmptyState,
  ErrorState,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../ui';
import { quietLineStyle } from '../ui/design-system.styles';
import { formatDate } from '../../lib/i18n/format';
import { auditTypeWord } from '../../lib/audit-trail/record-entity-types';
import { calendarStackStyle } from './working-calendar.styles';

/**
 * THE INSPECTION BOOK — OWNER DECISION 200 RULING 5, message 73 row 14.
 *
 * *«كل عطلة يضيفها المكتب تُسجَّل (من ومتى) وتظهر في دفتر التفتيش، وبجانب كل موعد امتدّ بها:
 * المهلة امتدّت بعطلة أعلنها المكتب.»*
 *
 * ## ⛔ EVERY ROW IS A RECORD AND NONE IS A FINDING
 *
 * Ruling 5 struck the module paper's own «تقويم المكتب لا يطوّل ولا يقصّر مهلة قانونية» and
 * replaced it with «ينبّه ويسجّل ولا يمنع». So this screen has no status column, no colour that
 * means «wrong», no count of «how many times», and no word anywhere that calls an extension a
 * breach — `check:extension-is-not-a-breach` holds that at zero, in both languages.
 *
 * ⚠️ WHAT IT SHOWS INSTEAD IS BOTH DATES. «The deadline is the 20th» explains nothing on its own;
 * «it would have been the 18th, and these two declared days moved it» is the whole content of the
 * record, and it is what an inspector is actually asking for.
 *
 * ## ⚠️ AND IT READS WHAT WAS WRITTEN AT THE TIME
 *
 * The occasion names are COPIED onto each timer when its deadline is produced, not joined from the
 * calendar. A holiday later ended or renamed must not change what an old deadline says about
 * itself — which is the difference between an inspection book and a calculator.
 */
export function InspectionBook() {
  const { t, language } = useLanguage();
  const [entries, setEntries] = useState<ExtendedDeadline[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await readExtendedDeadlines();
      setEntries(data.entries);
      setLoadError(null);
    } catch {
      setLoadError(t('calBookLoadError'));
    }
  }, [t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  return (
    <div style={calendarStackStyle} data-inspection-book="true">
      {loadError ? <ErrorState title={loadError} /> : null}
      <p style={quietLineStyle}>{t('calBookIntro')}</p>

      {entries === null && loadError === null ? (
        <SkeletonList rows={3} label={t('slapHolidayLoading')} />
      ) : null}

      {entries !== null && entries.length === 0 ? (
        /*
         * ⚠️ AN EMPTY BOOK IS THE ORDINARY STATE AND SAYS SO. «No deadline has been extended» is a
         * fact worth reading on an inspection screen; a blank table would read as a screen that
         * failed to load.
         */
        <EmptyState title={t('calBookNone')} />
      ) : null}

      {entries !== null && entries.length > 0 ? (
        <Table data-inspection-book-table="true">
          <thead>
            <Tr>
              <Th>{t('calBookColRecord')}</Th>
              <Th>{t('calBookColDueAt')}</Th>
              <Th>{t('calBookColWithout')}</Th>
              <Th>{t('calBookColOccasions')}</Th>
            </Tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <Tr key={entry.timerId} data-inspection-row={entry.timerId}>
                {/*
                 * 🔴 THE WORDED TYPE, NOT THE STORED TOKEN — found by opening the screen. The
                 * first version drew «DataSubjectRequest» at an Arabic reader on an inspection
                 * screen, which is the class `check:rendered-stored-values` exists for.
                 *
                 * ⛔ No new Arabic: `auditTypeWord` is the helper `/audit-trail` already uses for
                 * these same eighteen types, and it falls back to the stored token for a type with
                 * no word — decision 49's own shape, which says «this has no word yet» where an
                 * empty cell would say «this record has no type».
                 */}
                <Td>
                  <bdi>{auditTypeWord(entry.entityType, t)}</bdi>
                </Td>
                <Td>{formatDate(entry.dueAt, language)}</Td>
                {/*
                 * ⚠️ «NOT RECORDED» RATHER THAN A BLANK for a timer that predates the record. An
                 * empty cell on an inspection screen reads as a missing fact; the honest statement
                 * is that nobody wrote it down, because this deadline was produced before the
                 * system kept the answer.
                 */}
                <Td>
                  {entry.dueAtWithoutOfficeHolidays === null
                    ? t('calBookWithoutUnknown')
                    : formatDate(entry.dueAtWithoutOfficeHolidays, language)}
                </Td>
                <Td>
                  {/*
                   * 🔴 HER OWN SENTENCE, BESIDE THE DATE — ruling 5 names it: «المهلة امتدّت بعطلة
                   * أعلنها المكتب». The occasions follow it, so the row says what happened and
                   * which day did it.
                   */}
                  <span>{t('calBookExtendedNote')}</span>{' '}
                  <bdi>{entry.extendedByOfficeHolidays.join('، ')}</bdi>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : null}
    </div>
  );
}
