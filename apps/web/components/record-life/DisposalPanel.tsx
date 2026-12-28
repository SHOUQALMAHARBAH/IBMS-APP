'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  formatDate,
  formatDateTimeToMinute,
  formatNumber,
} from '../../lib/i18n/format';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import type { TranslationKey } from '../../lib/i18n/translations';
import { loadIndependently, namedFailures } from '../../lib/load-independently';
import {
  cancelDisposalItem,
  closeDisposalBatch,
  dpoApproveDisposalBatch,
  executeDisposalBatch,
  getErasedListStanding,
  issueCertificateOfDestruction,
  listDisposalBatches,
  listDueForErasure,
  managerApproveDisposalBatch,
  nominateForErasure,
  type DisposalBatch,
  type DisposalItem,
  type DueCustomer,
  type ErasedListStanding,
} from '../../lib/record-life/disposal-api';
import {
  Badge,
  Button,
  Card,
  ConfirmButton,
  EmptyState,
  ErrorState,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
  type BadgeTone,
} from '../ui';
import { Pagination } from '../ui/Pagination';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';
import { WorkflowHistoryLink } from '../ui/WorkflowHistoryLink';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { NoteField, PanelSubmit, useAct } from '../employee/staff-form';
import {
  sfCheckBoxStyle,
  sfSectionHeadStyle,
} from '../employee/staff-file.styles';
import { CustomerLine } from './customer-line';

/*
 * MODULE 11 item 5 — who may be erased today, and what became of whoever was named. Nothing here runs
 * by itself before two people approved it and the days of changing one's mind passed.
 *
 * The first list answers one question, «who is due», and says nothing about anybody else: a customer
 * who is not on it is not due today, and the screen offers no reason (owner decision 240/6).
 */

const DUE_PAGE = 25;
const ITEMS_AT_FIRST = 3;
const BATCH_PAGE = 3;

const STATE_TONE: Record<DisposalItem['state'], BadgeTone> = {
  OPEN: 'warning',
  CANCELLED: 'neutral',
  ERASED: 'success',
};
const STATE_WORD: Record<DisposalItem['state'], TranslationKey> = {
  OPEN: 'm11DisposalItemOpen',
  CANCELLED: 'm11DisposalItemCancelled',
  ERASED: 'm11DisposalItemErased',
};

