'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import {
  getOfficeSettings,
  LEAD_STALE_AFTER_DAYS_MAX,
  LEAD_STALE_AFTER_DAYS_MIN,
  setLeadStaleAfterDays,
} from '../../lib/admin/office-settings-api';
import { Button, Card, Field, Spinner, TextInput } from '../ui';
import { FieldError } from '../ui/Field';
import { successStyle } from '../auth/auth-form.styles';
import { Form } from '../../components/ui';

/**
 * 🔴 OWNER DECISION 167/15 — «حدّ "راكد" في مسار العملاء إعداد للمكتب، الافتراضي ١٠ أيام».
 *
 * ## ⚠️ WHY IT IS ON THIS SCREEN, WHICH IS A STATED JUDGEMENT RATHER THAN THE OBVIOUS PLACE
 *
 * Owner message 66 §2.3 says to put the setting on decision 138's office-values screen «if that
 * screen can hold it». **It cannot — that screen is not built**, and the measurement is what
 * settles it rather than an impression:
 *
 *   * `LegalValue`, `POST /legal-values` and the codes `legal-value.declare` / `legal-value.read`
 *     exist on the server (decision 138 ruling أ chose module 1 for exactly that reason).
 *   * No screen under `apps/web/app/(app)/` reads them, and there is no `/settings/legal-values`
 *     destination in `destinations.ts`.
 *   * Both codes hold **0 grants** across all 12 seeded roles, measured off
 *     `apps/web/e2e/fixtures/role-permissions.ts`, which is generated from the seeded database.
 *
 * ⟶ So a control placed there would be one nobody in any office could reach, and §3's own test
 *   («stale appears … after the office changes the value») could not run without a grant message
 *   66 forbids. Building that screen is decision 138's work; pre-empting it here would make two
 *   homes for one concept.
 *
 * ⛔ AND IT IS NOT ON THE LEADS SCREEN EITHER, also by measurement: `duty-segregation.mode.declare`
 * is OFFICE_ADMINISTRATOR's alone, and OFFICE_ADMINISTRATOR does **not** hold `lead.list.read`
 * (BRANCH_DEPARTMENT_MANAGER, EXECUTIVE_MANAGEMENT and SALES_RELATIONSHIP_OFFICER do). A control
 * on a screen its only holder cannot open is decision 170's empty-beneath-its-own-gate defect.
 *
 * ⟶ This screen is where this office declares its own posture, and it ALREADY carries a second
 *   unrelated office-wide setting behind the same code — the DPO designation, whose controller
 *   comment says the reuse «widens what the code does and is reported rather than slipped in».
 *   This is the same reuse, reported the same way.
 *
 * ## IT TAKES `canDeclare` RATHER THAN READING THE PERMISSION AGAIN
 *
 * The `DpoAssignmentSection` precedent, for its reason: three controls on one page reading the
 * same code three times is three chances for them to disagree about who may write.
 */
export function LeadStaleThresholdSection({
  canDeclare,
}: {
  canDeclare: boolean;
}) {
  const { t } = useLanguage();
  const [days, setDays] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const errors = useFieldErrors({ days: t('leadsStaleSettingLabel') });

  const load = useCallback(async () => {
    try {
      const view = await getOfficeSettings();
      setDays(String(view.leadStaleAfterDays));
      setLoadError(null);
    } catch (err) {
      setLoadError(actionErrorText(err, t, 'commonTryAgain'));
    } finally {
      setLoaded(true);
    }
  }, [t]);

  useEffect(() => {
    if (!canDeclare) return;
    void (async () => {
      await load();
    })();
  }, [canDeclare, load]);

  /*
   * ⛔ NOTHING RENDERS FOR A READER WHO MAY NOT WRITE IT. The frontend directive's rule — a
   * control a role cannot use does not exist on their screen — and the read is gated on the same
   * code, so for anybody else this section would be a heading over a failed fetch.
   */
  if (!canDeclare) return null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    errors.clear();
    setBusy(true);
    try {
      const view = await setLeadStaleAfterDays(Number(days));
      setDays(String(view.leadStaleAfterDays));
      setSaved(true);
    } catch (err) {
      /*
       * ⛔ `capture`, NOT `err.message`. A number outside 1–365 comes back as decision 172's
       * `VALIDATION_FAILED` with the field and the rule, so the reader sees HER sentence under
       * the box — not «days must not be greater than 365» in English on an Arabic screen.
       */
      errors.capture(err, 'leadsStaleSettingError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t('leadsStaleSettingLabel')} data-lead-stale-setting="">
      <p>{t('leadsStaleSettingHint')}</p>
      {!loaded ? (
        <Spinner label={t('commonLoading')} />
      ) : loadError ? (
        /*
         * ⚠️ NAMED, because this screen holds THREE independent sections now and each has its own
         * load error. A spec reaching for `main`'s `role="alert"` resolves to more than one —
         * which is exactly what CI caught on `duty-segregation-mode.spec.ts`, as a strict-mode
         * violation rather than a wrong assertion.
         */
        <p role="alert" data-lead-stale-error="">
          {loadError}
        </p>
      ) : (
        <Form
          labels={{ days: t('leadsStaleSettingLabel') }}
          onValidSubmit={(e) => void submit(e)}
        >
          <Field
            name="days"
            label={t('leadsStaleSettingLabel')}
            error={errors.fieldError('days')}
          >
            {(props) => (
              <TextInput
                {...props}
                {...errors.fieldProps('days', 'lead-stale-days-error')}
                type="number"
                inputMode="numeric"
                min={LEAD_STALE_AFTER_DAYS_MIN}
                max={LEAD_STALE_AFTER_DAYS_MAX}
                required
                value={days}
                onChange={(e) => setDays(e.target.value)}
                data-lead-stale-days=""
              />
            )}
          </Field>
          {errors.fieldError('days') ? (
            <FieldError id="lead-stale-days-error">
              {errors.fieldError('days')}
            </FieldError>
          ) : null}
          <Button
            type="submit"
            variant="primary"
            disabled={busy}
            data-lead-stale-save=""
          >
            {busy ? t('commonLoading') : t('commonSave')}
          </Button>
          {saved ? (
            <p role="status" style={successStyle} data-lead-stale-saved="">
              {t('leadsStaleSettingSaved')}
            </p>
          ) : null}
          {errors.banner ? <p role="alert">{errors.banner}</p> : null}
        </Form>
      )}
    </Card>
  );
}
