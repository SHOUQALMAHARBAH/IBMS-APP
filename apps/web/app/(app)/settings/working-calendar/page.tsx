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
        description={t('calWeekIntro')}
        tabs={[{ key: 'week', label: t('calWeekTab'), count: null }]}
        activeTab="week"
        onSelectTab={() => undefined}
        tabStripLabel={t('calWeekHeading')}
        createAction={
          canDeclare ? (
            <Button
              onClick={() => setPanelOpen(true)}
              data-testid="working-week-declare"
            >
              {t('calWeekDeclareButton')}
            </Button>
          ) : null
        }
      >
        {chain === null && loadError === null ? (
          <SkeletonList rows={3} label={t('slapHolidayLoading')} />
        ) : null}

        <div style={calendarStackStyle}>
          {inForce !== null ? (
            <div data-testid="working-week-in-force" style={inForceBlockStyle}>
              <h3>{t('calWeekInForceHeading')}</h3>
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
                        <Td>{formatDate(link.effectiveFrom, language)}</Td>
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
