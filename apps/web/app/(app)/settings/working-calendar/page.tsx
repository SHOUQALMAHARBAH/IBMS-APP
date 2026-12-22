'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../../../lib/auth/auth-context';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { hasPermission } from '../../../../lib/auth/permissions';
import {
  declareWorkingWeek,
  readWorkingWeek,
  type WorkingWeekChain,
} from '../../../../lib/calendar/working-calendar-api';
import {
  Badge,
  Button,
  DateField,
  ErrorState,
  Field,
  Form,
  Note,
  PageHeader,
  SidePanel,
  SkeletonList,
  Table,
  Td,
  Th,
  TextInput,
  Tr,
} from '../../../../components/ui';
import { SettingsPage } from '../../../../components/templates';
import { HolidayCalendars } from '../../../../components/calendar/HolidayCalendars';
import { InspectionBook } from '../../../../components/calendar/InspectionBook';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { useFieldErrors } from '../../../../lib/i18n/use-field-errors';
import { quietLineStyle } from '../../../../components/ui/design-system.styles';
import { successStyle } from '../../../../components/auth/auth-form.styles';
import {
  calendarStackStyle,
  checkboxRowStyle,
  inForceBlockStyle,
} from '../../../../components/calendar/working-calendar.styles';
import { formatDate } from '../../../../lib/i18n/format';
import { todayForDateInput } from '../../../../components/ui/Field';
import {
  WEEKDAY_KEYS,
  restDayWords,
  workingDayWords,
} from '../../../../lib/calendar/weekday-words';

/**
 * THE OFFICE'S OWN WORKING WEEK — OWNER DECISION 200 RULING 1, message 73 row 9.
 *
 * *«كلُّ مكتبٍ يحدّد أيامَ عطلتِه الأسبوعية»*. Until this shipped, every office on the platform
 * counted working days on a hard-coded Friday+Saturday — right for most offices in Jordan, and
 * never a thing anybody had decided.
 *
 * ## THE SHAPE IS `SettingsPage` — DECISION 195 RULING 1
 *
 * One tab today and the holiday tabs join it, which is why the template is here from the start:
 * this screen's subject is «the calendar», and the week is the first of three things in it.
 *
 * ## 🔴 THE DECLARE CONTROL IS GATED AND THE SCREEN IS NOT
 *
 * `sla.policy.read` opens it — the same code the holiday calendar already reads under, by that
 * file's own argument that reading which days a deadline skipped is part of reading the deadline.
 * `calendar.working-week.declare` is a NEW code granted to NO role (owner decision 131), so the
 * button appears for nobody until this office's administrator grants it. ⛔ That is the decision
 * working, not an unfinished screen: a reader who cannot declare still sees the week in force and
 * the chain behind it, which is what they came for.
 */
/**
 * Is this the chain's FIRST link — the week that was always in force?
 *
 * 🔴 WALK FINDING Q6. `packages/db/prisma/seed.ts` writes the first link with
 * `effectiveFrom: new Date(Date.UTC(1970, 0, 1))` and says why in its own `reason` column: «the
 * week every deadline in this database was already computed with, recorded so that nothing moves
 * until this office chooses otherwise». It has to precede every date that exists, and the epoch is
 * the only value that does.
 *
 * ⛔ COMPARED AS AN INSTANT, AND `check:date-formatting` IS WHY. The first version read
 * `effectiveFrom.slice(0, 10) === '1970-01-01'`, and that gate refused it by name: a slice is the
 * UTC day, so in Amman it answers for YESTERDAY between midnight and 03:00. The gate is about
 * PRINTING a date and this only compares one — and it is right anyway, because the same offset
 * that misprints a date also misreads this one.
 *
 * ⚠️ AND THE BOUND IS THE WHOLE OF 1970, not the millisecond zero. `Date.parse` of a value an
 * offset has shifted lands a few hours either side of the epoch, and no office declaration can
 * precede this screen by fifty years — so «earlier than 1971» is the sentinel with room in it.
 */
const BEFORE_ANY_OFFICE_CHOSE = Date.UTC(1971, 0, 1);

function isTheBeginning(effectiveFrom: string): boolean {
  const at = Date.parse(effectiveFrom);
  return Number.isFinite(at) && at < BEFORE_ANY_OFFICE_CHOSE;
}

