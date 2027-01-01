'use client';

import { useCallback, useEffect, useState } from 'react';

import {
  Button,
  FormCell,
  FormGrid,
  PickList,
  SidePanel,
  Spinner,
} from '../ui';
import type { PickOption } from '../ui/PickList';
import { TimelineLog } from '../ui/Panels';
import { FieldError } from '../ui/Field';
import { formatDateTime } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import { searchUsers } from '../../lib/pickers/picker-api';
import { inputStyle, labelStyle } from '../auth/auth-form.styles';
import {
  listOwnerTransfers,
  transferOwner,
  type OwnerTransferRecordKind,
  type OwnerTransferView,
} from '../../lib/transfer/transfer-api';
import {
  TRANSFER_REASON_MIN_LENGTH,
  transferCurrentOwnerStyle,
} from './transfer.styles';

export interface TransferOwnerActionProps {
  kind: OwnerTransferRecordKind;
  recordId: string;
  /** The reader holds `customer.owner.transfer`. ⛔ FALSE renders NOTHING, not a disabled button. */
  canTransfer: boolean;
  /** Who it belongs to now, by NAME, so the panel can say what is changing. `null` when unknown. */
  currentOwnerName: string | null;
  /** Whose it is now, so the list cannot offer a transfer that changes nothing. `null` if unknown. */
  currentOwnerUserId: string | null;
  /** Called after a successful transfer, so the screen can re-read the record. */
  onTransferred: () => void;
}

/**
 * «نقل العميل لموظف آخر» — OWNER DECISIONS 185 AND 187.
 *
 * ## ⛔ ONE COMPONENT FOR THE THREE RECORDS, WHICH IS HER RULING 2
 *
 * «صلاحية واحدة وزرّ واحد بالشكل نفسه» — the customer, the lead and the prospect. Three copies of
 * this panel would be three places for the reason floor, the self-pick guard and the refusal
 * mapping to drift, and the first drift would be a transfer on one of the three that records no
 * reason.
 *
 * ## ⛔ AND WITHOUT THE CODE THERE IS NO CONTROL AT ALL
 *
 * `docs/frontend-ux-directive.md`: a control a role cannot use does not exist on their screen.
 * ⚠️ A disabled button would be worse than useless here — it would tell every officer in the
 * office that reassigning a colleague's book is something this system does and they may not do,
 * which is a management fact on an operational screen.
 *
 * ## ⚠️ THE PICK-LIST IS THE OFFICE'S ACTIVE USERS, AND BOTH HALVES OF THAT ARE THE SERVER'S
 *
 * `UserRepository.searchForPicker` carries `isActive: true` in its own `where` and the route is
 * tenant-scoped, so «active» and «same office» are both decided there. ⛔ This component
 * re-derives neither — and the api refuses an inactive or foreign target anyway
 * (`TRANSFER_TARGET_IS_INACTIVE`, `TRANSFER_TARGET_IS_ANOTHER_OFFICE`), which is what makes the
 * picker a convenience rather than the guard: a user deactivated between the pick and the press is
 * refused by the server, not by a stale list.
 *
 * ⚠️ MEASURED: BRANCH_DEPARTMENT_MANAGER — the one seeded holder of the transfer code — already
 * reaches `GET /admin/users/search` (via `dashboard.sales.view`, per `route-role-reach.spec.ts`),
 * so decision 170 asks for no route widening here.
 *
 * ⟶ The ONE thing filtered on this side is the CURRENT owner, because offering the reader a
 *   transfer that changes nothing is offering them a refusal.
 */
