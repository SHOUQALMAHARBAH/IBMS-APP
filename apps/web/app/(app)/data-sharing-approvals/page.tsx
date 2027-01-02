'use client';

import { ApprovalStages } from '../../../components/approvals/ApprovalStages';
import { ExtendedByOfficeHoliday } from '../../../components/sla/ExtendedByOfficeHoliday';
import { useCallback, useEffect, useState } from 'react';
import { CombinedDutyOnRecord } from '../../../components/ui/CombinedDutyOnRecord';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
/*
 * ⚠️ THE THREE COMBINED-DUTY PIECES MOVED WITH THE DECISION CONTROL — they are
 * `DataSharingControls`' imports now. The row's action was an IIFE inside a table cell, because
 * the branch needs a computed value and a JSX child cannot declare one; a component is what an
 * IIFE in markup is always asking to be.
 */
import {
  DATA_CLASSIFICATIONS,
  DATA_SHARING_CHANNELS,
  createDataSharingApproval,
  listDataSharingApprovals,
  type DataSharingApproval,
  type DataSharingChannel,
} from '../../../lib/pdpl/data-sharing-approval-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { Button, ErrorState } from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import {
  DataSharingDecision,
  NewDataSharingForm,
} from '../../../components/pdpl/DataSharingControls';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasAnyPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate } from '../../../lib/i18n/format';

const REQUEST_ROLES = [
  'data-sharing.request',
];
const APPROVE_ROLES = [
  'data-sharing.approve',
];


export default function DataSharingApprovalsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canRequest = hasAnyPermission(user, REQUEST_ROLES);
  const canApprove = hasAnyPermission(user, APPROVE_ROLES);

  const [rows, setRows] = useState<DataSharingApproval[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Part 4 — the combined-duty reason, keyed by record so two rows cannot share one box.
  const [declarations, setDeclarations] = useState<Record<string, string>>({});

  const [description, setDescription] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [classification, setClassification] = useState<string>(DATA_CLASSIFICATIONS[0]);
  const [channel, setChannel] = useState<DataSharingChannel>(
    DATA_SHARING_CHANNELS[0],
  );
  const [isRegulatoryChannel, setIsRegulatoryChannel] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await listDataSharingApprovals());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusalAnyOf(t, 'dsaRefusalAct', ['data-sharing.request', 'data-sharing.approve'])
          : actionErrorText(err, t, 'dsaLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'dsaActionError'),
      );
    } finally {
      setBusy(false);
    }
  }

  /*
   * ⚠️ NO `FormEvent`: `components/ui/Form.tsx` prevents the browser's submit for every submit
   * now, so a handler taking an event only to prevent it is a handler the next caller writes
   * without one — which three shipped screens already had.
   */
  async function submit() {
    await run(async () => {
      await createDataSharingApproval({
        description: description.trim(),
        vendorId: vendorId.trim() || undefined,
        classification,
        channel,
        isRegulatoryChannel,
      });
      setDescription('');
      setVendorId('');
      setIsRegulatoryChannel(false);
      setPanelOpen(false);
    });
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1, on a STAGE-LESS approval queue.
        *
        * ## 🔴 THE REQUEST FORM WAS FIVE CONTROLS ABOVE THE QUEUE
        *
        * A wrapping flex row with four `flexDirection: 'column'` label stacks and a tick box — so
        * a DPO opening the screen to DECIDE on pending requests met the form for raising one, and
        * the wrapping row is exactly the «في حقول طالعة و حقول نازلة» shape `FilterBar`'s own
        * header says a flex row cannot fix. ⟶ The queue comes first and «طلب مشاركة بيانات» opens
        * the form in the row panel.
        *
        * ⚠️ AND IT WAS A BARE `<form>` WITH `required minLength={20}`, so an empty submit handed
        * the reader «Please fill out this field» and a short one «Please lengthen this text to 20
        * characters or more» — the same defect with a number in it.
        */}
      <ListPage
        title={t('dsaHeading')}
        description={t('dsaIntro')}
        createAction={
          canRequest ? (
            <Button onClick={() => setPanelOpen(true)} data-testid="dsa-new">
              {t('dsaRequestButton')}
            </Button>
          ) : null
        }
        above={actionError ? <ErrorState title={actionError} /> : null}
        list={{
          testId: 'data-sharing-approvals',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('dsaClassificationLabel'),
            t('dsaChannelLabel'),
            t('dsaColSlaDue'),
            t('dsaColStatus'),
          ],
          rows:
            rows === null
              ? null
              : rows.map((r) => ({
                  id: r.id,
                  name: r.description,
                  cells: [
                    t(ENUM_LABEL.DataClassification[r.classification]),
                    t(ENUM_LABEL.DataSharingChannel[r.channel]),
                    /* CLOSURE B ITEM 14 — decision 156's one date shape; the slice was both a
                       second shape and the UTC day. */
                    <span key="due">
                      {formatDate(r.slaDueAt, language)}
                      <ExtendedByOfficeHoliday extended={r.extendedByOfficeHoliday} />
                    </span>,
                    <span key="status">
                      {/* 🔴 CLOSURE B ITEM 31, AND IT IS ITEM 5's CLASS RATHER THAN A MISSING
                          WORD. `dsaStatusApproved` / `dsaStatusDeclined` / `dsaStatusPending`
                          have been in `translations/pdpl.ts` all along and were rendered
                          NOWHERE — measured: zero references in `app/` or `components/`. So the
                          ratified Arabic sat in the dictionary while this screen printed its own
                          English beside it. ⛔ No new word was written here. */}
                      {t(
                        r.isApproved
                          ? 'dsaStatusApproved'
                          : r.isDeclined
                            ? 'dsaStatusDeclined'
                            : 'dsaStatusPending',
                      )}
                      {/* Part 4 step 5 — in the STATUS cell, because "Approved" is the claim being
                          made and it is only true of a TWO-person decision. Shared renderer. */}
                      <CombinedDutyOnRecord
                        act={r.combinedDutyAct}
                        testId={`combined-duty-sharing-${r.id}`}
                      />
                      <ApprovalStages entityId={r.id} compact />
                    </span>,
                  ],
                  action:
                    canApprove && r.isPending ? (
                      <DataSharingDecision
                        row={r}
                        declaration={declarations[r.id] ?? ''}
                        onDeclaration={(next) =>
                          setDeclarations((prev) => ({ ...prev, [r.id]: next }))
                        }
                        mode={user.dutySegregationMode}
                        currentUserId={user.id}
                        busy={busy}
                        run={run}
                      />
                    ) : undefined,
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /data-sharing-approvals` returns the array. */
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          panel: {
            open: panelOpen,
            heading: t('dsaRequestButton'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <NewDataSharingForm
                description={description}
                onDescription={setDescription}
                vendorId={vendorId}
                onVendorId={setVendorId}
                classification={classification}
                onClassification={setClassification}
                channel={channel}
                onChannel={setChannel}
                isRegulatoryChannel={isRegulatoryChannel}
                onRegulatoryChannel={setIsRegulatoryChannel}
                busy={busy}
                onSubmit={() => void submit()}
              />
            ),
          },
          labels: {
            name: t('dsaDescriptionLabel'),
            /* ⛔ NO `stage` AND NO `daysInStage`: a request is pending, approved or declined —
               which the status column carries — and the SLA due date is the time fact that
               matters here, not a days-in-stage figure the api does not send. */
            action: canApprove ? t('dsaColAction') : undefined,
            empty: t('dsaNone'),
            stripLabel: t('dsaHeading'),
            terminalStripLabel: t('dsaHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('dsaLoading'),
          },
        }}
      />
    </main>
  );
}
