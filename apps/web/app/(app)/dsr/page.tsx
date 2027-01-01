'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter, useSearchParams } from 'next/navigation';
import { usePickedSinceArrival } from '../../../lib/navigation/arrival';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  assignDsr,
  fulfilDsr,
  listDsrs,
  partiallyFulfilDsr,
  referDsr,
  rejectDsr,
  startDsr,
  type DataSubjectRequest,
} from '../../../lib/pdpl/dsr-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { Button, ErrorState, FilterBar, Form } from '../../../components/ui';
import { RegisterFile } from '../../../components/pdpl/RegisterFile';
import { ListPage } from '../../../components/templates';
import { DsrNewRequestForm } from '../../../components/pdpl/DsrNewRequestForm';
import { DsrRowActions } from '../../../components/pdpl/DsrRowActions';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasAnyPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import { ltrIsolate } from '../../../lib/i18n/bidi';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

const LOG_ROLES = ['dsr.log'];
const HANDLE_ROLES = ['dsr.handle'];
const CLOSE_ROLES = ['dsr.close'];

/** «سامر … — عميل رقم 50». Whoever is blocked is his number alone; whoever was erased says so. */
function listedSubject(
  request: DataSubjectRequest,
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
): string {
  const { customer } = request;
  if (request.otherSubjectKind) {
    return t('c1pDsrSubjectKind', {
      الاسم: request.otherSubjectName ?? t('commonNameNotResolved'),
      الصفة: t(ENUM_LABEL.DsrOtherSubjectKind[request.otherSubjectKind]),
    });
  }
  if (request.insuredPersonName) {
    return t('m7DsrForPerson', { الاسم: request.insuredPersonName });
  }
  if (!customer) return t('commonNameNotResolved');
  const number = t('drDsrCustomerNumber', {
    الرقم: ltrIsolate(String(customer.customerNumber)),
  });
  if (customer.erased) return `${number} — ${t('drDsrCustomerErased')}`;
  return customer.name ? `${customer.name} — ${number}` : number;
}

