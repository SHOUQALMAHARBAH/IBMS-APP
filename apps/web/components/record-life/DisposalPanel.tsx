'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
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
  signCertificateOfDestruction,
  listDisposalBatches,
  listDueForErasure,
  listLeadsDueForErasure,
  managerApproveDisposalBatch,
  nominateForErasure,
  nominateLeadsForErasure,
  type DisposalBatch,
  type DisposalItem,
  type DueCustomer,
  type DueLead,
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
import { CertificateForm, CertificateOnBatch } from './DestructionCertificate';
import { CustomerLine } from './customer-line';

/*
 * MODULE 11 item 5 — who may be erased today, and what became of whoever was named. Nothing here runs
 * by itself before two people approved it and the days of changing one's mind passed.
 *
 * The first list answers one question, «who is due», and says nothing about anybody else: a customer
 * who is not on it is not due today, and the screen offers no reason (owner decision 240/6).
 *
 * OWNER DECISION 242/1 — the leads who never became customers stand in a list of their own under it,
 * with the day of the last contact, and are named by the same act; a line of a request says whether
 * it names a customer or a lead.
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
  const [dueLeads, setDueLeads] = useState<DueLead[] | null>(null);
  const [list, setList] = useState<ErasedListStanding | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [batchPage, setBatchPage] = useState(0);

  const load = useCallback(async () => {
    const { values, failures } = await loadIndependently([
      { key: 'batches', label: t('rdListBatches'), load: listDisposalBatches },
      { key: 'list', label: t('m11ErasedList'), load: getErasedListStanding },
      ...(mayNominate
        ? [
            { key: 'due', label: t('m11DueHeading'), load: listDueForErasure },
            {
              key: 'dueLeads',
              label: t('m18aDueLeadsHeading'),
              load: listLeadsDueForErasure,
            },
          ]
        : []),
    ]);
    setBatches((values.batches as DisposalBatch[] | undefined) ?? null);
    setList((values.list as ErasedListStanding | undefined) ?? null);
    setDue((values.due as DueCustomer[] | undefined) ?? null);
    setDueLeads((values.dueLeads as DueLead[] | undefined) ?? null);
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
      {mayNominate ? (
        dueLeads !== null ? (
          <DueLeadList due={dueLeads} onDone={load} />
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

/** One row of a list of whoever may be named today: a customer, or a lead (owner decision 242/1). */
interface DueRow {
  id: string;
  /** What the row is found by: a customer's number, a lead's id. */
  mark: Record<string, string | number>;
  chooseLabel: string;
  subject: ReactNode;
  day: string;
}

function DueList({
  due,
  onDone,
}: {
  due: DueCustomer[];
  onDone: () => Promise<void>;
}) {
  const { t } = useLanguage();
  return (
    <DueSection
      rows={due.map((c) => ({
        id: c.customerId,
        mark: { 'data-due-customer': c.customerNumber },
        chooseLabel: t('m11ChooseCustomer', {
          الرقم: ltrIsolate(String(c.customerNumber)),
        }),
        subject: <CustomerLine number={c.customerNumber} name={c.legalName} />,
        day: c.endedOn,
      }))}
      words={{
        heading: 'm11DueHeading',
        intro: 'm11DueIntro',
        none: 'm11DueNone',
        noneNext: 'm11DueNoneNext',
        subject: 'm11ColCustomer',
        day: 'm11ColEnded',
        chooseFirst: 'm11NominateChooseFirst',
      }}
      testIds={{
        section: 'due-customers-section',
        table: 'due-for-erasure',
        none: 'due-none',
        nominate: 'nominate-for-erasure',
      }}
      nominate={nominateForErasure}
      onDone={onDone}
    />
  );
}

/**
 * OWNER DECISION 242/1 — leads who never became customers, apart from the customers: the name and the
 * day of the last contact. A lead who is not here is not offered today, and no reason is said of him.
 */
