'use client';

import { ExtendedByOfficeHoliday } from '../../../components/sla/ExtendedByOfficeHoliday';
import { useCallback, useEffect, useState } from 'react';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
/*
 * ⚠️ THE THREE ROW WRITES MOVED WITH THE CONTROLS THAT MAKE THEM — `startServiceRequest`,
 * `fulfilServiceRequest` and `cancelServiceRequest` are `ServiceRequestActions`' imports now.
 */
import {
  createServiceRequest,
  listServiceRequests,
  type ServiceRequest,
} from '../../../lib/customer-service/service-request-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { actionErrorText } from '../../../lib/i18n/action-error';
import {
  Button,
  ErrorState,
  Field,
  Form,
  Select,
  TextInput,
} from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { ServiceRequestActions } from '../../../components/customer-service/ServiceRequestActions';
import { ServiceRequestHandOver } from '../../../components/customer-service/ServiceRequestHandOver';
import { srResponsibleStyle } from '../../../components/customer-service/service-request.styles';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import type { Language } from '../../../lib/i18n/translations';
import { formatDate } from '../../../lib/i18n/format';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';

const REQUEST_TYPES = ['certificate', 'copy', 'change', 'other'] as const;

/** Request type / status -> label key. Both are plain lowercase strings in the
 * schema rather than Prisma enums, so this mapping is the only thing keeping
 * `in_progress` off a user's screen. */
const TYPE_LABEL_KEY: Record<(typeof REQUEST_TYPES)[number], TranslationKey> = {
  certificate: 'srTypeCertificate',
  copy: 'srTypeCopy',
  change: 'srTypeChange',
  other: 'srTypeOther',
};
const STATUS_LABEL_KEY: Record<string, TranslationKey> = {
  open: 'srStatusOpen',
  in_progress: 'srStatusInProgress',
  fulfilled: 'srStatusFulfilled',
  cancelled: 'srStatusCancelled',
};

/*
 * 🔴 ITEM 14 — one of the HELPER cases the census named: a module-level function with no
 * `language` in scope, so the date could not be formatted without threading the reader's language
 * through it. Threaded rather than moved into the component, because the map above it is
 * module-level too and splitting the pair would put one SLA vocabulary in two places.
 *
 * ⚠️ AND READING IT FOUND A SEPARATE DEFECT THIS ITEM DOES NOT COVER: the three branches return
 * RAW ENGLISH — «resolved», «BREACHED (due …)», «due …» — rendered into an Arabic table on
 * `/service-requests`. That is closure B item 31's class (an English literal outside the dictionary)
 * at a site item 31's own sweep did not reach, because the words are assembled in a helper rather
 * than written in JSX. ⛔ NOT fixed here: it needs four dictionary keys and item 31 is recorded as
 * settled, so inventing them under item 14 would hide the finding. REPORTED instead.
 */
function slaLabel(
  r: ServiceRequest,
  language: Language,
  t: (key: TranslationKey) => string,
): string {
  /*
   * 🔴 FIXED, AND THE PARAGRAPH ABOVE IS WHY IT IS WORTH READING TWICE.
   *
   * It found this defect, described it exactly, and closed with «it needs four dictionary keys
   * and item 31 is recorded as settled, so inventing them under item 14 would hide the finding».
   * Every clause was true and the conclusion was wrong — walk finding S3's shape, now the third
   * time in this message.
   *
   * ⛔ IT NEEDS NO NEW WORD AT ALL. Three are already shipped — `slaDashResolved`,
   * `slaDashBreached` and `commonEmptyField` — and the fourth branch needs none: the column is
   * headed «المهلة», so a date standing alone under it already reads as the deadline.
   *
   * ⚠️ The live run is what forced it: the act read «resolved» off this screen as a Latin word
   * an Arabic reader did not ask for, which is exactly what it was.
   */
  if (!r.sla) return t('commonEmptyField');
  if (r.sla.resolvedAt) return t('slaDashResolved');
  const due = formatDate(r.sla.dueAt, language);
  return r.sla.breached ? `${t('slaDashBreached')} · ${due}` : due;
}

