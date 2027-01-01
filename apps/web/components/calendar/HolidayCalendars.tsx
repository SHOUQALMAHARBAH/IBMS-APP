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
import {
  getHolidayYear,
  type HolidayYearView,
} from '../../lib/sla/sla-holiday-api';
import { quietLineStyle } from '../ui/design-system.styles';
import { successStyle } from '../auth/auth-form.styles';
import { reducedCapability } from '../../lib/i18n/permission-refusal';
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
  /*
   * 🔴 WHAT THIS YEAR STILL OWES — message 73-b row 21, MOVED rather than dropped.
   *
   * Row 11 built this screen over `/calendar/holidays` and left the OLD holiday block mounted on
   * `/sla-policies`, so the product carried TWO holiday user interfaces over ONE table
   * (`SlaHoliday`). Row 21 takes that block off the durations screen, and two of the things it
   * did had no home here — so they come with it rather than disappearing with the screen that
   * happened to host them:
   *
   *   1. the warning that an EMPTY calendar makes every business-day deadline wrong, and
   *   2. the MOVING occasions this year still has no row for.
   *
   * ⛔ AND NOTHING ELSE CAME. Listing, declaring and ending a holiday are already this
   *   component's, in a better form: an Arabic name is REQUIRED, a holiday is ENDED rather than
   *   deleted, and the row says who declared it. Copying those across would be the second table
   *   this file's own header refuses. ⛔ The old one-click «enter this occasion» control did not
   *   come either — the declare form above takes a date RANGE and an Arabic name, which is the
   *   same act with the office's own words on it, and the report below now says exactly which
   *   occasion and how many days.
   *
   * ⚠️ AND THE OCCASION NAMES RENDER IN ARABIC HERE. The block this replaces read `nameEn` while
   *   `nameAr` sat in the same object, so «Islamic New Year» was printed on an Arabic screen.
   */
  const [owed, setOwed] = useState<HolidayYearView | null>(null);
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

  /*
   * ⚠️ THE OFFICE PANE ONLY, AND SILENT ON FAILURE. This is a COMPLETENESS PROMPT about the
   * office's own entries, so it has nothing to say on the official list. And a failed read here
   * must not raise an alert over a calendar that loaded perfectly: the holidays are the subject,
   * this is advice about them, so it simply does not render.
   */
  useEffect(() => {
    if (which !== 'office') return;
    let live = true;
    void getHolidayYear(year)
      .then((v) => {
        if (live) setOwed(v);
      })
      .catch(() => {
        if (live) setOwed(null);
      });
    return () => {
      live = false;
    };
  }, [which, year]);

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

      {which === 'office' ? (
        canDeclare ? (
          <div>
            <Button
              onClick={() => setPanelOpen(true)}
              data-testid="office-holiday-add"
            >
              {t('calHolidayAddButton')}
            </Button>
          </div>
        ) : (
          /*
           * 🔴 WHY THIS READER CANNOT ADD ONE — message 73-b row 21, and a TEST is what
           * stopped it being lost.
           *
           * The retired block on `/sla-policies` said this sentence through `reducedCapability`,
           * and moving the subject here dropped it: a reader holding `sla.policy.read` and not
           * `sla.holiday.create` met the office's own list with no control and no reason. ⚠️
           * `screen-copy.test.ts` named both act keys as ORPHANED, which is that test's whole
           * subject — «a screen that used to refuse a reader now says NOTHING, and the reader
           * gets an empty table and no reason for it».
           *
           * ⛔ So the keys are NOT deleted to silence the test. They are declared Arabic for a
           *   refusal this screen still has to make, and deleting them would have turned a real
           *   regression into a green run.
           *
           * ⚠️ AND THE OFFICIAL LIST STILL SAYS NOTHING, deliberately — that half is this file's
           *   own recorded call: nobody may add to the official calendar, its intro says who
           *   maintains it, and «why can I not add 25 December» is answered before it is asked.
           *   Here the act is one an office CAN hold, so the absence is about this reader.
           */
          <p style={quietLineStyle} data-testid="office-holiday-refusal">
            {reducedCapability(
              t,
              'slapHolidayCanAct',
              'slapHolidayCannotAct',
              'sla.holiday.create',
            )}
          </p>
        )
      ) : null}

      {/*
       * ⚠️ AN EMPTY CALENDAR IS A WARNING, NOT AN EMPTY STATE. With no holiday on file every
       * BUSINESS_DAYS deadline is computed as though the office worked through every feast —
       * so the dates are WRONG in the direction that reports an office late when it is not.
       * «There are none» would describe the table and say nothing about the arithmetic.
       */}
      {which === 'office' && owed !== null && owed.holidays.length === 0 ? (
        <Note tone="warning" data-testid="office-holidays-empty-warning">
          {t('slapHolidaysEmptyWarning')}
        </Note>
      ) : null}

      {which === 'office' &&
      owed !== null &&
      owed.missingOccasions.length > 0 ? (
        <div data-testid="office-holiday-year-owes">
          <p style={quietLineStyle}>
            <strong>{t('slapHolidayYearOwes')}</strong>
          </p>
          <ul style={{ margin: '0.2rem 0', paddingInlineStart: '1.1rem' }}>
            {owed.missingOccasions.map((o) => (
              <li
                key={o.key}
                style={quietLineStyle}
                data-testid={`office-holiday-missing-${o.key}`}
              >
                {/* ⛔ `nameAr`, never `nameEn` — see this component's note above. */}
                {o.nameAr} · {o.days} {t('slapHolidayDays')}
              </li>
            ))}
          </ul>
          <p style={quietLineStyle}>{t('slapHolidayMovingNote')}</p>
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
