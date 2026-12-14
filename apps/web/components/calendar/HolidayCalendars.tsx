'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import {
  declareOfficeHoliday,
  endOfficeHoliday,
  readHolidays,
  type HolidayCalendars as Calendars,
  type HolidayView,
} from '../../lib/calendar/working-calendar-api';
import {
  Badge,
  Button,
  DateField,
  ErrorState,
  Field,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  Table,
  Td,
  Th,
  TextInput,
  Tr,
} from '../ui';
import { quietLineStyle } from '../ui/design-system.styles';
import { successStyle } from '../auth/auth-form.styles';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import { formatDate } from '../../lib/i18n/format';
import { calendarStackStyle } from './working-calendar.styles';

/**
 * THE TWO HOLIDAY CALENDARS — OWNER DECISION 200 RULINGS 3 AND 4, message 73 row 11.
 *
 * *«العُطل الرسمية الثابتة نضعها نحن مرة واحدة للجميع، والمتحرّكة والخاصّة يُدخلها كلُّ مكتب.»*
 *
 * ## 🔴 ONE COMPONENT FOR BOTH, AND THE TAB DECIDES WHICH
 *
 * They are two lists with the same columns and one difference that matters: an office may add to
 * its own and may not touch the official ones. ⛔ Two components would be two copies of a table
 * drifting apart — the private-`Stat` class this product closed over six screens — and the
 * read-only half would be the copy nobody maintained.
 *
 * ## ⚠️ AND THE OFFICIAL LIST IS READ-ONLY WITH NO CONTROL AT ALL
 *
 * Not a disabled button and not a refusal sentence: the frontend directive's rule is that a
 * control a reader cannot use does not exist on their screen. The intro says who enters them,
 * which is the fact a reader needs — «why can I not add 25 December» is answered before it is
 * asked.
 */