export default function ServiceRequestsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canManage =
    !!user &&
    hasPermission(user, 'service-request.manage');

  const [rows, setRows] = useState<ServiceRequest[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [requestType, setRequestType] = useState('certificate');
  const [detail, setDetail] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [panelOpen, setPanelOpen] = useState(false);
  /* MODULE 12 item 5 — the request whose hand-over panel is open. */
  const [handingOverId, setHandingOverId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await listServiceRequests());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'srRefusalAct', 'service-request.manage')
          : actionErrorText(err, t, 'srLoadError'),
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
        actionErrorText(err, t, 'srActionError'),
      );
    } finally {
      setBusy(false);
    }
  }

  /*
   * ⚠️ NO `FormEvent`: `components/ui/Form.tsx` prevents the browser's submit for every submit
   * now, so a handler taking an event only to prevent it is a handler the next caller writes
   * without one.
   */
  async function submit() {
    await run(async () => {
      await createServiceRequest({
        customerId: customerId.trim(),
        requestType,
        ...(detail.trim() ? { detail: detail.trim() } : {}),
      });
      setCustomerId('');
      setDetail('');
      setPanelOpen(false);
    });
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1.
        *
        * ## 🔴 THE LOG FORM WAS THE FIRST THING IN THE VIEWPORT
        *
        * Three controls in their own `maxWidth: 30rem` grid above the queue, so an officer opening
        * the screen to WORK the requests met the form for logging one. ⟶ The queue first, «تسجيل
        * طلب» opening the form in the row panel.
        *
        * ⛔ NO STAGES, measured: `GET /service-requests` takes no status filter, and a request is
        * open, in progress, fulfilled or cancelled — four states the row's own acts move it
        * through. The status is a column and the SLA is the one beside it, which is what an
        * officer actually sorts by.
        */}
      <ListPage
        title={t('srHeading')}
        description={t('srIntro')}
        createAction={
          canManage ? (
            <Button
              variant="primary"
              onClick={() => setPanelOpen(true)}
              data-testid="sr-new"
            >
              {t('srLogButton')}
            </Button>
          ) : null
        }
        above={actionError ? <ErrorState title={actionError} /> : null}
        list={{
          testId: 'service-requests',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('srColType'),
            t('srColDetail'),
            t('srColStatus'),
            t('srColSla'),
            t('m12SrResponsibleCol'),
          ],
          rows:
            rows === null
              ? null
              : rows.map((r) => ({
                  id: r.id,
                  /* RULE 2 — the name, never the id. */
                  name: r.customerName,
                  cells: [
                    /*
                     * ⚠️ BOTH LOOKUPS KEEP THEIR FALLBACK TO THE STORED VALUE, which is decision
                     * 49's declared shape: `requestType` and `status` are free `String`s on the
                     * row, so `t()` on a missing key would render NOTHING and an empty cell reads
                     * as «this request has no type».
                     */
                    TYPE_LABEL_KEY[r.requestType as keyof typeof TYPE_LABEL_KEY]
                      ? t(
                          TYPE_LABEL_KEY[
                            r.requestType as keyof typeof TYPE_LABEL_KEY
                          ],
                        )
                      : r.requestType,
                    r.detail ?? t('commonEmptyField'),
                    STATUS_LABEL_KEY[r.status]
                      ? t(STATUS_LABEL_KEY[r.status])
                      : r.status,
                    <span key="sla">
                      {slaLabel(r, language, t)}
                      <ExtendedByOfficeHoliday
                        extended={
                          !r.sla?.resolvedAt && r.sla?.extendedByOfficeHoliday
                        }
                      />
                    </span>,
                    /*
                     * MODULE 12 item 5 — WHO IS RESPONSIBLE, BY NAME, and the way to pass it on.
                     * `responsible` is optional on the wire; an older body reads «لا مسؤول مسجَّل».
                     * ⛔ The hand-over is not offered on a finished request (the api refuses it)
                     * nor to a reader without the code.
                     */
                    <span
                      key="responsible"
                      style={srResponsibleStyle}
                      data-sr-responsible={r.id}
                    >
                      <bdi>
                        {r.responsible?.assignedToName ??
                          t('m12SrNoResponsible')}
                      </bdi>
                      {canManage && !r.isClosed ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setHandingOverId(r.id)}
                          data-testid={`sr-handover-open-${r.id}`}
                        >
                          {t('m12SrHandOver')}
                        </Button>
                      ) : null}
                    </span>,
                  ],
                  action: (
                    <ServiceRequestActions
                      request={r}
                      note={notes[r.id] ?? ''}
                      onNote={(value) =>
                        setNotes((n) => ({ ...n, [r.id]: value }))
                      }
                      canManage={canManage}
                      busy={busy}
                      run={run}
                    />
                  ),
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /service-requests` returns the array. */
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          panel: {
            open: panelOpen,
            heading: t('srLogButton'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <Form
                labels={{
                  customerId: t('srCustomerIdLabel'),
                  requestType: t('srTypeLabel'),
                  detail: t('srDetailLabel'),
                }}
                onValidSubmit={() => void submit()}
                data-testid="sr-form"
              >
                <EntitySearch
                  kind="customer"
                  name="customerId"
                  value={customerId}
                  onChange={setCustomerId}
                  label={t('srCustomerIdLabel')}
                  required
                />
                <Field label={t('srTypeLabel')} name="requestType">
                  {(fp) => (
                    <Select
                      {...fp}
                      name="requestType"
                      value={requestType}
                      onChange={(e) => setRequestType(e.target.value)}
                    >
                      {REQUEST_TYPES.map((rt) => (
                        <option key={rt} value={rt}>
                          {t(TYPE_LABEL_KEY[rt])}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label={t('srDetailLabel')} name="detail">
                  {(fp) => (
                    <TextInput
                      {...fp}
                      name="detail"
                      value={detail}
                      onChange={(e) => setDetail(e.target.value)}
                    />
                  )}
                </Field>
                <Button type="submit" variant="primary" loading={busy}>
                  {busy ? t('srSavingButton') : t('srLogButton')}
                </Button>
              </Form>
            ),
          },
          labels: {
            name: t('srColCustomer'),
            /* ⛔ NO `stage` AND NO `daysInStage`: the SLA column is the time fact this queue is
               sorted by, and nothing records when a request entered its status. */
            action: t('srColAction'),
            empty: t('srNone'),
            stripLabel: t('srHeading'),
            terminalStripLabel: t('srHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('srLoading'),
          },
        }}
      />
      {(() => {
        const handingOver =
          handingOverId === null
            ? undefined
            : rows?.find((row) => row.id === handingOverId);
        return handingOver ? (
          <ServiceRequestHandOver
            request={handingOver}
            onClose={() => setHandingOverId(null)}
            onDone={load}
          />
        ) : null;
      })()}
    </main>
  );
}