export function DisposalPanel() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const mayNominate = hasPermission(user, 'retention.dispose.nominate');
  const [batches, setBatches] = useState<DisposalBatch[] | null>(null);
  const [due, setDue] = useState<DueCustomer[] | null>(null);
  const [list, setList] = useState<ErasedListStanding | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [batchPage, setBatchPage] = useState(0);

  const load = useCallback(async () => {
    const { values, failures } = await loadIndependently([
      { key: 'batches', label: t('rdListBatches'), load: listDisposalBatches },
      { key: 'list', label: t('m11ErasedList'), load: getErasedListStanding },
      ...(mayNominate
        ? [{ key: 'due', label: t('m11DueHeading'), load: listDueForErasure }]
        : []),
    ]);
    setBatches((values.batches as DisposalBatch[] | undefined) ?? null);
    setList((values.list as ErasedListStanding | undefined) ?? null);
    setDue((values.due as DueCustomer[] | undefined) ?? null);
    setFailed(
      failures.length === 0
        ? null
        : `${t('commonListsMissing')} ${namedFailures(failures)}`,
    );
  }, [mayNominate, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  return (
    <div style={cfStackStyle} data-testid="disposal-panel">
      {failed ? <ErrorState title={failed} /> : null}
      {list !== null && !list.kept ? (
        <Note tone="warning" data-testid="erased-list-not-kept">
          {t('m11ErasedListNotKept')}
        </Note>
      ) : null}
      {list !== null && list.holdsOnEveryone > 0 ? (
        <Note tone="warning" data-testid="holds-on-everyone">
          {t('m11HoldsOnEveryone')}
        </Note>
      ) : null}
      {mayNominate ? (
        due !== null ? (
          <DueList due={due} onDone={load} />
        ) : failed ? null : (
          <SkeletonList rows={3} label={t('rdLoading')} />
        )
      ) : null}
      {batches !== null ? (
        <section style={cfStackStyle} aria-label={t('m11BatchesHeading')}>
          <h3 style={cfHeadingStyle}>{t('m11BatchesHeading')}</h3>
          {batches.length === 0 ? (
            <EmptyState
              title={t('rdNoBatches')}
              description={
                mayNominate ? t('m11NoBatchesNext') : t('m11NoBatchesWait')
              }
            />
          ) : (
            <>
              <ul style={cfListStyle} data-testid="disposal-batches">
                {batches
                  .slice(batchPage * BATCH_PAGE, (batchPage + 1) * BATCH_PAGE)
                  .map((batch) => (
                    <BatchCard key={batch.id} batch={batch} onChanged={load} />
                  ))}
              </ul>
              {batches.length > BATCH_PAGE ? (
                <Pagination
                  page={batchPage}
                  pageSize={BATCH_PAGE}
                  total={batches.length}
                  onPageChange={setBatchPage}
                />
              ) : null}
            </>
          )}
        </section>
      ) : failed ? null : (
        <SkeletonList rows={3} label={t('rdLoading')} />
      )}
    </div>
  );
}

function DueList({
  due,
  onDone,
}: {
  due: DueCustomer[];
  onDone: () => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [page, setPage] = useState(0);
  const { busy, error, run } = useAct('rdActionError');
  const shown = due.slice(page * DUE_PAGE, (page + 1) * DUE_PAGE);
  const picked = due.filter((c) => chosen.has(c.customerId));
  const nothingChosen = picked.length === 0;

  function toggle(id: string, on: boolean) {
    setChosen((now) => {
      const next = new Set(now);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return (
    <Card title={t('m11DueHeading')} description={t('m11DueIntro')}>
      {due.length === 0 ? (
        <EmptyState
          title={t('m11DueNone')}
          description={t('m11DueNoneNext')}
          data-testid="due-none"
        />
      ) : (
        <div style={cfStackStyle}>
          <Pagination
            page={page}
            pageSize={DUE_PAGE}
            total={due.length}
            onPageChange={setPage}
            placement="above"
          />
          <Table data-testid="due-for-erasure" data-pipeline-table="">
            <thead>
              <tr>
                <Th>{t('m11ColChoose')}</Th>
                <Th>{t('m11ColCustomer')}</Th>
                <Th>{t('m11ColEnded')}</Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <Tr key={c.customerId} data-due-customer={c.customerNumber}>
                  <Td data-cell-label={t('m11ColChoose')}>
                    <input
                      type="checkbox"
                      style={sfCheckBoxStyle}
                      checked={chosen.has(c.customerId)}
                      onChange={(e) => toggle(c.customerId, e.target.checked)}
                      aria-label={t('m11ChooseCustomer', {
                        الرقم: ltrIsolate(String(c.customerNumber)),
                      })}
                    />
                  </Td>
                  <Td data-cell-label={t('m11ColCustomer')}>
                    <CustomerLine
                      number={c.customerNumber}
                      name={c.legalName}
                    />
                  </Td>
                  <Td data-cell-label={t('m11ColEnded')}>
                    {formatDate(c.endedOn, language)}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          {error ? <ErrorState title={error} /> : null}
          <div style={cfRowStyle}>
            <ConfirmButton
              triggerLabel={
                nothingChosen
                  ? t('m11NominateNone')
                  : t('m11Nominate', {
                      العدد: formatNumber(picked.length, language),
                    })
              }
              variant="primary"
              tone="primary"
              disabled={nothingChosen || busy}
              disabledReason={
                nothingChosen ? t('m11NominateChooseFirst') : undefined
              }
              heading={t('m11NominateConfirm')}
              body={t('m11NominateBody')}
              confirmLabel={t('m11NominateYes')}
              cancelLabel={t('commonCancel')}
              testId="nominate-for-erasure"
              onConfirm={() =>
                run(async () => {
                  await nominateForErasure(picked.map((c) => c.customerId));
                  setChosen(new Set());
                  setPage(0);
                  await onDone();
                })
              }
            />
          </div>
        </div>
      )}
    </Card>
  );
}

function BatchCard({
  batch,
  onChanged,
}: {
  batch: DisposalBatch;
  onChanged: () => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const mayNominate = hasPermission(user, 'retention.dispose.nominate');
  const mayApprove = hasPermission(user, 'retention.dispose.approve');
  const [all, setAll] = useState(false);
  const [cancelling, setCancelling] = useState<DisposalItem | null>(null);
  const [declaration, setDeclaration] = useState('');
  const { busy, error, run } = useAct('rdActionError');
  // Read once a render: whether the days of changing one's mind have passed.
  const [openedAt] = useState(() => Date.now());

  const act = (fn: () => Promise<unknown>) =>
    run(async () => {
      await fn();
      await onChanged();
    });
  const items = all ? batch.items : batch.items.slice(0, ITEMS_AT_FIRST);
  const waiting = batch.items.filter((i) => i.state === 'OPEN').length;
  const erased = batch.items.filter((i) => i.state === 'ERASED').length;
  const mayStillStop =
    (mayNominate || mayApprove) &&
    batch.status !== 'EXECUTED' &&
    batch.status !== 'CLOSED';
  const daysPassed =
    batch.runsAt !== null && new Date(batch.runsAt).getTime() <= openedAt;
  const declares =
    user !== null &&
    batch.status === 'MANAGER_APPROVED' &&
    needsCombinedDutyDeclaration({
      mode: user.dutySegregationMode,
      makerUserId: batch.nominatedByUserId,
      currentUserId: user.id,
      alreadyDecided: false,
    });

  return (
    <li style={cfCardStyle} data-disposal-batch={batch.id}>
      <div style={sfSectionHeadStyle}>
        <h4 style={cfHeadingStyle}>
          {t('m11BatchTitle', {
            العدد: formatNumber(batch.items.length, language),
            التاريخ: formatDate(batch.createdAt, language),
          })}
        </h4>
        <Badge tone={batch.status === 'CLOSED' ? 'success' : 'info'}>
          {t(ENUM_LABEL.DisposalBatchStatus[batch.status])}
        </Badge>
      </div>
      <p style={cfQuietStyle} dir="auto">
        {[
          t('m11BatchNominatedBy', { الاسم: batch.nominatedByName ?? '—' }),
          ...(batch.managerApprovedAt
            ? [
                t('m11BatchManagerBy', {
                  الاسم: batch.managerApprovedByName ?? '—',
                }),
              ]
            : []),
          ...(batch.dpoApprovedAt
            ? [t('m11BatchDpoBy', { الاسم: batch.dpoApprovedByName ?? '—' })]
            : []),
        ].join(' · ')}
      </p>
      <CombinedDutyOnRecord
        act={batch.combinedDutyAct}
        testId={`combined-duty-disposal-${batch.id}`}
      />
      {batch.items.length === 0 ? (
        <Note tone="neutral" data-testid={`batch-names-nobody-${batch.id}`}>
          {t('m11BatchNamesNobody')}
        </Note>
      ) : null}
      {batch.status === 'DPO_APPROVED' && batch.runsAt && waiting > 0 ? (
        <Note tone="warning" data-testid={`batch-waiting-${batch.id}`}>
          {daysPassed
            ? t('m11BatchDaysPassed')
            : t('m11BatchWaiting', {
                الوقت: formatDateTimeToMinute(batch.runsAt, language),
              })}
        </Note>
      ) : null}

      <ul style={cfListStyle}>
        {items.map((item) => (
          <li
            key={item.id}
            style={cfListRowStyle}
            data-disposal-item={item.customerNumber}
            data-state={item.state}
          >
            <div>
              <p style={cfLineStyle}>
                <CustomerLine
                  number={item.customerNumber}
                  name={item.customerName}
                />{' '}
                <Badge tone={STATE_TONE[item.state]}>
                  {t(STATE_WORD[item.state])}
                </Badge>
              </p>
              {item.state === 'CANCELLED' ? (
                <p style={cfQuietStyle} dir="auto">
                  {t('m11ItemCancelledBy', {
                    الاسم: item.cancelledByName ?? '—',
                    التاريخ: formatDate(item.cancelledAt ?? '', language),
                    السبب: item.cancelReason ?? '—',
                  })}
                </p>
              ) : null}
              {item.state === 'ERASED' ? (
                <p style={cfQuietStyle}>
                  {t('m11ItemErasedOn', {
                    التاريخ: formatDate(item.executedAt ?? '', language),
                  })}
                  {item.oldAuditRowsRemaining
                    ? ` ${t('m11ItemOldRows', {
                        العدد: formatNumber(
                          item.oldAuditRowsRemaining,
                          language,
                        ),
                      })}`
                    : ''}
                </p>
              ) : null}
            </div>
            {mayStillStop && item.state === 'OPEN' ? (
              <Button
                size="sm"
                onClick={() => setCancelling(item)}
                data-testid={`cancel-erasure-${item.customerNumber}`}
              >
                {t('m11CancelErasure')}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {batch.items.length > ITEMS_AT_FIRST ? (
        <div>
          <Button size="sm" variant="ghost" onClick={() => setAll((v) => !v)}>
            {all
              ? t('m11ShowFewer')
              : t('m11ShowAll', {
                  العدد: formatNumber(batch.items.length, language),
                })}
          </Button>
        </div>
      ) : null}

      {error && cancelling === null ? <ErrorState title={error} /> : null}
      <div style={cfRowStyle}>
        {mayNominate && batch.status === 'NOMINATED' && waiting > 0 ? (
          <Button
            variant="primary"
            loading={busy}
            onClick={() =>
              void act(() => managerApproveDisposalBatch(batch.id))
            }
          >
            {t('rdManagerApproveButton')}
          </Button>
        ) : null}
        {mayApprove && batch.status === 'MANAGER_APPROVED' && waiting > 0 ? (
          <>
            {declares ? (
              <CombinedDutyReasonField
                id={batch.id}
                value={declaration}
                onChange={setDeclaration}
              />
            ) : null}
            <ConfirmButton
              triggerLabel={t('rdDpoApproveButton')}
              variant="primary"
              tone="danger"
              disabled={busy || (declares && combinedDutyTooShort(declaration))}
              disabledReason={
                declares && combinedDutyTooShort(declaration)
                  ? t('m11WriteReasonFirst')
                  : undefined
              }
              heading={t('m11ApproveConfirm')}
              body={t('m11ApproveBody')}
              confirmLabel={t('m11ApproveYes')}
              cancelLabel={t('commonCancel')}
              testId={`dpo-approve-${batch.id}`}
              onConfirm={() =>
                act(() =>
                  dpoApproveDisposalBatch(
                    batch.id,
                    declares ? declaration.trim() : undefined,
                  ),
                )
              }
            />
          </>
        ) : null}
        {mayApprove &&
        batch.status === 'DPO_APPROVED' &&
        daysPassed &&
        waiting > 0 ? (
          <ConfirmButton
            triggerLabel={t('m11EraseNow')}
            variant="primary"
            tone="danger"
            disabled={busy}
            heading={t('m11EraseConfirm')}
            body={t('m11EraseBody', {
              العدد: formatNumber(waiting, language),
            })}
            irreversibleNote={t('commonIrreversible')}
            confirmLabel={t('m11EraseYes')}
            cancelLabel={t('commonCancel')}
            testId={`erase-now-${batch.id}`}
            onConfirm={() => act(() => executeDisposalBatch(batch.id))}
          />
        ) : null}
        {mayApprove &&
        batch.status === 'EXECUTED' &&
        !batch.hasCertificateOfDestruction ? (
          <Button
            variant="primary"
            loading={busy}
            onClick={() =>
              void act(() => issueCertificateOfDestruction(batch.id))
            }
          >
            {t('rdIssueCertificateButton')}
          </Button>
        ) : null}
        {mayApprove &&
        batch.status === 'EXECUTED' &&
        batch.hasCertificateOfDestruction ? (
          <Button
            variant="primary"
            loading={busy}
            onClick={() => void act(() => closeDisposalBatch(batch.id))}
          >
            {t('m11CloseBatch')}
          </Button>
        ) : null}
        {batch.hasCertificateOfDestruction ? (
          <Badge tone="success">{t('m11CertificateIssued')}</Badge>
        ) : null}
        <WorkflowHistoryLink entityType="DisposalBatch" entityId={batch.id} />
      </div>
      {erased > 0 && waiting > 0 && batch.status === 'DPO_APPROVED' ? (
        <p style={cfQuietStyle}>{t('m11BatchSomeWait')}</p>
      ) : null}

      <SidePanel
        open={cancelling !== null}
        heading={t('m11CancelHeading')}
        closeLabel={t('commonClose')}
        onClose={() => setCancelling(null)}
        error={error}
        testId="cancel-erasure-panel"
      >
        {cancelling ? (
          <CancelForm
            key={cancelling.id}
            item={cancelling}
            busy={busy}
            onSubmit={(reason) =>
              act(async () => {
                await cancelDisposalItem(batch.id, cancelling.id, reason);
                setCancelling(null);
              })
            }
          />
        ) : null}
      </SidePanel>
    </li>
  );
}

function CancelForm({
  item,
  busy,
  onSubmit,
}: {
  item: DisposalItem;
  busy: boolean;
  onSubmit: (reason: string) => Promise<void>;
}) {
  const { t } = useLanguage();
  const [reason, setReason] = useState('');
  return (
    <Form
      labels={{ reason: t('m11ReasonLabel') }}
      onValidSubmit={(e) => {
        e.preventDefault();
        void onSubmit(reason.trim());
      }}
      style={cfStackStyle}
    >
      <p style={cfLineStyle}>
        <CustomerLine number={item.customerNumber} name={item.customerName} />
      </p>
      <p style={cfQuietStyle}>{t('m11CancelIntro')}</p>
      <NoteField
        label={t('m11ReasonLabel')}
        hint={t('m11ReasonHint')}
        name="reason"
        required
        minLength={10}
        value={reason}
        onChange={setReason}
        testId="cancel-erasure-reason"
      />
      <PanelSubmit
        label={t('m11CancelErasure')}
        busy={busy}
        testId="cancel-erasure-submit"
      />
    </Form>
  );
}