function DueLeadList({
  due,
  onDone,
}: {
  due: DueLead[];
  onDone: () => Promise<void>;
}) {
  const { t } = useLanguage();
  return (
    <DueSection
      rows={due.map((l) => ({
        id: l.leadId,
        mark: { 'data-due-lead': l.leadId },
        chooseLabel: t('m18aChooseLead', { الاسم: l.fullName }),
        subject: <bdi>{l.fullName}</bdi>,
        day: l.lastContactOn,
      }))}
      words={{
        heading: 'm18aDueLeadsHeading',
        intro: 'm18aDueLeadsIntro',
        none: 'm18aDueLeadsNone',
        noneNext: 'm18aDueLeadsNoneNext',
        subject: 'm18aColLead',
        day: 'm18aColLastContact',
        chooseFirst: 'm18aNominateLeadsChooseFirst',
      }}
      testIds={{
        section: 'due-leads-section',
        table: 'leads-due-for-erasure',
        none: 'due-leads-none',
        nominate: 'nominate-leads-for-erasure',
      }}
      nominate={nominateLeadsForErasure}
      onDone={onDone}
    />
  );
}

/** The list and its one act, the same for a customer and for a lead: choose, then name for erasure. */
function DueSection({
  rows,
  words,
  testIds,
  nominate,
  onDone,
}: {
  rows: DueRow[];
  words: Record<
    | 'heading'
    | 'intro'
    | 'none'
    | 'noneNext'
    | 'subject'
    | 'day'
    | 'chooseFirst',
    TranslationKey
  >;
  /** `section` holds the pager, the table and a refusal together: a list of many pages is turned inside it. */
  testIds: { section: string; table: string; none: string; nominate: string };
  nominate: (ids: readonly string[]) => Promise<unknown>;
  onDone: () => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [page, setPage] = useState(0);
  const { busy, error, run } = useAct('rdActionError');
  const shown = rows.slice(page * DUE_PAGE, (page + 1) * DUE_PAGE);
  const picked = rows.filter((r) => chosen.has(r.id));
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
    <Card title={t(words.heading)} description={t(words.intro)}>
      {rows.length === 0 ? (
        <EmptyState
          title={t(words.none)}
          description={t(words.noneNext)}
          data-testid={testIds.none}
        />
      ) : (
        <div style={cfStackStyle} data-testid={testIds.section}>
          <Pagination
            page={page}
            pageSize={DUE_PAGE}
            total={rows.length}
            onPageChange={setPage}
            placement="above"
          />
          <Table data-testid={testIds.table} data-pipeline-table="">
            <thead>
              <tr>
                <Th>{t('m11ColChoose')}</Th>
                <Th>{t(words.subject)}</Th>
                <Th>{t(words.day)}</Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <Tr key={r.id} {...r.mark}>
                  <Td data-cell-label={t('m11ColChoose')}>
                    <input
                      type="checkbox"
                      style={sfCheckBoxStyle}
                      checked={chosen.has(r.id)}
                      onChange={(e) => toggle(r.id, e.target.checked)}
                      aria-label={r.chooseLabel}
                    />
                  </Td>
                  <Td data-cell-label={t(words.subject)}>{r.subject}</Td>
                  <Td data-cell-label={t(words.day)}>
                    {formatDate(r.day, language)}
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
              disabledReason={nothingChosen ? t(words.chooseFirst) : undefined}
              heading={t('m11NominateConfirm')}
              body={t('m11NominateBody')}
              confirmLabel={t('m11NominateYes')}
              cancelLabel={t('commonCancel')}
              testId={testIds.nominate}
              onConfirm={() =>
                run(async () => {
                  await nominate(picked.map((r) => r.id));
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

/** Whom a line names, in words: «العميل رقم 50 · …» or «عميل محتمل · …» (owner decision 242/1). */
function SubjectLine({ item }: { item: DisposalItem }) {
  const { t } = useLanguage();
  // A line is a lead's only when it says so: every other line is a customer's, as every line was.
  if (item.kind !== 'LEAD' && item.customerNumber !== null) {
    return (
      <CustomerLine number={item.customerNumber} name={item.customerName} />
    );
  }
  return (
    <bdi data-lead-line={item.leadId ?? ''}>
      {t('m18aLeadLine', {
        الاسم: item.leadName ?? t('m18aLeadErasedName'),
      })}
    </bdi>
  );
}

/** What a line's own controls are named by: a customer's number, as before, or a lead's id. */
const lineKey = (item: DisposalItem): string =>
  item.kind === 'LEAD' ? `lead-${item.id}` : String(item.customerNumber);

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
  const [issuing, setIssuing] = useState(false);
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
  const leads = batch.items.filter((i) => i.kind === 'LEAD').length;
  const mayStillStop =
    (mayNominate || mayApprove) &&
    batch.status !== 'EXECUTED' &&
    batch.status !== 'CLOSED';
  const { certificate } = batch;
  // An outside party's own certificate stands for the second signature.
  const lacksSecond =
    certificate !== null &&
    certificate.secondSignedAt === null &&
    certificate.vendorPaperName === null;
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
          {leads === 0
            ? t('m11BatchTitle', {
                العدد: formatNumber(batch.items.length, language),
                التاريخ: formatDate(batch.createdAt, language),
              })
            : t('m18aBatchTitleWithLeads', {
                التاريخ: formatDate(batch.createdAt, language),
                العملاء: formatNumber(batch.items.length - leads, language),
                المحتملون: formatNumber(leads, language),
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
            data-disposal-item={item.customerNumber ?? undefined}
            data-disposal-lead={item.leadId ?? undefined}
            data-kind={item.kind}
            data-state={item.state}
          >
            <div>
              <p style={cfLineStyle}>
                <SubjectLine item={item} />{' '}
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
                  {t(
                    item.kind === 'LEAD'
                      ? 'm18aLeadErasedOn'
                      : 'm11ItemErasedOn',
                    { التاريخ: formatDate(item.executedAt ?? '', language) },
                  )}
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
                data-testid={`cancel-erasure-${lineKey(item)}`}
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

      <CertificateOnBatch batch={batch} />
      {lacksSecond &&
      batch.status === 'EXECUTED' &&
      user?.dutySegregationMode !== 'COMBINED' ? (
        <Note tone="info">{t('c1vCertWaitsSecond')}</Note>
      ) : null}
      {error && cancelling === null && !issuing ? (
        <ErrorState title={error} />
      ) : null}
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
          <Button variant="primary" onClick={() => setIssuing(true)}>
            {t('rdIssueCertificateButton')}
          </Button>
        ) : null}
        {certificate &&
        lacksSecond &&
        certificate.issuedByUserId !== user?.id ? (
          <ConfirmButton
            triggerLabel={t('c1vCertSign')}
            variant="primary"
            disabled={busy}
            heading={t('c1vCertSignConfirm')}
            body={t('c1vCertSignBody')}
            irreversibleNote={t('commonIrreversible')}
            confirmLabel={t('c1vCertSignYes')}
            cancelLabel={t('commonCancel')}
            testId={`sign-certificate-${batch.id}`}
            onConfirm={() => act(() => signCertificateOfDestruction(batch.id))}
          />
        ) : null}
        {mayApprove &&
        batch.status === 'EXECUTED' &&
        certificate &&
        (!lacksSecond || user?.dutySegregationMode === 'COMBINED') ? (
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
        heading={t(
          cancelling?.kind === 'LEAD'
            ? 'm18aCancelLeadHeading'
            : 'm11CancelHeading',
        )}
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
      <SidePanel
        open={issuing}
        heading={t('c1vCertHeading')}
        closeLabel={t('commonClose')}
        onClose={() => setIssuing(false)}
        error={error}
        testId="certificate-panel"
      >
        {issuing ? (
          <CertificateForm
            busy={busy}
            onIssue={(body) =>
              void act(async () => {
                await issueCertificateOfDestruction(batch.id, body);
                setIssuing(false);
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
        <SubjectLine item={item} />
      </p>
      <p style={cfQuietStyle}>
        {t(item.kind === 'LEAD' ? 'm18aCancelLeadIntro' : 'm11CancelIntro')}
      </p>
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