export default function DsrPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canLog = hasAnyPermission(user, LOG_ROLES);
  const canHandle = hasAnyPermission(user, HANDLE_ROLES);
  const canOpen = canHandle || hasAnyPermission(user, CLOSE_ROLES);

  const [rows, setRows] = useState<DataSubjectRequest[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /*
   * ═══════════════════════════════════════════════════════════════════════════════════════════
   * 🔴 MESSAGE 74 ROW 2 — THE QUEUE COULD NOT BE NARROWED TO ONE DATA SUBJECT.
   *
   * `GET /dsr` has taken a `customerId` filter since M04 and this screen never sent one: `load()`
   * listed the whole office, every time. So «what has this customer asked of us» was a question
   * the statutory register could not answer without reading every row — on the one screen where
   * the answer is per-person by definition.
   *
   * ⟶ Read ONCE from `?customerId=` as the initial value — `/customers/[id]`'s `?pane=` precedent
   *   — so the customer file's DSR pane can link here and arrive narrowed.
   * ⛔ NOT a controlled URL: writing it back would put a history entry behind each keystroke.
   */
  const searchParams = useSearchParams();
  const arriving = searchParams.get('customerId') ?? '';
  const arrivingCustomerId = useRef(arriving);
  const [filterCustomerId, setFilterCustomerId] = useState(arriving);
  // The bell opens the form again for a paper left in it.
  const [picked, setPanelOpen] = usePickedSinceArrival<boolean>();
  const panelOpen = picked ?? searchParams.has('log');
  const [text, setText] = useState<Record<string, string>>({});
  const [reference, setReference] = useState<Record<string, string>>({});
  const [confirmNoHold, setConfirmNoHold] = useState<Record<string, boolean>>(
    {},
  );

  const load = useCallback(
    async (forCustomerId?: string) => {
      try {
        setRows(
          await listDsrs(forCustomerId ? { customerId: forCustomerId } : {}),
        );
        setLoadError(null);
      } catch (err) {
        setRows(null);
        setLoadError(
          isPermissionRefused(err)
            ? permissionRefusal(t, 'dsrRefusalAct', 'dsr.log')
            : actionErrorText(err, t, 'dsrLoadError'),
        );
      }
    },
    [t],
  );

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      /* The FIRST read takes the arriving id, or a link into this screen would show the whole
         office for one paint and stay that way until somebody pressed the filter themselves. */
      await load(arrivingCustomerId.current.trim() || undefined);
    })();
  }, [user, load, t]);

  async function onFilter() {
    await load(filterCustomerId.trim() || undefined);
  }

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setActionError(actionErrorText(err, t, 'dsrActionError'));
    } finally {
      setBusy(false);
    }
  }

  const setVal = (id: string, v: string) => setText((t) => ({ ...t, [id]: v }));
  const setRef = (id: string, v: string) =>
    setReference((t) => ({ ...t, [id]: v }));

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {/*
       * `ListPage` — owner decision 195 ruling 1. Her note is «بحس الشكل بيخزي و بده اشي ثاني».
       *
       * ## 🔴 THE INTAKE FORM WAS THE FIRST THING IN THE VIEWPORT
       *
       * Four controls in their own `maxWidth: 30rem` grid above the register, each one a
       * hand-drawn `<label>` declaring its own `flexDirection: 'column'` stack — so a data
       * protection officer opening the screen to WORK the queue met the form for logging a new
       * request, and every field sized itself. ⟶ The register first, «تسجيل طلب» opening the form
       * in the row panel, every control a `Field`.
       *
       * ⚠️ AND IT WAS A BARE `<form>` WITH THREE `required` CONTROLS, so an empty submit handed a
       * DPO «Please fill out this field» in English — on a statutory PDPL queue.
       *
       * ⛔ NO STAGES, measured: `GET /dsr` takes no status filter, and a request walks SEVEN
       * statuses that the row's own acts move it through one at a time. A strip would promise a
       * switch nothing answers; the status is a column, and the statutory deadline is the one
       * beside it, which is what a DPO actually sorts by.
       */}
      <ListPage
        title={t('dsrHeading')}
        description={t('dsrIntro')}
        createAction={
          canLog ? (
            <Button
              variant="primary"
              onClick={() => setPanelOpen(true)}
              data-testid="dsr-new"
            >
              {t('dsrLogButton')}
            </Button>
          ) : null
        }
        above={actionError ? <ErrorState title={actionError} /> : null}
        list={{
          testId: 'dsr',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('c1pDsrNumber'),
            t('dsrTypeLabel'),
            t('dsrColStatus'),
            t('dsrColSlaDue'),
          ],
          rows:
            /*
             * 🔴 `null`, NOT `[]` — AND THAT WAS A FOUR-STATES DEFECT IN EVERY CONVERSION
             * THIS MESSAGE MADE. `Pipeline` renders `labels.busy` while `rows` is `null` and
             * the empty sentence when it is an empty ARRAY, so passing `[]` for a list that
             * has not arrived told the reader THERE ARE NONE — a false claim, and the
             * loading state the frontend directive requires, gone.
             *
             * ⚠️ Found by eslint naming `SkeletonList` as an unused import on `/complaints`:
             * the old render had a loading branch, the new one had quietly dropped it.
             */
            rows === null
              ? null
              : rows.map((d) => ({
                  id: d.id,
                  // Who asked, and his request behind it. The way to his quote requests is in the
                  // row's own acts: as the name it read alike on every row.
                  name: listedSubject(d, t),
                  ...(canOpen ? { href: `/dsr/${d.id}` } : {}),
                  cells: [
                    d.recordNumber
                      ? ltrIsolate(d.recordNumber)
                      : t('commonEmptyField'),
                    t(ENUM_LABEL.DsrType[d.type]),
                    t(ENUM_LABEL.DsrStatus[d.status]),
                    `${formatDate(d.slaDueAt, language)}${d.isOverdue ? ` ${t('statusOverdue')}` : ''}`,
                  ],
                  action: (
                    <DsrRowActions
                      request={d}
                      canHandle={canHandle}
                      canOpen={canOpen}
                      canRefer={canLog || canHandle}
                      busy={busy}
                      text={text[d.id] ?? ''}
                      onText={(value) => setVal(d.id, value)}
                      reference={reference[d.id] ?? ''}
                      onReference={(value) => setRef(d.id, value)}
                      confirmNoHold={confirmNoHold[d.id] ?? false}
                      onConfirmNoHold={(value) =>
                        setConfirmNoHold((c) => ({ ...c, [d.id]: value }))
                      }
                      run={run}
                      act={{
                        refer: referDsr,
                        start: startDsr,
                        assign: assignDsr,
                        fulfil: fulfilDsr,
                        partiallyFulfil: partiallyFulfilDsr,
                        reject: rejectDsr,
                      }}
                    />
                  ),
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /dsr` returns the array. */
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          /*
            ⛔ NO NEW ARABIC. The field is labelled `dsrCustomerIdLabel` («العميل»), which this
            screen already ships for the same column, and the button takes «تصفية» — the ratified
            word `consFilterButton` carries — under this screen's own key, which is this
            repository's convention (a key belongs to its screen; reusing another screen's is not).
          */
          filters: (
            <>
              <RegisterFile name="requests" />
              <Form
                labels={{ filterDsrCustomerId: t('dsrCustomerIdLabel') }}
                onValidSubmit={() => void onFilter()}
              >
                <FilterBar
                  actions={
                    <Button type="submit" variant="secondary">
                      {t('dsrFilterButton')}
                    </Button>
                  }
                >
                  {/*
                    🔴 `EntitySearch`, NOT A TYPED BOX — `check:typed-identifiers` refused the first
                    version of this filter and was right to. Nobody knows a uuid, and an optional
                    identifier box makes the FILTER unusable rather than the screen, which is the
                    quieter half of the same defect. The create panel below has used the picker for
                    this exact field all along; the filter simply had not been written yet.
                  */}
                  <EntitySearch
                    kind="dataSubject"
                    name="filterDsrCustomerId"
                    value={filterCustomerId}
                    onChange={setFilterCustomerId}
                    label={t('dsrCustomerIdLabel')}
                  />
                </FilterBar>
              </Form>
            </>
          ),
          panel: {
            open: panelOpen,
            heading: t('dsrLogButton'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              // Saved: the list behind it holds the new request, and an emptied form would ask for another.
              <DsrNewRequestForm
                onSaved={async () => {
                  setPanelOpen(false);
                  await load();
                }}
              />
            ),
          },
          labels: {
            name: t('drDsrFrom'),
            /* ⛔ NO `stage` AND NO `daysInStage` — see `stages` above. The statutory deadline is
               its own column and says more than a day count in a status would. */
            action: t('dsrColAction'),
            empty: t('dsrNone'),
            stripLabel: t('dsrHeading'),
            terminalStripLabel: t('dsrHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('dsrLoading'),
          },
        }}
      />
    </main>
  );
}
