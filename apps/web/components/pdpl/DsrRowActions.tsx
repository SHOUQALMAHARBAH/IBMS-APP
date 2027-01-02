'use client';

/**
 * A DATA-SUBJECT REQUEST'S ACTS — lifted out of `app/(app)/dsr/page.tsx` when that screen moved
 * onto `ListPage` in message 70 §5.
 *
 * It is the largest action cell in the product: two text boxes, a tick box, the statutory clock
 * and SEVEN buttons, every one behind a status condition — and `Pipeline` takes a row's action as
 * a VALUE, so none of it can live inside an object literal.
 *
 * ⚠️ AND THE CLOSE BLOCK WAS AN IIFE INSIDE THE MARKUP. An IIFE in JSX is what a component is
 * always asking to be, and this one computes the combined-duty question — so it is `CloseAct`
 * below, named, with the computation at the top of a function body where it can be read.
 *
 * ⛔ EVERY CONDITION IS CARRIED OVER UNCHANGED, with its reason. The statuses that allow each act
 * were argued once against the api's own transitions, and re-deriving them here would be a second
 * set of rules free to disagree with it.
 */

import { ApprovalStages } from '../approvals/ApprovalStages';
import { useState } from 'react';
import Link from 'next/link';
import { Button } from '../ui/Button';
import { EntitySearch } from '../ui/EntitySearch';
import { TextInput } from '../ui/Field';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';
import { WorkflowHistoryLink } from '../ui/WorkflowHistoryLink';
import { DsrClockControl } from './DsrClockControl';
import { useLanguage } from '../../lib/i18n/language-context';
import type { DataSubjectRequest } from '../../lib/pdpl/dsr-api';
import {
  dsrActionStackStyle,
  dsrButtonRowStyle,
  dsrCheckboxRowStyle,
  dsrHistoryLineStyle,
} from './dsr.styles';

/** The three statuses at which a request can still be assigned, extended or refused. */
const OPEN_STATUSES = ['RECEIVED', 'IDENTITY_VERIFIED', 'IN_PROGRESS'];
/** The three at which it is finished enough to close. */
const CLOSEABLE_STATUSES = ['FULFILLED', 'PARTIALLY_FULFILLED', 'REJECTED'];

export interface DsrRowActionsProps {
  request: DataSubjectRequest;
  canHandle: boolean;
  canClose: boolean;
  busy: boolean;
  /** The signed-in reader, for the combined-duty question only. ⚠️ `dutySegregationMode`
   *  is OPTIONAL on the auth user, measured — see `auth-api.ts`. */
  viewer: { id: string; dutySegregationMode?: 'SEGREGATED' | 'COMBINED' };
  /** The reason or the justification an act carries. Whoever takes the request on is CHOSEN. */
  text: string;
  onText: (value: string) => void;
  /** The retention-schedule reference a partial fulfilment needs. */
  reference: string;
  onReference: (value: string) => void;
  confirmNoHold: boolean;
  onConfirmNoHold: (value: boolean) => void;
  declaration: string;
  onDeclaration: (value: string) => void;
  run: (fn: () => Promise<unknown>) => void;
  act: {
    verifyIdentity: (id: string) => Promise<unknown>;
    start: (id: string) => Promise<unknown>;
    assign: (id: string, assignee: string) => Promise<unknown>;
    extend: (id: string, reason: string) => Promise<unknown>;
    fulfil: (
      id: string,
      confirmNoHold: boolean,
      reason: string,
    ) => Promise<unknown>;
    partiallyFulfil: (
      id: string,
      body: {
        retentionScheduleReference: string;
        partialFulfilmentJustification: string;
      },
    ) => Promise<unknown>;
    reject: (id: string, reason: string) => Promise<unknown>;
    close: (id: string, declaration?: string) => Promise<unknown>;
  };
}