export function TransferOwnerAction({
  kind,
  recordId,
  canTransfer,
  currentOwnerName,
  currentOwnerUserId,
  onTransferred,
}: TransferOwnerActionProps) {
  const { language, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<PickOption[] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  /** «who moved this before, and why» — `null` while loading, `[]` when nothing ever moved. */
  const [history, setHistory] = useState<OwnerTransferView[] | null>(null);
  /*
   * ⚠️ «{الخانة}» IS EACH CONTROL'S OWN PRINTED LABEL (decision 172) — `toUserId` is a PICK-LIST,
   * so a refusal naming it is «اختر {الخانة} من القائمة.», which is exactly right: the value came
   * from a list and the remedy is the list.
   */
  const errors = useFieldErrors({
    toUserId: t('commonTransferToEmployeeLabel'),
    reason: t('commonTransferReasonLabel'),
  });

  /*
   * 🔴 THE HISTORY, AND IT IS LOAD-BEARING RATHER THAN CONTEXT — MEASURED.
   *
   * `check:unreachable-routes-by-verb` refused `GET /owner-transfers/:kind/:id` for having a
   * client function and no control, with the instruction *«wire a screen to the one that exists,
   * or delete it»*. ⟶ The measurement that answered it: **BRANCH_DEPARTMENT_MANAGER, the one
   * seeded role that can perform a transfer, holds NO audit-reading code at all** —
   * `audit-log.read` and `workflow-history.read` are COMPLIANCE_OFFICER's and
   * EXTERNAL_AUDITOR's. So without this panel, the `OwnerTransfer` rows and audit entries a
   * manager creates are invisible to that manager through every path in the product.
   *
   * ⚠️ AND IT IS ON THE SAME CODE AS THE WRITE, which is narrower than the screens this panel
   * sits on: a reader who may not move a book has no business reading what a colleague wrote
   * about one. The record's CURRENT responsible employee is named to every reader who may open it
   * (decision 183 ruling 1) — that is the broker's fact; this is the management trail behind it.
   */
  useEffect(() => {
    /*
     * ⚠️ NO `setHistory(null)` HERE — `react-hooks/set-state-in-effect` is an ERROR in this
     * workspace and it is right: a setState in an effect BODY triggers a cascading render. The
     * reset belongs in `close()`, which every path out of the panel goes through (the footer's
     * cancel, the head's close control, Escape and the backdrop all call `onClose`).
     */
    if (!open) return;
    let cancelled = false;
    listOwnerTransfers(kind, recordId)
      .then((rows) => {
        if (!cancelled) setHistory(rows);
      })
      .catch(() => {
        /*
         * ⛔ AN EMPTY LIST, NOT A SILENT PANEL. ⚠️ And that is a stated compromise rather than a
         * free choice: a failed read and «nothing has ever moved» then look the same. The
         * alternative is an error banner inside a panel whose PURPOSE is the transfer below it,
         * which would make a failure in the context block look like a refusal of the act.
         */
        if (!cancelled) setHistory([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, kind, recordId]);

  useEffect(() => {
    // ⚠️ And no `setOptions(null)` either, for the same reason — see the effect above.
    if (!open) return;
    let cancelled = false;
    /*
     * An EMPTY term, which `GET /admin/users/search` answers with the office's own first page —
     * what a picker should open showing. `.then` rather than an awaited helper, because
     * `react-hooks/set-state-in-effect` traces into the callee.
     *
     * ⚠️ AND A FAILED LOAD IS AN EMPTY LIST, not a silent one: `PickList` renders
     * `noMatchesLabel`, so the reader is told there is nobody to pick rather than shown a box
     * that never fills.
     */
    searchUsers('')
      .then((rows) => {
        if (cancelled) return;
        setOptions(
          rows
            // ⛔ The current owner is not offered — see the header.
            .filter((r) => r.id !== currentOwnerUserId)
            .map((r) => ({ value: r.id, label: r.name })),
        );
      })
      .catch(() => {
        if (!cancelled) setOptions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, currentOwnerUserId]);

  /**
   * Every path out of the panel.
   *
   * ⚠️ IT RESETS THE READS TOO, which is where the two effects above used to do it — and the
   * lint rule that moved them is right twice over: a reader who closes the panel and reopens it
   * should not see a stale list for a frame, and `close()` is the ONE place that knows the panel
   * is going away. ⛔ Not `useState`'s initialiser and not an unmount effect: this component
   * stays mounted while the panel is shut.
   */
  const close = useCallback(() => {
    setOpen(false);
    setChosen([]);
    setReason('');
    setOptions(null);
    setHistory(null);
    errors.clear();
  }, [errors]);

  const submit = useCallback(() => {
    const toUserId = chosen[0];
    if (toUserId === undefined || busy) return;
    setBusy(true);
    errors.clear();
    transferOwner(kind, recordId, { toUserId, reason })
      .then(() => {
        setBusy(false);
        /*
         * ⚠️ THE SAME RESET AS `close()`, written out rather than calling it: `close()` also
         * clears the field errors, and clearing them here would be clearing what this branch has
         * already cleared — harmless, but it would make the success path look like a failure
         * path. ⛔ And the HISTORY must reset, because the transfer just added a row to it.
         */
        setOpen(false);
        setChosen([]);
        setReason('');
        setOptions(null);
        setHistory(null);
        onTransferred();
      })
      .catch((err: unknown) => {
        setBusy(false);
        errors.capture(err, 'commonTransferFailed');
      });
  }, [busy, chosen, errors, kind, onTransferred, reason, recordId]);

  if (!canTransfer) return null;

  /*
   * ⚠️ `disabledReason` DOES NOT IMPLY `disabled` — `Button`'s own doc says so in as many words,
   * and both are passed deliberately: `aria-disabled` is what lets the sentence be reached, and
   * the click block in the handler is what actually prevents the act.
   */
  const blocked =
    chosen.length === 0
      ? t('commonTransferNeedsEmployee')
      : reason.trim().length < TRANSFER_REASON_MIN_LENGTH
        ? t('commonTransferNeedsReason')
        : undefined;

  return (
    <>
      <Button
        variant="secondary"
        onClick={() => setOpen(true)}
        data-testid="transfer-owner-open"
      >
        {t('commonTransferOwnerAction')}
      </Button>
      <SidePanel
        open={open}
        heading={t('commonTransferOwnerAction')}
        closeLabel={t('commonClose')}
        onClose={close}
        testId="transfer-owner-panel"
        data-transfer-panel={kind}
        footer={
          <>
            <Button
              onClick={submit}
              variant="primary"
              loading={busy}
              /*
               * 🔴 BOTH, AND THE FIRST VERSION PASSED ONLY ONE. `Button`'s own doc says
               * «⛔ It does not imply `disabled`: pass `disabled` as well» — and this file's
               * comment above claimed both were passed while the code passed neither. Measured by
               * the Playwright test, which read `aria-disabled` as absent: `isInert` is
               * `disabled || loading`, so without this the reason bubble never renders and the
               * click is never blocked. **An aspirational comment, caught by an assertion.**
               */
              disabled={blocked !== undefined}
              disabledReason={blocked}
              data-testid="transfer-owner-submit"
            >
              {t('commonTransferOwnerConfirm')}
            </Button>
            <Button
              variant="secondary"
              onClick={close}
              data-testid="transfer-owner-cancel"
            >
              {t('commonCancel')}
            </Button>
          </>
        }
      >
        <FormGrid>
          {/*
            ⚠️ THE CURRENT OWNER IS STATED, AND AS PLAIN TEXT. «الموظف المسؤول» is her phrase
            (decision 183 ruling 1), and this is the one screen where a reader is about to change
            it — so not saying what it is now would be asking them to replace a value they cannot
            see. ⛔ Never an id (182 ruling 6), and ⛔ never a link: this panel changes the thing,
            it is not a navigation surface.
          */}
          <FormCell span={12}>
            <p
              style={transferCurrentOwnerStyle}
              data-transfer-current-owner="true"
            >
              {`${t('commonResponsibleEmployee')}: ${currentOwnerName ?? t('commonTransferOwnerUnknown')}`}
            </p>
          </FormCell>
          <FormCell span={6}>
            <span style={labelStyle}>{t('commonTransferToEmployeeLabel')}</span>
            {options === null ? (
              <Spinner label={t('commonLoading')} />
            ) : (
              <PickList
                options={options}
                selected={chosen}
                onChange={setChosen}
                label={t('commonTransferToEmployeeLabel')}
                searchLabel={t('commonSearch')}
                noMatchesLabel={t('commonTransferNoEmployees')}
                testId="transfer-owner-picklist"
              />
            )}
            {errors.fieldError('toUserId') ? (
              <FieldError id="transfer-to-error">
                {errors.fieldError('toUserId')}
              </FieldError>
            ) : null}
          </FormCell>
          <FormCell span={6}>
            <label htmlFor="transfer-reason" style={labelStyle}>
              {t('commonTransferReasonLabel')}
            </label>
            <textarea
              {...errors.fieldProps('reason', 'transfer-reason-error')}
              id="transfer-reason"
              required
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              style={inputStyle}
              dir="auto"
              data-testid="transfer-owner-reason"
            />
            {errors.fieldError('reason') ? (
              <FieldError id="transfer-reason-error">
                {errors.fieldError('reason')}
              </FieldError>
            ) : null}
          </FormCell>
          {errors.banner !== null ? (
            <FormCell span={12}>
              <FieldError id="transfer-owner-banner">
                {errors.banner}
              </FieldError>
            </FormCell>
          ) : null}
          {/*
            «سجلّ التنقّلات» for the OWNER rather than the stage — the leads panel's own precedent
            (§3), and the same `TimelineLog`. ⛔ It renders NOTHING when nothing has ever moved:
            an empty log on a record that has only ever had one owner is a heading with no
            information under it, and this panel's subject is the transfer below.
          */}
          {history !== null && history.length > 0 ? (
            <FormCell span={12}>
              <h3 style={labelStyle}>{t('commonTransferHistoryHeading')}</h3>
              <TimelineLog
                data-transfer-history="true"
                entries={history.map((h) => ({
                  when: formatDateTime(h.at, language),
                  /*
                    ⛔ NAMES, NEVER IDS (182 ruling 6) — and `—` where a name could not be
                    resolved, which happens for a past owner whose account is gone. ⚠️ The api
                    sends `null` rather than falling back to the id, so there is no way for one to
                    reach this line.
                  */
                  what: `${h.fromName ?? t('commonEmptyField')} → ${h.toName ?? t('commonEmptyField')}`,
                  who: `${h.transferredByName ?? t('commonEmptyField')} · ${h.reason}`,
                }))}
              />
            </FormCell>
          ) : null}
        </FormGrid>
      </SidePanel>
    </>
  );
}