export default function WorkingCalendarPage() {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const [chain, setChain] = useState<WorkingWeekChain | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [restDays, setRestDays] = useState<number[]>([]);
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  /*
   * ⛔ CLIENT STATE AND NOT A QUERY STRING, which is the call `/customers/[id]`'s panes made and
   * recorded: writing the tab back to the URL on every switch would put a history entry behind
   * each of three panes, so Back would walk the tabs instead of leaving the screen.
   */
  const [tab, setTab] = useState<'week' | 'official' | 'office' | 'book'>(
    'week',
  );
  const labels = useMemo(
    () => ({
      restDays: t('calWeekRestDaysLabel'),
      effectiveFrom: t('calWeekEffectiveFromLabel'),
      reason: t('calWeekReasonLabel'),
    }),
    [t],
  );
  const refusal = useFieldErrors(labels);

  const canDeclare = hasPermission(user, 'calendar.working-week.declare');
  /*
   * ⚠️ EITHER CODE OPENS THE SCREEN. `sla.policy.read` is the five roles that read deadlines, and
   * a role granted only the declare code must be able to see the week it may change — the api's
   * GET is the same any-of, and a screen narrower than its own route is a refusal on a page the
   * reader is entitled to.
   */
  const canRead = hasPermission(user, 'sla.policy.read') || canDeclare;
  /*
   * ⚠️ A DIFFERENT CODE FROM THE WEEK'S, and the one `permissions.ts` already wrote for this act:
   * «Add a public holiday to the business-day calendar every SLA deadline is counted against»,
   * held by three roles. ⛔ A new code would put a control three roles can already press behind a
   * grant nobody has made.
   */
  const canAddHoliday = hasPermission(user, 'sla.holiday.create');

  const load = useCallback(async () => {
    if (!canRead) return;
    try {
      setChain(await readWorkingWeek());
      setLoadError(null);
    } catch {
      setLoadError(t('calWeekLoadError'));
    }
  }, [canRead, t]);

  useEffect(() => {
    // The async IIFE, not a bare `void load()` — `react-hooks/set-state-in-effect` refuses that,
    // and `/bcp-dr-plans` records the same fix one screen over.
    void (async () => {
      await load();
    })();
  }, [load]);

  async function submit() {
    refusal.clear();
    setMessage(null);
    try {
      await declareWorkingWeek({
        restDays,
        effectiveFrom,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      setMessage(t('calWeekDeclared'));
      setPanelOpen(false);
      setReason('');
      await load();
    } catch (err) {
      /*
       * ⚠️ THE PANEL STAYS OPEN ON A FAILURE, with the reader's own choices still on screen —
       * the `/communications` call. A refused declaration that closed the panel would make
       * somebody re-tick their days to read why the first attempt was refused.
       */
      refusal.capture(err, 'calWeekLoadError');
    }
  }

  if (!canRead) {
    return (
      <main style={pageStackStyle}>
        <PageHeader title={t('calWeekHeading')} />
        <p role="status">
          {permissionRefusal(t, 'slapRefusalAct', 'sla.policy.read')}
        </p>
      </main>
    );
  }

  const inForce = chain?.restDaysInForce ?? null;

  return (
    <main style={pageStackStyle}>
      {loadError ? <ErrorState title={loadError} /> : null}
      {message ? (
        <p role="status" style={successStyle}>
          {message}
        </p>
      ) : null}

      <SettingsPage
        title={t('calWeekHeading')}
        /*
         * ⚠️ THE SCREEN'S OWN SENTENCE, NOT THE WEEK'S — found by opening the holidays tab and
         * reading the header above it, which still described the weekly rest days. A page
         * description that belongs to one pane is a claim about something that is not on screen.
         */
        description={t('calScreenIntro')}
        /*
         * 🔴 THREE TABS, AND THE COUNTS ARE `null` ON ALL THREE — owner decision 200.
         *
         * ⚠️ A count beside «العطل الرسمية» would be a figure for ONE YEAR shown beside a tab that
         * is not about a year, and a zero beside «عطل مكتبك» before the read lands reads as «this
         * office has declared none» when what is true is that nothing has arrived yet. The
         * `/retention-disposal` call, for the same reason.
         */
        tabs={[
          { key: 'week', label: t('calWeekTab'), count: null },
          { key: 'official', label: t('calOfficialTab'), count: null },
          { key: 'office', label: t('calOfficeTab'), count: null },
          /*
           * 🔴 THE INSPECTION BOOK — owner decision 200 ruling 5, «وتظهر في دفتر التفتيش».
           *
           * ⚠️ ON THIS SCREEN rather than its own route, because the question it answers is «what
           * did my calendar do to my deadlines» — and the two calendars that did it are the tabs
           * beside it. A separate destination would make somebody hold a date in their head while
           * they went to look.
           */
          { key: 'book', label: t('calBookTab'), count: null },
        ]}
        activeTab={tab}
        onSelectTab={(next) =>
          setTab(next as 'week' | 'official' | 'office' | 'book')
        }
        tabStripLabel={t('calWeekHeading')}
        /*
         * ⚠️ THE HEADER ACTION FOLLOWS THE OPEN TAB. Declaring a WEEK and declaring a HOLIDAY are
         * two different acts behind two different codes, and one button in the header naming the
         * other tab's act is the `/operational-pi-risk` defect. ⟶ The week's control is here; the
         * holiday's is inside its own pane, where the list it adds to is.
         */
        createAction={
          canDeclare && tab === 'week' ? (
            <Button
              onClick={() => setPanelOpen(true)}
              data-testid="working-week-declare"
            >
              {t('calWeekDeclareButton')}
            </Button>
          ) : null
        }
      >
        {tab === 'official' || tab === 'office' ? (
          <HolidayCalendars
            which={tab}
            canDeclare={canAddHoliday}
            year={new Date().getUTCFullYear()}
          />
        ) : null}

        {tab === 'book' ? <InspectionBook /> : null}

        {tab === 'week' && chain === null && loadError === null ? (
          <SkeletonList rows={3} label={t('slapHolidayLoading')} />
        ) : null}

        <div style={tab === 'week' ? calendarStackStyle : { display: 'none' }}>
          {inForce !== null ? (
            <div data-testid="working-week-in-force" style={inForceBlockStyle}>
              <h3>{t('calWeekInForceHeading')}</h3>
              {/* The pane's own sentence, which the two holiday panes already carried. */}
              <p style={quietLineStyle}>{t('calWeekIntro')}</p>
              {/*
               * 🔴 BOTH HALVES, WHICH IS THE ONE THING THIS BLOCK MUST NOT GET WRONG. «Rest days:
               * Friday, Saturday» leaves the reader to work out what is left, and the question they
               * actually have is «which days does a three-working-day deadline count». ⛔ And an
               * office with NO rest day reads as an empty cell unless it is said in words.
               */}
              <p>
                <strong>{t('calWeekRestDaysLabel')}:</strong>{' '}
                {inForce.length === 0
                  ? t('calWeekNoRestDays')
                  : restDayWords(inForce, t)}
              </p>
              <p style={quietLineStyle}>
                <strong>{t('calWeekWorkingDaysLabel')}:</strong>{' '}
                {workingDayWords(inForce, t)}
              </p>
            </div>
          ) : null}

          {chain !== null ? (
            <section>
              <h3>{t('calWeekChainHeading')}</h3>
              <p style={quietLineStyle}>{t('calWeekChainIntro')}</p>
              <Table data-working-week-chain="true">
                <thead>
                  <Tr>
                    <Th>{t('calWeekColRestDays')}</Th>
                    <Th>{t('calWeekColEffectiveFrom')}</Th>
                    <Th>{t('calWeekColDeclaredBy')}</Th>
                    <Th>{t('calWeekColDeclaredAt')}</Th>
                    <Th>{t('calWeekColReason')}</Th>
                  </Tr>
                </thead>
                <tbody>
                  {chain.links.length === 0 ? (
                    <Tr>
                      <Td colSpan={5}>{t('calWeekNone')}</Td>
                    </Tr>
                  ) : (
                    chain.links.map((link) => (
                      <Tr key={link.id} data-working-week-link={link.id}>
                        <Td>
                          {link.restDays.length === 0
                            ? t('calWeekNoRestDays')
                            : restDayWords(link.restDays, t)}{' '}
                          {link.id === chain.inForceId ? (
                            <Badge tone="success">
                              {t('calWeekInForceBadge')}
                            </Badge>
                          ) : null}
                        </Td>
                        {/*
                         * 🔴 WALK FINDING Q6 — «يسري من 1/1/1970». The epoch is what the FIRST
                         * link of every chain carries, deliberately: it is the week every deadline
                         * in this database was already computed with, so it has to cover every
                         * date that came before this screen existed. ⛔ The stored value is not
                         * moved — that would make an older deadline uninterpretable, which is the
                         * one thing the chain exists to prevent. ⟶ The render says what it MEANS.
                         *
                         * ⚠️ Keyed on the EPOCH and not on `declaredByName === null`: the two
                         * happen to coincide today, and the fact being stated is about the DATE.
                         */}
                        <Td>
                          {isTheBeginning(link.effectiveFrom)
                            ? t('calWeekFromTheBeginning')
                            : formatDate(link.effectiveFrom, language)}
                        </Td>
                        {/*
                         * ⚠️ «The system, at migration» RATHER THAN AN EMPTY CELL. The first link of
                         * every chain was written by the migration and nobody declared it — an empty
                         * cell there reads as a missing record, where the honest fact is that this
                         * week is the one the product always used.
                         */}
                        <Td>{link.declaredByName ?? t('calWeekBySystem')}</Td>
                        <Td>{formatDate(link.declaredAt, language)}</Td>
                        {/*
                         * 🔴 THE SYSTEM'S LINK TAKES THE PRODUCT'S OWN SENTENCE — found by opening
                         * the screen rather than by a test. The migration wrote its `reason` in
                         * ENGLISH, for an engineer reading a migration, and it is the first row every
                         * office meets in its own chain: an Arabic reader was shown «The week every
                         * deadline in this database was already computed with».
                         *
                         * ⛔ AN OFFICE'S OWN REASON IS NEVER TOUCHED. It is what somebody typed, in
                         * whatever language they typed it, and rewriting it would be the product
                         * putting words in a declaration.
                         *
                         * ⚠️ And the English stays in the COLUMN. The database row is the record; what
                         * changes is which sentence the screen reads for the one link nobody declared.
                         */}
                        <Td>
                          {link.declaredByName === null
                            ? t('calWeekSystemReason')
                            : (link.reason ?? '')}
                        </Td>
                      </Tr>
                    ))
                  )}
                </tbody>
              </Table>
            </section>
          ) : null}
        </div>
      </SettingsPage>

      <SidePanel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        heading={t('calWeekDeclareButton')}
        closeLabel={t('commonClose')}
        testId="working-week-panel"
      >
        <Form
          labels={labels}
          onValidSubmit={submit}
          serverError={refusal.fieldError}
        >
          {refusal.banner ? <Note tone="warning">{refusal.banner}</Note> : null}
          {/*
           * ⛔ TICK BOXES AND NOT A `Field`. A `Field` draws its label ABOVE its control, and a
           * checkbox reads as its label's subject only when the words sit beside it — the
           * `/employees` call, and `checkboxRowStyle` is the shape that file already settled.
           */}
          <fieldset>
            <legend>{t('calWeekRestDaysLabel')}</legend>
            <p style={quietLineStyle}>{t('calWeekRestDaysHint')}</p>
            {WEEKDAY_KEYS.map((key, day) => (
              <label key={key} style={checkboxRowStyle}>
                <input
                  type="checkbox"
                  name={`restDay-${day}`}
                  checked={restDays.includes(day)}
                  onChange={(e) =>
                    setRestDays((prev) =>
                      e.target.checked
                        ? [...prev, day].sort((a, b) => a - b)
                        : prev.filter((d) => d !== day),
                    )
                  }
                />
                {t(key)}
              </label>
            ))}
          </fieldset>

          {/*
           * ⚠️ `name` IS LOAD-BEARING AND WAS MISSING FROM THE PRIMITIVE UNTIL THIS CALLER.
           * `Form` words «{الخانة} مطلوبة.» by reading the invalid control's `name` against its
           * own `labels` map, so a required date with no name is refused by the browser with
           * nothing under it to say why.
           */}
          <DateField
            name="effectiveFrom"
            label={t('calWeekEffectiveFromLabel')}
            hint={t('calWeekEffectiveFromHint')}
            value={effectiveFrom}
            onChange={setEffectiveFrom}
            required
            min={todayForDateInput()}
            error={refusal.fieldError('effectiveFrom')}
            testId="working-week-effective-from"
          />

          <Field name="reason" label={t('calWeekReasonLabel')}>
            {(fieldProps) => (
              <TextInput
                {...fieldProps}
                name="reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
              />
            )}
          </Field>

          <Button type="submit" variant="primary">
            {t('calWeekSubmit')}
          </Button>
        </Form>
      </SidePanel>
    </main>
  );
}