export function DsrRowActions(props: DsrRowActionsProps) {
  const { request: d, canHandle, busy } = props;
  const { t } = useLanguage();

  /*
   * 🔴 TRIMMED, AT THE GUARD AND AT THE SEND BOTH — which is what the page did through its
   * own `val`/`ref` accessors (`(text[id] ?? '').trim()`). Reading the raw prop instead would
   * ENABLE every one of these buttons on a whitespace-only entry and then send the spaces:
   * a behaviour change nobody asked for, hidden inside a layout conversion.
   */
  const reason = props.text.trim();
  const open = OPEN_STATUSES.includes(d.status);
  const [handler, setHandler] = useState('');
  const retentionRef = props.reference.trim();

  return (
    <div style={dsrActionStackStyle}>
      {/* Owner decision 41 — carries this request's id into `/audit-trail`'s workflow-history
          fields. Renders nothing without `workflow-history.read`, which the DPO does not hold, so
          on this screen it is for the compliance officer and the external auditor. */}
      <div style={dsrHistoryLineStyle}>
        <WorkflowHistoryLink entityType="DataSubjectRequest" entityId={d.id} />
      </div>
      {/* Module 11 — his own copy, his consents and the legal answer are on the request's own page. */}
      {canHandle ? (
        <Link href={`/dsr/${d.id}`} data-testid={`dsr-open-${d.id}`}>
          {t('drDsrOpen')}
        </Link>
      ) : null}
      {/* DOOR FOUR'S WAY IN: an open request he handles opens that customer's quote requests. ⛔ The
          filtered list, never `/customers/[id]`, which is not what the anchor opens. */}
      {d.customerId ? (
        <Link
          href={`/rfqs?customerId=${encodeURIComponent(d.customerId)}`}
          data-testid={`dsr-rfqs-${d.id}`}
        >
          {t('dsrViewCustomerRfqs')}
        </Link>
      ) : null}
      {d.status === 'CLOSED' ? (
        /* A closed request has no actions left, so this cell held a bare em-dash. Part 4 step 5 —
           if ONE person both logged and closed it, that is the one thing still worth saying here,
           and `closedByUserId` alone cannot say it. Renders the em-dash when there is no act,
           which is every ordinary closure. */
        d.combinedDutyAct ? (
          <CombinedDutyOnRecord
            act={d.combinedDutyAct}
            testId={`combined-duty-dsr-${d.id}`}
          />
        ) : (
          t('commonEmptyField')
        )
      ) : (
        <>
          <ApprovalStages entityId={d.id} compact />
          {canHandle && open ? (
            <EntitySearch kind="user" value={handler} onChange={setHandler} label={t('dsrHandlerLabel')} />
          ) : null}
          {canHandle && open ? (
            <TextInput
              aria-label={t('dsrTextAria')}
              placeholder={t('dsrTextPlaceholder')}
              value={props.text}
              onChange={(e) => props.onText(e.target.value)}
            />
          ) : null}
          {canHandle && d.status === 'IN_PROGRESS' ? (
            <TextInput
              aria-label={t('dsrRetentionRefAria')}
              placeholder={t('dsrRetentionRefPlaceholder')}
              value={props.reference}
              onChange={(e) => props.onReference(e.target.value)}
            />
          ) : null}
          {canHandle && d.type === 'DELETION' && d.status === 'IN_PROGRESS' ? (
            /* ⛔ NOT a `Field`: `Field` draws its label ABOVE the control, and a tick box reads as
               its label's subject only when the words sit beside it. */
            <label style={dsrCheckboxRowStyle}>
              <input
                type="checkbox"
                aria-label={t('dsrNoRetentionHoldAria')}
                checked={props.confirmNoHold}
                onChange={(e) => props.onConfirmNoHold(e.target.checked)}
              />
              {t('dsrNoRetentionHold')}
            </label>
          ) : null}
          {/* The statutory clock, controlled from the request itself — the DPO holds
            * `sla.timer.pause` and cannot open the deadlines dashboard (IMPROVEMENTS § 1.61).
            * Gated on that permission inside the component, not on `dsr.handle`: stopping a
            * compliance clock is the same act here as anywhere else. */}
          <DsrClockControl requestId={d.id} closed={d.closedAt !== null} />
          <div style={dsrButtonRowStyle}>
            {canHandle && d.status === 'RECEIVED' ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => props.run(() => props.act.verifyIdentity(d.id))}
              >
                {t('dsrVerifyIdentity')}
              </Button>
            ) : null}
            {canHandle && d.status === 'IDENTITY_VERIFIED' ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => props.run(() => props.act.start(d.id))}
              >
                {t('dsrStartButton')}
              </Button>
            ) : null}
            {canHandle && OPEN_STATUSES.includes(d.status) ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy || handler === ''}
                disabledReason={handler === '' ? t('dsrChooseHandler') : undefined}
                onClick={() => props.run(() => props.act.assign(d.id, handler))}
              >
                {t('dsrAssignButton')}
              </Button>
            ) : null}
            {canHandle &&
            d.type === 'ACCESS' &&
            d.status === 'IN_PROGRESS' &&
            !d.accessExtensionAppliedAt ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy || !reason}
                disabledReason={reason ? undefined : t('dsrWriteReason')}
                onClick={() => props.run(() => props.act.extend(d.id, reason))}
              >
                {t('dsrExtendButton')}
              </Button>
            ) : null}
            {canHandle && d.status === 'IN_PROGRESS' ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={
                  busy ||
                  !reason ||
                  (d.type === 'DELETION' && !props.confirmNoHold)
                }
                disabledReason={reason ? undefined : t('dsrWriteReason')}
                onClick={() =>
                  props.run(() => props.act.fulfil(d.id, props.confirmNoHold, reason))
                }
              >
                {t('dsrFulfilButton')}
              </Button>
            ) : null}
            {canHandle && d.status === 'IN_PROGRESS' ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy || !retentionRef || !reason}
                disabledReason={
                  !reason
                    ? t('dsrWriteReason')
                    : retentionRef
                      ? undefined
                      : t('dsrWriteReference')
                }
                onClick={() =>
                  props.run(() =>
                    props.act.partiallyFulfil(d.id, {
                      retentionScheduleReference: retentionRef,
                      partialFulfilmentJustification: reason,
                    }),
                  )
                }
              >
                {t('dsrPartiallyFulfilButton')}
              </Button>
            ) : null}
            {canHandle && OPEN_STATUSES.includes(d.status) ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy || !reason}
                disabledReason={reason ? undefined : t('dsrWriteReason')}
                onClick={() => props.run(() => props.act.reject(d.id, reason))}
              >
                {t('dsrRejectButton')}
              </Button>
            ) : null}
            {props.canClose && CLOSEABLE_STATUSES.includes(d.status) ? (
              <CloseAct {...props} />
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Part 4 — the person who performed the first half may complete it themselves in an office that
 * has declared COMBINED, only by saying why. Every other case is unchanged.
 *
 * ⚠️ A NAMED COMPONENT RATHER THAN THE IIFE THIS SHIPPED AS. The question it answers is a
 * computation over four facts, and in an IIFE inside a table cell it was unreadable.
 */
function CloseAct({
  request: d,
  viewer,
  busy,
  declaration,
  onDeclaration,
  run,
  act,
}: DsrRowActionsProps) {
  const { t } = useLanguage();
  const needs = needsCombinedDutyDeclaration({
    mode: viewer.dutySegregationMode,
    makerUserId: d.processedByUserId,
    currentUserId: viewer.id,
    alreadyDecided: d.closedByUserId != null,
  });

  return (
    <>
      {needs ? (
        <CombinedDutyReasonField
          id={d.id}
          value={declaration}
          onChange={onDeclaration}
        />
      ) : null}
      <Button
        variant="secondary"
        size="sm"
        disabled={busy || (needs && combinedDutyTooShort(declaration))}
        onClick={() =>
          run(() => act.close(d.id, needs ? declaration.trim() : undefined))
        }
      >
        {t('dsrCloseButton')}
      </Button>
    </>
  );
}