export function HolidayCalendars({
  which,
  canDeclare,
  year,
}: {
  which: 'official' | 'office';
  canDeclare: boolean;
  year: number;
}) {
  const { t, language } = useLanguage();
  const [data, setData] = useState<Calendars | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [ending, setEnding] = useState<HolidayView | null>(null);
  const [startsOn, setStartsOn] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const labels = useMemo(
    () => ({
      startsOn: t('calHolidayStartsOnLabel'),
      endsOn: t('calHolidayEndsOnLabel'),
      nameAr: t('calHolidayNameArLabel'),
      nameEn: t('calHolidayNameEnLabel'),
      reason: t('calHolidayEndReasonLabel'),
    }),
    [t],
  );
  const refusal = useFieldErrors(labels);

  const load = useCallback(async () => {
    try {
      setData(await readHolidays(year));
      setLoadError(null);
    } catch {
      setLoadError(t('calHolidayLoadError'));
    }
  }, [t, year]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  async function submitDeclare() {
    refusal.clear();
    setMessage(null);
    try {
      await declareOfficeHoliday({
        startsOn,
        ...(endsOn ? { endsOn } : {}),
        nameAr: nameAr.trim(),
        ...(nameEn.trim() ? { nameEn: nameEn.trim() } : {}),
      });
      setMessage(t('calHolidayAdded'));
      setPanelOpen(false);
      setStartsOn('');
      setEndsOn('');
      setNameAr('');
      setNameEn('');
      await load();
    } catch (err) {
      refusal.capture(err, 'calHolidayLoadError');
    }
  }

  async function submitEnd() {
    if (!ending) return;
    refusal.clear();
    setMessage(null);
    try {
      await endOfficeHoliday(ending.id, reason.trim());
      setMessage(t('calHolidayEnded'));
      setEnding(null);
      setReason('');
      await load();
    } catch (err) {
      refusal.capture(err, 'calHolidayLoadError');
    }
  }

  const rows = which === 'official' ? data?.official : data?.office;

  return (
    <div style={calendarStackStyle} data-holiday-calendar={which}>
      {loadError ? <ErrorState title={loadError} /> : null}
      {message ? (
        <p role="status" style={successStyle}>
          {message}
        </p>
      ) : null}

      <p style={quietLineStyle}>
        {which === 'official' ? t('calOfficialIntro') : t('calOfficeIntro')}
      </p>

      {canDeclare && which === 'office' ? (
        <div>
          <Button
            onClick={() => setPanelOpen(true)}
            data-testid="office-holiday-add"
          >
            {t('calHolidayAddButton')}
          </Button>
        </div>
      ) : null}

      {data === null && loadError === null ? (
        <SkeletonList rows={3} label={t('slapHolidayLoading')} />
      ) : null}

      {rows !== undefined ? (
        <Table data-holiday-table={which}>
          <thead>
            <Tr>
              <Th>{t('calHolidayColFrom')}</Th>
              <Th>{t('calHolidayColTo')}</Th>
              <Th>{t('calHolidayColOccasion')}</Th>
              {/* ⛔ Not on the official list: nobody in an office entered those. */}
              {which === 'office' ? (
                <Th>{t('calHolidayColDeclaredBy')}</Th>
              ) : null}
              {/*
               * ⚠️ A WORD RATHER THAN AN EMPTY `<Th>`. A header cell with nothing in it is a
               * column a screen reader announces as blank; `commonActions` already ships.
               */}
              {canDeclare && which === 'office' ? (
                <Th>{t('commonActions')}</Th>
              ) : null}
            </Tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <Tr>
                <Td colSpan={5}>
                  {which === 'official'
                    ? t('calOfficialNone')
                    : t('calOfficeNone')}
                </Td>
              </Tr>
            ) : (
              rows.map((holiday) => (
                <Tr key={holiday.id} data-holiday-row={holiday.id}>
                  <Td>{formatDate(holiday.startsOn, language)}</Td>
                  {/*
                   * ⚠️ THE END IS ALWAYS DRAWN, even for a one-day holiday where it equals the
                   * start. A blank there would read as «we do not know when this ends», which on a
                   * calendar that extends deadlines is the one thing it must not say.
                   */}
                  <Td>{formatDate(holiday.endsOn, language)}</Td>
                  <Td>
                    <bdi>{holiday.nameAr}</bdi>{' '}
                    {holiday.endedAt !== null ? (
                      <Badge tone="neutral">{t('calHolidayEndedBadge')}</Badge>
                    ) : null}
                  </Td>
                  {which === 'office' ? (
                    <Td>{holiday.declaredByName ?? ''}</Td>
                  ) : null}
                  {canDeclare && which === 'office' ? (
                    <Td>
                      {holiday.endedAt === null ? (
                        <Button
                          variant="ghost"
                          onClick={() => setEnding(holiday)}
                          data-testid={`office-holiday-end-${holiday.id}`}
                        >
                          {t('calHolidayEndButton')}
                        </Button>
                      ) : null}
                    </Td>
                  ) : null}
                </Tr>
              ))
            )}
          </tbody>
        </Table>
      ) : null}

      <SidePanel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        heading={t('calHolidayAddButton')}
        closeLabel={t('commonClose')}
        testId="office-holiday-panel"
      >
        <Form
          labels={labels}
          onValidSubmit={submitDeclare}
          serverError={refusal.fieldError}
        >
          {refusal.banner ? <Note tone="warning">{refusal.banner}</Note> : null}
          <DateField
            name="startsOn"
            label={t('calHolidayStartsOnLabel')}
            value={startsOn}
            onChange={setStartsOn}
            required
            error={refusal.fieldError('startsOn')}
            testId="office-holiday-starts-on"
          />
          <DateField
            name="endsOn"
            label={t('calHolidayEndsOnLabel')}
            value={endsOn}
            onChange={setEndsOn}
            min={startsOn || undefined}
            error={refusal.fieldError('endsOn')}
            testId="office-holiday-ends-on"
          />
          <Field
            name="nameAr"
            label={t('calHolidayNameArLabel')}
            hint={t('calHolidayNameArHint')}
            required
          >
            {(fieldProps) => (
              <TextInput
                {...fieldProps}
                name="nameAr"
                value={nameAr}
                onChange={(e) => setNameAr(e.target.value)}
                required
                maxLength={120}
              />
            )}
          </Field>
          <Field name="nameEn" label={t('calHolidayNameEnLabel')}>
            {(fieldProps) => (
              <TextInput
                {...fieldProps}
                name="nameEn"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                maxLength={120}
              />
            )}
          </Field>
          <Button type="submit" variant="primary">
            {t('calHolidaySubmit')}
          </Button>
        </Form>
      </SidePanel>

      {/*
       * 🔴 ENDING IS ITS OWN PANEL WITH ITS OWN REASON, not a confirm dialog. Decision 200 ruling 5
       * makes an office holiday a thing that may already have moved a deadline, so «are you sure»
       * is the wrong question — what the inspection book needs is WHY, and a dialog with a yes
       * button records nothing.
       */}
      <SidePanel
        open={ending !== null}
        onClose={() => setEnding(null)}
        heading={t('calHolidayEndHeading')}
        closeLabel={t('commonClose')}
        testId="office-holiday-end-panel"
      >
        <Form
          labels={labels}
          onValidSubmit={submitEnd}
          serverError={refusal.fieldError}
        >
          {refusal.banner ? <Note tone="warning">{refusal.banner}</Note> : null}
          {ending ? (
            <p>
              <bdi>{ending.nameAr}</bdi> ·{' '}
              {formatDate(ending.startsOn, language)}
            </p>
          ) : null}
          <Field
            name="reason"
            label={t('calHolidayEndReasonLabel')}
            hint={t('calHolidayEndReasonHint')}
            required
          >
            {(fieldProps) => (
              <TextInput
                {...fieldProps}
                name="reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                minLength={3}
                maxLength={500}
              />
            )}
          </Field>
          <Button type="submit" variant="primary">
            {t('calHolidayEndSubmit')}
          </Button>
        </Form>
      </SidePanel>
    </div>
  );
}
