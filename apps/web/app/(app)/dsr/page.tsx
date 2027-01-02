'use client';

import { ExtendedByOfficeHoliday } from '../../../components/sla/ExtendedByOfficeHoliday';
import { useCallback, useEffect, useRef, useState } from 'react';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  applyDsrExtension,
  assignDsr,
  closeDsr,
  createDsr,
  DSR_INTAKE_CHANNELS,
  DSR_REQUEST_TEXT_MAX_LENGTH,
  DSR_REQUEST_TEXT_MIN_LENGTH,
  DSR_TYPES,
  fulfilDsr,
  listDsrs,
  partiallyFulfilDsr,
  rejectDsr,
  startDsr,
  verifyDsrIdentity,
  type DataSubjectRequest,
} from '../../../lib/pdpl/dsr-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Button,
  ErrorState,
  Field,
  FilterBar,
  Form,
  Select,
  TextArea,
} from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { DsrRowActions } from '../../../components/pdpl/DsrRowActions';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasAnyPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import { ltrIsolate } from '../../../lib/i18n/bidi';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

const LOG_ROLES = [
  'dsr.log',
];
const HANDLE_ROLES = [
  'dsr.handle',
];
const CLOSE_ROLES = [
  'dsr.close',
];


/** «سامر … — عميل رقم 50». Whoever is blocked is his number alone; whoever was erased says so. */
function listedCustomer(
  customer: DataSubjectRequest['customer'],
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
): string {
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
  const canClose = hasAnyPermission(user, CLOSE_ROLES);

  const [rows, setRows] = useState<DataSubjectRequest[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  // Part 4 — the combined-duty reason, keyed by record so two rows cannot share one box.
  const [declarations, setDeclarations] = useState<Record<string, string>>({});

  const [customerId, setCustomerId] = useState('');

  /*
   * ═══════════════════════════════════════════════════════════════════════════════════════════
   * 🔴 MESSAGE 74 ROW 2 — THE QUEUE COULD NOT BE NARROWED TO ONE DATA SUBJECT.
   *
   * `GET /dsr` has taken a `customerId` filter since M04 and this screen never sent one: `load()`
   * listed the whole office, every time. So «what has this customer asked of us» was a question
   * the statutory register could not answer without reading every row — on the one screen where
   * the answer is per-person by definition.
   *
   * ⚠️ `customerId` ABOVE IS THE CREATE PANEL'S, not a filter: it names the subject of a request
   * being LOGGED. Two different questions that happen to share a column, which is why this is a
   * second piece of state rather than a reuse of the first.
   *
   * ⟶ Read ONCE from `?customerId=` as the initial value — `/customers/[id]`'s `?pane=` precedent
   *   — so the customer file's DSR pane can link here and arrive narrowed.
   * ⛔ NOT a controlled URL: writing it back would put a history entry behind each keystroke.
   */
  const searchParams = useSearchParams();
  const arriving = searchParams.get('customerId') ?? '';
  const arrivingCustomerId = useRef(arriving);
  const [filterCustomerId, setFilterCustomerId] = useState(arriving);
  const [requestText, setRequestText] = useState('');
  // Defaults to the channel a request most often arrives through here. Not blank: a blank first
  // option in a REQUIRED select is a field somebody submits without reading.
  const [intakeChannel, setIntakeChannel] = useState<string>('WEBSITE_FORM');
  const [type, setType] = useState<string>(DSR_TYPES[0]!);
  const [text, setText] = useState<Record<string, string>>({});
  const [reference, setReference] = useState<Record<string, string>>({});
  const [confirmNoHold, setConfirmNoHold] = useState<Record<string, boolean>>({});

  const load = useCallback(async (forCustomerId?: string) => {
    try {
      setRows(await listDsrs(forCustomerId ? { customerId: forCustomerId } : {}));
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'dsrRefusalAct', 'dsr.log')
          : actionErrorText(err, t, 'dsrLoadError'),
      );
    }
  }, [t]);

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
      setActionError(
        actionErrorText(err, t, 'dsrActionError'),
      );
    } finally {
      setBusy(false);
    }
  }

  /* ⚠️ NO `FormEvent`: `components/ui/Form.tsx` prevents the browser's own submit for every
   * submit now, so a handler taking an event only to prevent it is a handler the next caller
   * writes without one. */
  async function submit() {
    await run(async () => {
      await createDsr({
        customerId: customerId.trim(),
        type,
        requestText: requestText.trim(),
        intakeChannel,
      });
      setCustomerId('');
      setRequestText('');
      // Saved: the list behind it holds the new request, and an emptied form would ask for another.
      setPanelOpen(false);
    });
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
            <Button onClick={() => setPanelOpen(true)} data-testid="dsr-new">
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
          columns: [t('dsrTypeLabel'), t('dsrColStatus'), t('dsrColSlaDue')],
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
                  name: d.customerId
                    ? listedCustomer(d.customer, t)
                    : d.insuredPersonName
                      ? t('m7DsrForPerson', { الاسم: d.insuredPersonName })
                      : t('commonNameNotResolved'),
                  ...(canHandle ? { href: `/dsr/${d.id}` } : {}),
                  cells: [
                    t(ENUM_LABEL.DsrType[d.type]),
                    t(ENUM_LABEL.DsrStatus[d.status]),
                    <span key="due">
                      {`${formatDate(d.slaDueAt, language)}${d.isOverdue ? ` ${t('statusOverdue')}` : ''}`}
                      <ExtendedByOfficeHoliday extended={d.extendedByOfficeHoliday} />
                    </span>,
                  ],
                  action: (
                    <DsrRowActions
                      request={d}
                      canHandle={canHandle}
                      canClose={canClose}
                      busy={busy}
                      viewer={user}
                      text={text[d.id] ?? ''}
                      onText={(value) => setVal(d.id, value)}
                      reference={reference[d.id] ?? ''}
                      onReference={(value) => setRef(d.id, value)}
                      confirmNoHold={confirmNoHold[d.id] ?? false}
                      onConfirmNoHold={(value) =>
                        setConfirmNoHold((c) => ({ ...c, [d.id]: value }))
                      }
                      declaration={declarations[d.id] ?? ''}
                      onDeclaration={(value) =>
                        setDeclarations((prev) => ({ ...prev, [d.id]: value }))
                      }
                      run={run}
                      act={{
                        verifyIdentity: verifyDsrIdentity,
                        start: startDsr,
                        assign: assignDsr,
                        extend: applyDsrExtension,
                        fulfil: fulfilDsr,
                        partiallyFulfil: partiallyFulfilDsr,
                        reject: rejectDsr,
                        close: closeDsr,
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
            <Form
              labels={{ filterDsrCustomerId: t('dsrCustomerIdLabel') }}
              onValidSubmit={() => void onFilter()}
            >
              <FilterBar
                actions={
                  <Button type="submit" variant="primary">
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
          ),
          panel: {
            open: panelOpen,
            heading: t('dsrLogButton'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <Form
                labels={{
                  customerId: t('dsrCustomerIdLabel'),
                  type: t('dsrTypeLabel'),
                  requestText: t('dsrRequestTextLabel'),
                  intakeChannel: t('dsrChannelLabel'),
                }}
                onValidSubmit={() => void submit()}
                data-testid="dsr-form"
              >
                <EntitySearch
                  kind="dataSubject"
                  name="customerId"
                  value={customerId}
                  onChange={setCustomerId}
                  label={t('dsrCustomerIdLabel')}
                  required
                />
                <Field label={t('dsrTypeLabel')} name="type">
                  {(fp) => (
                    <Select
                      {...fp}
                      name="type"
                      value={type}
                      onChange={(e) => setType(e.target.value)}
                    >
                      {DSR_TYPES.map((opt) => (
                        <option key={opt} value={opt}>
                          {t(ENUM_LABEL.DsrType[opt])}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                {/*
                  WHAT WAS ASKED FOR, and HOW IT ARRIVED — both REQUIRED by the api's DTO.

                  These two inputs ship with the api rather than with the design batch, and that is
                  a stated departure: a required field with no input is not a deferred screen, it
                  is a create path that 400s on every submit. Their PLACEMENT, wording polish and
                  the deadline-and-conditions line that belongs at intake are still the design
                  batch's.
                */}
                <Field
                  label={t('dsrRequestTextLabel')}
                  name="requestText"
                  required
                >
                  {(fp) => (
                    <TextArea
                      {...fp}
                      name="requestText"
                      value={requestText}
                      onChange={(e) => setRequestText(e.target.value)}
                      rows={3}
                      required
                      minLength={DSR_REQUEST_TEXT_MIN_LENGTH}
                      maxLength={DSR_REQUEST_TEXT_MAX_LENGTH}
                    />
                  )}
                </Field>
                <Field label={t('dsrChannelLabel')} name="intakeChannel">
                  {(fp) => (
                    <Select
                      {...fp}
                      name="intakeChannel"
                      value={intakeChannel}
                      onChange={(e) => setIntakeChannel(e.target.value)}
                    >
                      {DSR_INTAKE_CHANNELS.map((opt) => (
                        <option key={opt} value={opt}>
                          {t(ENUM_LABEL.DsrIntakeChannel[opt])}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Button type="submit" variant="primary" disabled={busy} data-act-submit="">
                  {busy ? t('dsrSavingButton') : t('dsrLogButton')}
                </Button>
              </Form>
            ),
          },
          labels: {
            name: t('dsrColCustomer'),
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
