'use client';

/**
 * THE TWO CONTROLS AN SLA POLICY ROW CARRIES — the duration a manager edits in place, and the
 * save/activate/deactivate acts beside it.
 *
 * ## ⚠️ WHY THEY ARE COMPONENTS RATHER THAN JSX IN THE PAGE
 *
 * `/sla-policies` moved onto `ListPage` in message 70 §5, and `Pipeline` takes a row's cells and
 * its action as VALUES — so a cell holding a `<div>` with two children, an `onChange` closure and
 * three permission branches would be fifty lines of markup inside an object literal, which is
 * where the six private `Stat` helpers this message deleted all started.
 *
 * ⛔ AND NOT ONE COMPONENT FOR BOTH. The duration field is a CELL under «المدة» and the acts are
 * the row's ACTION column; one component spanning both would have to render into two table cells,
 * which a component cannot do without the caller spreading its output — and that is how a column
 * ends up carrying a control that belongs in another one, which is the defect `/invoices` had.
 *
 * ## ⚠️ THE DRAFT LIVES IN THE PAGE, NOT HERE
 *
 * Both halves read the same `draft`: the field writes it and the save button is disabled while it
 * equals the stored value. A draft owned by either component would have to be lifted the moment
 * the other needed it, and a draft owned by BOTH is two sources for one number.
 */

import { TextInput } from '../ui/Field';
import { Button } from '../ui/Button';
import { ConfirmButton } from '../ui/ConfirmDialog';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  activateSlaPolicy,
  deactivateSlaPolicy,
  updateSlaPolicy,
  type SlaPolicy,
} from '../../lib/sla/sla-policy-api';
import { slaProcessName } from '../../lib/sla/sla-process-names';
import { slaDurationFieldStyle, slaMetaStyle } from './sla.styles';

/**
 * The duration cell for a reader who may change it.
 *
 * ⛔ A reader who may NOT gets a plain string from the page — not this component with its input
 * disabled, because a disabled number box reads as «you could change this if you tried harder»
 * where the figure alone reads as what it is: a fact.
 */
export function SlaDurationField({
  policy,
  draft,
  onDraft,
  unitLabel,
  label,
}: {
  policy: SlaPolicy;
  draft: string | undefined;
  onDraft: (value: string) => void;
  unitLabel: string;
  label: string;
}) {
  const { t } = useLanguage();
  return (
    <span style={slaDurationFieldStyle}>
      <TextInput
        aria-label={label}
        type="number"
        min={policy.durationFloorDays ?? 0}
        value={draft ?? String(policy.durationValue)}
        onChange={(e) => onDraft(e.target.value)}
        style={{ width: '5rem' }}
        data-sla-duration={policy.id}
      />
      <span>{unitLabel}</span>
      {policy.durationFloorDays ? (
        <span style={slaMetaStyle} data-sla-duration-floor={policy.id}>
          {t('m11sDurationFloor', {
            الأيام: String(policy.durationFloorDays),
          })}
        </span>
      ) : null}
    </span>
  );
}

/**
 * The row's acts.
 *
 * ⚠️ THE SAVE IS DISABLED WHILE THE DRAFT EQUALS THE STORED VALUE, which is the property that
 * makes an in-place edit safe to leave on screen: a reader cannot send a request that changes
 * nothing, so the audit trail carries no entry for a row somebody merely looked at.
 */
export function SlaRowActions({
  policy,
  draft,
  busy,
  canUpdate,
  canDeactivate,
  onSaved,
  run,
}: {
  policy: SlaPolicy;
  draft: string | undefined;
  busy: boolean;
  canUpdate: boolean;
  canDeactivate: boolean;
  /** Told WHICH figure was saved: one typed while the save was on its way is not it. */
  onSaved: (savedDraft: string) => void;
  run: (fn: () => Promise<unknown>, settled?: () => void) => void;
}) {
  const { t } = useLanguage();
  const current = draft ?? String(policy.durationValue);

  return (
    <span style={slaDurationFieldStyle}>
      {canUpdate ? (
        <Button
          variant="secondary"
          size="sm"
          disabled={busy || current === String(policy.durationValue)}
          onClick={() =>
            void run(
              () =>
                updateSlaPolicy(policy.id, {
                  durationValue: Number(current),
                }),
              () => onSaved(current),
            )
          }
        >
          {t('slapSave')}
        </Button>
      ) : null}
      {!canDeactivate ? null : policy.status === 'ACTIVE' ? (
        <ConfirmButton
          variant="secondary"
          size="sm"
          disabled={busy}
          onConfirm={() => run(() => deactivateSlaPolicy(policy.id))}
          triggerLabel={t('slapDeactivate')}
          confirmLabel={t('slapDeactivate')}
          cancelLabel={t('commonCancel')}
          heading={t('commonConfirmHeading')}
          /*
           * ⚠️ THE BODY IS THE PROCESS NAME A READER CAN READ, not `policyName`.
           *
           * It used to be `policy.policyName` — an English sentence — so an Arabic reader
           * confirming a deactivation was shown the one English string on the screen, inside the
           * dialog that asks whether they are sure. §3 finding 12 took that column off the table
           * and the dialog kept it.
           */
          body={slaProcessName(policy.processType, t)}
          irreversibleNote={t('commonIrreversible')}
          testId="sla-policy-deactivate"
        />
      ) : (
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() => void run(() => activateSlaPolicy(policy.id))}
        >
          {t('slapActivate')}
        </Button>
      )}
    </span>
  );
}
