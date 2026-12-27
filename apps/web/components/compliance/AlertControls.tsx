'use client';

/**
 * `/transaction-monitoring`'s LOG FORM AND ITS ROW ACTS — lifted out of the page when it moved onto
 * `ListPage` in message 70 §5, for the same reason as every other conversion in this batch:
 * `Pipeline` takes a row's action as a VALUE, and three buttons behind a two-step escalation
 * branch do not belong inside an object literal.
 *
 * ⛔ THE STATE STAYS IN THE PAGE, which owns the three form fields and clears them on success.
 */

import { Button } from '../ui/Button';
import { Field, Select, TextArea } from '../ui/Field';
import { Form } from '../ui/Form';
import { EntitySearch } from '../ui/EntitySearch';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  TRANSACTION_MONITORING_PATTERN_TYPES,
  closeTransactionMonitoringAlert,
  escalateTransactionMonitoringAlert,
  reportTransactionMonitoringAlertToAuthority,
  type TransactionMonitoringAlert,
} from '../../lib/compliance-risk/transaction-monitoring-api';
import { alertActionRowStyle } from './audit-finding.styles';

/**
 * Logging an alert by hand.
 *
 * ⚠️ `Form` AND NOT A BARE `<form>`. None of these three is `required` — an alert may be raised
 * against a pattern with no single customer behind it, and the detail is optional — so the browser
 * bubble was not the defect here; what WAS is that `EntitySearch` sets its own custom validity
 * («اختر {الخانة} من القائمة.») and a bare form has nothing to render it. Inside `Form` that
 * sentence reaches the reader.
 */
export function NewAlertForm({
  customerId,
  onCustomerId,
  patternType,
  onPatternType,
  detailText,
  onDetailText,
  busy,
  onSubmit,
}: {
  customerId: string;
  onCustomerId: (value: string) => void;
  patternType: string;
  onPatternType: (value: string) => void;
  detailText: string;
  onDetailText: (value: string) => void;
  busy: boolean;
  onSubmit: () => void;
}) {
  const { t } = useLanguage();
  return (
    <Form
      labels={{
        customerId: t('tmCustomerIdOptionalLabel'),
        patternType: t('tmPatternLabel'),
        detailText: t('tmDetailLabel'),
      }}
      onValidSubmit={onSubmit}
      data-testid="tm-form"
    >
      <EntitySearch
        kind="customer"
        name="customerId"
        value={customerId}
        onChange={onCustomerId}
        label={t('tmCustomerIdOptionalLabel')}
      />
      <Field label={t('tmPatternLabel')} name="patternType">
        {(fieldProps) => (
          <Select
            {...fieldProps}
            name="patternType"
            value={patternType}
            onChange={(e) => onPatternType(e.target.value)}
          >
            {TRANSACTION_MONITORING_PATTERN_TYPES.map((p) => (
              <option key={p} value={p}>
                {t(ENUM_LABEL.TransactionMonitoringPattern[p])}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t('tmDetailLabel')} name="detailText">
        {(fieldProps) => (
          <TextArea
            {...fieldProps}
            name="detailText"
            value={detailText}
            onChange={(e) => onDetailText(e.target.value)}
            rows={3}
          />
        )}
      </Field>
      <Button type="submit" variant="primary" loading={busy}>
        {busy ? t('tmSavingButton') : t('tmLogButton')}
      </Button>
    </Form>
  );
}

/**
 * The row's acts, in the order the obligation runs.
 *
 * ⛔ ESCALATE *OR* REPORT, NEVER BOTH, which is the shipped shape and the one worth preserving: an
 * alert must be escalated to a suspicious activity before it can be reported to the authority, so
 * offering both at once would offer one control certain to be refused.
 */
export function AlertRowActions({
  alert,
  busy,
  run,
  canEscalate,
  canClose,
}: {
  alert: TransactionMonitoringAlert;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => void;
  /** `aml.escalate` — escalating and reporting. */
  canEscalate: boolean;
  /** MODULE 15 part 0 item 2 — closing is its own code (`aml.alert.close`), split from opening. */
  canClose: boolean;
}) {
  const { t } = useLanguage();
  return (
    <span style={alertActionRowStyle}>
      {!canEscalate ? null : !alert.escalatedToSuspiciousActivity ? (
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() =>
            void run(() => escalateTransactionMonitoringAlert(alert.id))
          }
        >
          {t('tmEscalateButton')}
        </Button>
      ) : !alert.reportedToAuthorityAt ? (
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() =>
            void run(() =>
              reportTransactionMonitoringAlertToAuthority(alert.id),
            )
          }
        >
          {t('tmReportButton')}
        </Button>
      ) : null}
      {canClose ? (
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          data-testid={`alert-close-${alert.id}`}
          onClick={() =>
            void run(() => closeTransactionMonitoringAlert(alert.id))
          }
        >
          {t('tmCloseButton')}
        </Button>
      ) : null}
    </span>
  );
}
