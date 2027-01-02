'use client';

import { ApprovalStages } from '../../../components/approvals/ApprovalStages';
import { ExtendedByOfficeHoliday } from '../../../components/sla/ExtendedByOfficeHoliday';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { WorkflowHistoryLink } from '../../../components/ui/WorkflowHistoryLink';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { paperFileName } from '../../../lib/documents/paper-file-name';
import { CombinedDutyOnRecord } from '../../../components/ui/CombinedDutyOnRecord';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../../../components/ui/CombinedDutyReasonField';
import {
  addComplaintAction,
  assignComplaint,
  closeComplaint,
  COMPLAINT_CATEGORIES,
  createComplaint,
  downloadComplaintAcknowledgement,
  escalateComplaint,
  listComplaints,
  resolveComplaint,
  startComplaint,
  type Complaint,
} from '../../../lib/customer-service/complaint-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { useFieldErrors } from '../../../lib/i18n/use-field-errors';
import {
  Badge,
  Button,
  ErrorState,
  Field,
  Icon,
  Select,
  SidePanel,
  TextArea,
  TextInput,
  /* 🔴 WALK FINDING M12 — owner decision 164 ruling 1's confirmation, adopted here. */
  Toast,
  Form,
} from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { ListPage } from '../../../components/templates';
import { ComplaintRegisterFacts } from '../../../components/customer-service/ComplaintRegisterFacts';
import { ComplaintMechanismCard } from '../../../components/customer-service/ComplaintMechanismCard';
import { ComplainantFields } from '../../../components/customer-service/ComplainantFields';
import {
  COMPLAINT_CHANNEL_KEY,
  COMPLAINT_LEVEL_KEY,
} from '../../../components/customer-service/complaint-register';
import { Ltr } from '../../../components/ui/Ltr';
import {
  COMPLAINT_CHANNELS,
  type ComplaintChannel,
} from '../../../lib/customer-service/complaint-api';
import {
  actionBlockStyle,
  actionStackStyle,
  logFormStyle,
  stackedControlStyle,
  logFormBannerStyle,
} from './complaints.styles';
import { hasAnyPermission } from '../../../lib/auth/permissions';
import { formatNumber, formatDate } from '../../../lib/i18n/format';
import { useLanguage } from '../../../lib/i18n/language-context';
import type { Language } from '../../../lib/i18n/translations';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';

// A permission code, like the two below it — NOT the role list this used to
// hold. §10.4 converted `ESCALATE_ROLES`/`CLOSE_ROLES` and missed this one, so
// role NAMES were being compared against permission CODES: `hasAnyPermission`
// could never match, and the log form was hidden from everybody. `tsc` cannot
// catch it because both sides are `string[]`.
//
// `complaint.log` is seeded to exactly the five roles that were listed here
// (Sales, Claims, Finance, Compliance, Branch/Department Manager), so this
// restores the intended behaviour rather than changing who may log a complaint.
const LOG_PERMISSIONS = ['complaint.log'];
const ESCALATE_ROLES = ['complaint.escalate'];
const CLOSE_ROLES = ['complaint.close'];

/** ComplaintStatus -> label key. Typed against the union so a new status is
 * a compile error rather than a raw token on screen. */
const STATUS_LABEL_KEY: Record<Complaint['status'], TranslationKey> = {
  LOGGED: 'complaintsStatusLogged',
  ASSIGNED: 'complaintsStatusAssigned',
  IN_PROGRESS: 'complaintsStatusInProgress',
  ESCALATED: 'complaintsStatusEscalated',
  RESOLVED: 'complaintsStatusResolved',
  CLOSED: 'complaintsStatusClosed',
};

function slaLabel(
  c: Complaint,
  t: (k: TranslationKey, p?: Record<string, string | number>) => string,
  language: Language,
): string {
  if (!c.sla) return t('complaintsSlaNone');
  if (c.sla.resolvedAt) return t('complaintsSlaResolved');
  // 🔴 Item 14 — this date is interpolated into a TRANSLATED sentence, so it is rendered.
  const date = formatDate(c.sla.dueAt, language);
  return c.sla.breached
    ? t('complaintsSlaBreached', { date })
    : t('complaintsSlaDue', { date });
}

/** One per-complaint text box's value, keyed by complaint id so two rows cannot share one. */
type ByComplaint = Record<string, string>;

/**
 * THE ROW BUTTON'S WORD — walk finding M13, pattern ن٣.
 *
 * ## ⚠️ IT MIRRORS THE PANEL'S BRANCH ORDER, AND THAT IS THE RISK IN IT
 *
 * The panel offers several acts in a status; the row can name ONE. This returns the first the
 * panel would render, so the button says what pressing it leads to. ⛔ It deliberately reads the
 * STATUS ONLY and never a permission: the caller already has `canLog`, and a second copy of a
 * permission test here would be a rule free to disagree with the one above it.
 *
 * ⚠️ A STATUS WITH NO ACT FALLS BACK TO THE OPENING ONE rather than to a generic word. Every
 * branch in the panel is keyed on these five statuses and `isClosed` is handled before this is
 * reached, so the fallback is unreachable today — it exists because a sixth status would
 * otherwise render an empty button.
 */
function principalActKey(c: Complaint): TranslationKey {
  switch (c.status) {
    case 'LOGGED':
      return 'complaintsAssignButton';
    case 'ASSIGNED':
    case 'ESCALATED':
      return 'complaintsStartButton';
    case 'IN_PROGRESS':
      return 'complaintsAddActionButton';
    default:
      return 'complaintsAssignButton';
  }
}

export default function ComplaintsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();
  const canLog = hasAnyPermission(user, LOG_PERMISSIONS);
  const canEscalate = hasAnyPermission(user, ESCALATE_ROLES);
  const canClose = hasAnyPermission(user, CLOSE_ROLES);

  const [rows, setRows] = useState<Complaint[] | null>(null);
  /*
   * 🔴 HOME'S «ابدأ جديد» OPENS THE ACT, NOT THE LIST — walk findings M1, L1 and K2's third route.
   *
   * ⛔ READ ONCE INTO STATE, never used as the open condition directly: with the query string as
   * the condition, pressing «إغلاق» re-opens the panel on the next render and the reader is
   * trapped on a form they just closed.
   */
  const [panelOpen, setPanelOpen] = useState(
    useSearchParams().get('new') === '1',
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /* 🔴 WALK FINDING M13 — the complaint whose actions are open. ⛔ ONE panel for the page, and
     an ID rather than the row, because `load()` replaces every complaint on each refresh. */
  const [actingId, setActingId] = useState<string | null>(null);
  /*
   * 🔴 WALK FINDING M12 — the confirmation a logged complaint owes its reader.
   *
   * ⚠️ A MESSAGE AND A TOKEN, not a boolean. `Toast`'s own contract: the token is «bumped by the
   * caller on every act, so a repeat of the same text restarts the clock» — two complaints logged
   * in a row produce the same sentence, and a boolean would leave the first one's fading toast in
   * place rather than showing a fresh one.
   */
  const [toast, setToast] = useState<string | null>(null);
  const [toastToken, setToastToken] = useState(0);
  // Part 4 — the combined-duty reason, keyed by record so two rows cannot share one box.
  const [declarations, setDeclarations] = useState<Record<string, string>>({});

  const [customerId, setCustomerId] = useState('');
  const [issue, setIssue] = useState('');
  const [category, setCategory] = useState('');
  const [claimId, setClaimId] = useState('');
  /* MODULE 12 item 1 — how it arrived, and who complained when that is not the customer. */
  const [channel, setChannel] = useState<ComplaintChannel | ''>('');
  const [otherComplainant, setOtherComplainant] = useState(false);
  const [complainant, setComplainant] = useState({
    name: '',
    relation: '',
    contact: '',
  });

  /*
   * ONE PIECE OF STATE PER ACTION, where there used to be one for all four.
   *
   * The owner's walk found a single free-text box per row serving FOUR different routes — its own
   * placeholder said so: «معرّف المُسنَد إليه / الإجراء / الحل / السبب». So the box that took the
   * assignee's uuid was the box that took the resolution, and nothing on screen said which press
   * would read it. The server was already right: one route per action, each with its own body and
   * its own permission code. The defect was entirely here.
   *
   * ⚠️ AND THE ASSIGNEE IS AN ID THE PICKER CHOOSES, not something typed. `EntitySearch` owns the
   *   name/id split: it displays a NAME and hands back the id, which is the whole point of
   *   `kind="user"` here rather than a text field with a uuid in it.
   */
  const [assignee, setAssignee] = useState<ByComplaint>({});
  const [actionText, setActionText] = useState<ByComplaint>({});
  const [resolution, setResolution] = useState<ByComplaint>({});
  const [escalationReason, setEscalationReason] = useState<ByComplaint>({});

  /*
   * 🔴 WALK FINDING M19 — `?customerId=` NARROWS THIS LIST.
   *
   * The customer file's counted tab links here with that parameter, and before this row the
   * screen ignored it: a reader pressing a tab that counts four records arrived at every record
   * in the office. A destination that answers a different question from the count beside it is
   * the dead-link class decision 197 and walk finding S3 each cost a row to fix.
   *
   * ⚠️ THE API HAS ALWAYS TAKEN IT — this screen simply never asked.
   */
  const urlCustomerId = useSearchParams().get('customerId') ?? '';

  const load = useCallback(async () => {
    try {
      setRows(
        await listComplaints(
          urlCustomerId ? { customerId: urlCustomerId } : {},
        ),
      );
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'complaintsRefusalAct', 'complaint.log')
          : actionErrorText(err, t, 'complaintsLoadError'),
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

  // Part F item #7 — the customer's own languagePreference decides the
  // document's language server-side; no picker here for a first pass
  // (DUAL is reachable via the api directly, e.g. for a front-desk
  // handout in both languages, but this list view keeps one button).
  async function downloadAcknowledgement(complaint: Complaint) {
    setActionError(null);
    try {
      const blob = await downloadComplaintAcknowledgement(complaint.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = paperFileName(t('m17FileComplaint'), complaint.register?.serial);
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(actionErrorText(err, t, 'complaintsAckError'));
    }
  }

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setActionError(actionErrorText(err, t, 'complaintsActionError'));
    } finally {
      setBusy(false);
    }
  }

  /*
   * OWNER DECISION 172 — her sentences, UNDER the field. And 176 ruling 2 — the line above.
   *
   * ⛔ THIS IS THE LOG FORM'S OWN INSTANCE, and `run()` is NOT used for it. `run` serves the eleven
   * per-row acts — acknowledge, assign, act, resolve, escalate — which carry a note or an id and no
   * form of their own; wiring those through here would mark a field on the LOG form for a refusal
   * about some row further down the page, which the reader is not even looking at.
   *
   * ⛔ «{الخانة}» is each control's own printed label. `customerId` and `claimId` are both
   * `EntitySearch` pickers, so a refusal naming either is #8 «اختر {الخانة} من القائمة.» — which is
   * exactly right: the value came from a list and the remedy is the list.
   */
  const logErrors = useFieldErrors({
    customerId: t('complaintsCustomerIdLabel'),
    issue: t('complaintsIssueLabel'),
    category: t('complaintsCategoryLabel'),
    claimId: t('complaintsClaimPickerLabel'),
    channel: t('m12ChannelLabel'),
    complainantName: t('m12ComplainantName'),
    complainantRelation: t('m12ComplainantRelation'),
    complainantContact: t('m12ComplainantContact'),
  });

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setActionError(null);
    logErrors.clear();
    try {
      await createComplaint({
        customerId: customerId.trim(),
        issue: issue.trim(),
        ...(category ? { category } : {}),
        ...(claimId.trim() ? { claimId: claimId.trim() } : {}),
        ...(channel ? { channel } : {}),
        ...(otherComplainant
          ? {
              complainantName: complainant.name.trim(),
              ...(complainant.relation.trim()
                ? { complainantRelation: complainant.relation.trim() }
                : {}),
              ...(complainant.contact.trim()
                ? { complainantContact: complainant.contact.trim() }
                : {}),
            }
          : {}),
      });
      setChannel('');
      setOtherComplainant(false);
      setComplainant({ name: '', relation: '', contact: '' });
      setCustomerId('');
      setIssue('');
      setCategory('');
      setClaimId('');
      /*
       * 🔴 WALK FINDING M12 — «لا رسالة نجاح واللوحة تبقى مفتوحة».
       *
       * The complaint WAS logged, its ten-working-day deadline WAS set and the receipt PDF did
       * download — and the screen said nothing and kept the panel open over the list the new row
       * had just joined. ⟶ The reader's only evidence that anything happened was that the boxes
       * went blank, which is indistinguishable from a form that reset itself after failing.
       *
       * ⛔ THE PANEL CLOSES **BEFORE** THE CONFIRMATION IS SET, and the order is the whole point:
       * a sentence rendered under a panel that is still open is a sentence behind a scrim. Walk
       * finding ن١ («ما ينفتح أو يُقال يقع خارج المرأى») is the same defect one layer over.
       *
       * ⚠️ AND `Toast` RATHER THAN A LOCAL `<p>`. Owner decision 164 ruling 1 built it — «بتطلع زي
       * بوب أب صغيرة … و فيها صح أخضر … وتختفي وحدها» — and it had TWO callers in the whole
       * product. The primitive was not missing; its adoption was.
       */
      setPanelOpen(false);
      setToast(t('cmpLoggedToast'));
      setToastToken((n) => n + 1);
      await load();
    } catch (err) {
      logErrors.capture(err, 'complaintsActionError');
    } finally {
      setBusy(false);
    }
  }

  /**
   * Read and write one row's value in a per-action map.
   *
   * ⛔ The setter CLEARS the row's own key after a successful send rather than resetting the whole
   *   map: another row's half-typed note is not this action's to discard.
   */
  const valueOf = (map: ByComplaint, id: string) => map[id] ?? '';
  const put =
    (set: React.Dispatch<React.SetStateAction<ByComplaint>>, id: string) =>
    (next: string) =>
      set((prev) => ({ ...prev, [id]: next }));

  if (isLoading || !user) return null;

  /**
   * ONE COMPLAINT'S ACTS — lifted out of the table cell when this screen moved onto `ListPage`.
   *
   * ⚠️ A LOCAL FUNCTION RATHER THAN A COMPONENT, which is the `/employees` call: this cell reads
   * a dozen pieces of this page's state — the per-row drafts, the busy id, four permission
   * answers, the acknowledgement download — and a component would need a dozen props threaded
   * through to say exactly what the closure already says. `/dsr`'s acts became a component because
   * they are a self-contained set of api calls; these are this page's own working state.
   *
   * ⛔ AND THE BODY IS BYTE-FOR-BYTE WHAT THE CELL HELD. Every condition, every comment and every
   * recorded defect in it was argued once; re-deriving them while moving them is how a conversion
   * quietly changes behaviour.
   */
  /*
   * ⚠️ AN ARROW CONST, NOT A `function` DECLARATION. A declaration is HOISTED, so TypeScript
   * checks its body without assuming the `if (isLoading || !user) return null` above it ran —
   * and the combined-duty block inside reads `user.dutySegregationMode`, which `tsc` then
   * named as possibly null. A const declared after the guard keeps the narrowing.
   */
  /*
   * 🔴 WALK FINDING M13, PATTERN ن٣ — «في كل صفّ نموذج إسناد كامل (عنوان وخانة وزرّ) وزرّ PDF
   * داخل الخلية؛ ستة صفوف بطول شاشتين ونصف».
   *
   * Six rows, two and a half screens. ⟶ Everything below moved into a `SidePanel`, BYTE FOR
   * BYTE: this function is unchanged apart from its name, because every status condition in it
   * is the server's rule and re-deriving one for a panel would be a second set free to disagree.
   *
   * ⛔ THE PDF BUTTON WENT WITH IT, which she names separately. It is a one-click act and would
   * have been defensible in a cell on its own — but it is not on its own, and «زرّ PDF داخل
   * الخلية» is in her sentence.
   */
  const rowActionsPanel = (c: Complaint) => {
    return (
      <>
        {/* Owner decision 41 — fills `/audit-trail`'s workflow-history fields from
          here, so reading this complaint's state history no longer needs a uuid
          pasted by hand. Renders nothing without `workflow-history.read`. */}
        <div style={stackedControlStyle}>
          <WorkflowHistoryLink entityType="Complaint" entityId={c.id} />
        </div>
        {/* MODULE 12 items 1 and 2 — the register's own facts and the way up a level. */}
        <ComplaintRegisterFacts
          complaint={c}
          canMoveUp={canEscalate}
          onMoved={load}
          onError={setActionError}
        />
        {canLog ? (
          <button
            type="button"
            onClick={() => void downloadAcknowledgement(c)}
            style={stackedControlStyle}
          >
            {t('complaintsDownloadAckButton')}
          </button>
        ) : null}
        {c.isClosed ? (
          <bdi>{c.resolution ?? '—'}</bdi>
        ) : (
          <div style={actionStackStyle}>
            {/*
            ONE CONTROL PER ACTION, each carrying ONLY the input its own route takes,
            each shown only to holders of its own permission code.

            The status conditions are UNCHANGED from before this batch — which
            action is offered in which state is the server's rule and was already
            right. What changed is that each action now has its own box, so the
            screen can say what the box is for.

            ⛔ `start` and `close` take no free-text input at all: `start` has an
              empty body, and `close` keeps its own `CombinedDutyReasonField`, which
              is not a note but a declaration under `Complaint_closure_maker_checker
              _distinct`. Giving either a text box would invite a note nothing
              stores.
          */}
            {canLog && c.status === 'LOGGED' ? (
              <div style={actionBlockStyle}>
                {/* THE PERSON, BY NAME. `kind="user"` reaches
                  `GET /admin/users/search`, whose gate took `complaint.log` under
                  decision 170 ruling 1 — measured as a no-op for all five seeded
                  holders and the real gap being a custom office role that holds
                  `complaint.log` alone. */}
                <EntitySearch
                  kind="user"
                  value={valueOf(assignee, c.id)}
                  onChange={put(setAssignee, c.id)}
                  label={t('complaintsAssigneeLabel')}
                />
                <div>
                  <button
                    type="button"
                    // Nobody chosen is nothing to send. The server would 400 on a
                    // non-uuid, and an enabled button that can only fail is the
                    // shape decision 167/13 calls a control that can only 403.
                    disabled={busy || !valueOf(assignee, c.id)}
                    onClick={() =>
                      void run(async () => {
                        await assignComplaint(c.id, valueOf(assignee, c.id));
                        put(setAssignee, c.id)('');
                      })
                    }
                  >
                    {t('complaintsAssignButton')}
                  </button>
                </div>
              </div>
            ) : null}

            {canLog && (c.status === 'ASSIGNED' || c.status === 'ESCALATED') ? (
              <div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(() => startComplaint(c.id))}
                >
                  {t('complaintsStartButton')}
                </button>
              </div>
            ) : null}

            {canLog && c.status === 'IN_PROGRESS' ? (
              <div style={actionBlockStyle}>
                <Field label={t('complaintsActionLabel')}>
                  {(props) => (
                    <TextInput
                      {...props}
                      dir="auto"
                      value={valueOf(actionText, c.id)}
                      onChange={(e) => put(setActionText, c.id)(e.target.value)}
                    />
                  )}
                </Field>
                <div>
                  <button
                    type="button"
                    disabled={busy || !valueOf(actionText, c.id)}
                    onClick={() =>
                      void run(async () => {
                        await addComplaintAction(
                          c.id,
                          valueOf(actionText, c.id),
                        );
                        put(setActionText, c.id)('');
                      })
                    }
                  >
                    {t('complaintsAddActionButton')}
                  </button>
                </div>
              </div>
            ) : null}

            {canLog &&
            (c.status === 'IN_PROGRESS' || c.status === 'ESCALATED') ? (
              <div style={actionBlockStyle}>
                <Field label={t('complaintsResolutionLabel')}>
                  {(props) => (
                    <TextInput
                      {...props}
                      dir="auto"
                      value={valueOf(resolution, c.id)}
                      onChange={(e) => put(setResolution, c.id)(e.target.value)}
                    />
                  )}
                </Field>
                <div>
                  <button
                    type="button"
                    // EMPTY only. The route's own floor is ten characters and it is
                    // NOT copied here: a second home for a server rule is a second
                    // thing to keep in step, and the refusal already reaches the
                    // reader through `actionErrorText`.
                    disabled={busy || !valueOf(resolution, c.id)}
                    onClick={() =>
                      void run(async () => {
                        await resolveComplaint(c.id, valueOf(resolution, c.id));
                        put(setResolution, c.id)('');
                      })
                    }
                  >
                    {t('complaintsResolveButton')}
                  </button>
                </div>
              </div>
            ) : null}

            {canEscalate && c.status === 'IN_PROGRESS' ? (
              <div style={actionBlockStyle}>
                <Field label={t('complaintsEscalationReasonLabel')}>
                  {(props) => (
                    <TextInput
                      {...props}
                      dir="auto"
                      value={valueOf(escalationReason, c.id)}
                      onChange={(e) =>
                        put(setEscalationReason, c.id)(e.target.value)
                      }
                    />
                  )}
                </Field>
                <div>
                  <button
                    type="button"
                    // NOT disabled on an empty reason: `EscalateComplaintDto` marks
                    // it `@IsOptional()`, so an escalation with no stated reason is
                    // a legal act and the control must not refuse it.
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await escalateComplaint(c.id, {
                          reason: valueOf(escalationReason, c.id) || undefined,
                        });
                        put(setEscalationReason, c.id)('');
                      })
                    }
                  >
                    {t('complaintsEscalateButton')}
                  </button>
                </div>
              </div>
            ) : null}

            {canClose && c.status === 'RESOLVED'
              ? (() => {
                  // Part 4 — the person who performed the first half may complete it themselves in an office
                  // that has declared COMBINED, only by saying why. Every other case is unchanged.
                  const needs = needsCombinedDutyDeclaration({
                    mode: user.dutySegregationMode,
                    makerUserId: c.resolvedByUserId,
                    currentUserId: user.id,
                    // `c.status === 'CLOSED'` is provably false here — this branch already
                    // narrowed it to RESOLVED, and TypeScript said so. The column the write
                    // sets is the honest test.
                    alreadyDecided: c.closureApprovedByUserId != null,
                  });
                  const declaration = declarations[c.id] ?? '';
                  return (
                    <div style={actionBlockStyle}>
                      {needs ? (
                        <CombinedDutyReasonField
                          id={c.id}
                          value={declaration}
                          onChange={(next) =>
                            setDeclarations((prev) => ({
                              ...prev,
                              [c.id]: next,
                            }))
                          }
                        />
                      ) : null}
                      <div>
                        <button
                          type="button"
                          disabled={
                            busy || (needs && combinedDutyTooShort(declaration))
                          }
                          onClick={() =>
                            void run(() =>
                              closeComplaint(
                                c.id,
                                needs ? declaration.trim() : undefined,
                              ),
                            )
                          }
                          /* ⚠️ AN EXPLICIT HOOK — walk finding M13 put this act inside a
                             `SidePanel`, whose own dismiss control is also named «إغلاق».
                             Two buttons with one accessible name in one panel is a real
                             ambiguity, and a test reaching for «Close» cannot tell them
                             apart. ⛔ The WORDS are not changed: both are correct for what
                             they do, and renaming either would be writing a label. */
                          data-close-complaint={c.id}
                        >
                          {t('complaintsCloseButton')}
                        </button>
                      </div>
                    </div>
                  );
                })()
              : null}
          </div>
        )}
      </>
    );
  };

  /* ⟶ RESOLVED FROM THE CURRENT ROWS, not held: see `actingId`'s own note. */
  const actingComplaint = (rows ?? []).find((c) => c.id === actingId) ?? null;

  return (
    <main style={pageStackStyle}>
      {/*
       * `ListPage` — owner decision 195 ruling 1. Her note is «موجودة ع طرف واحد من الشاشة و
       * الباقي فاضية و تحتها جدول».
       *
       * ## 🔴 AND THE COMMENT ABOVE THE FORM CITED THE RULE DECISION 195 REVERSES
       *
       * It read «THE FORM COMES FIRST AND IT IS A CARD, which is this product's own rule (B.7
       * rule 1: a create form sits above the list it adds to)» — sound about the comparison it
       * was making, and 195/2 settles it a third way: the data comes first and the create form
       * opens from a button at the top edge. The comment is CORRECTED rather than deleted, which
       * is the same call `NewSlaPolicyForm` earned earlier in this message.
       *
       * ⛔ NO STAGES, measured: `GET /complaints` takes no status filter, and a complaint is
       * logged, assigned, escalated or closed — four states the row's own acts move it through.
       * The status is a column with its own badge and the SLA is the one beside it, which is what
       * an officer working a regulator-read register sorts by.
       */}
      <ListPage
        title={t('complaintsHeading')}
        description={t('complaintsIntro')}
        createAction={
          canLog ? (
            <Button
              variant="primary"
              onClick={() => setPanelOpen(true)}
              data-testid="complaint-new"
            >
              {t('complaintsLogButton')}
            </Button>
          ) : null
        }
        /* 🔴 WALK 2 ROW 19 — ONE REFUSAL, IN ONE PLACE. While the panel is open the sentence is
           INSIDE it (see its `error` prop) and this copy stands down: the page is behind the
           scrim, and two copies also make every locator naming it ambiguous. */
        above={
          <>
            {actionError && actingComplaint === null ? (
              <ErrorState title={actionError} />
            ) : null}
            {/* MODULE 12 items 3 and 4 — what the customer is shown, and how long it is kept. */}
            <ComplaintMechanismCard />
          </>
        }
        list={{
          testId: 'complaints',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('m12SerialCol'),
            t('complaintsColIssue'),
            t('complaintsColStatus'),
            t('complaintsColAssignee'),
            t('complaintsColSla'),
            t('complaintsColEscalations'),
            t('m12LevelCol'),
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
              : rows.map((c) => ({
                  id: c.id,
                  /* RULE 2 — the name, never the id. ⚠️ No `<bdi>`: `Pipeline` wraps every name
                     in its own. */
                  name: c.customerName,
                  cells: [
                    /* MODULE 12 item 1 — the complaint's number in its office and year. An older
                       body without it draws the house dash, never a crash. */
                    c.register?.serial ? (
                      <Ltr key="serial" data-complaint-serial-cell={c.id}>
                        {c.register.serial}
                      </Ltr>
                    ) : (
                      '—'
                    ),
                    <bdi key="issue">{c.issue}</bdi>,
                    <Fragment key="status">
                      <Badge
                        tone={c.isClosed ? 'success' : 'neutral'}
                        data-complaint-status={c.status}
                      >
                        {t(STATUS_LABEL_KEY[c.status])}
                      </Badge>
                      {/*
                        Part 4 step 5. CLOSED is what the status reads whether one person or two signed the
                        closure off, so without this the cell cannot distinguish them.
                      */}
                      <CombinedDutyOnRecord
                        act={c.closureCombinedDutyAct}
                        testId={`combined-duty-complaint-${c.id}`}
                      />
                      <ApprovalStages entityId={c.id} compact />
                    </Fragment>,
                    /* THE NAME, resolved by the api through `displayNamesForUserIds` (decision 48)
                       — ⛔ never the uuid this row holds in `responsibleEmployeeUserId`. The em
                       dash covers BOTH null cases: nobody assigned yet, and a name that could not
                       be resolved. A reader cannot act on the difference between them. */
                    <bdi key="assignee" data-complaint-assignee={c.id}>
                      {c.responsibleEmployeeName ?? '—'}
                    </bdi>,
                    <span key="sla">
                      {slaLabel(c, t, language)}
                      <ExtendedByOfficeHoliday
                        extended={
                          !c.sla?.resolvedAt && c.sla?.extendedByOfficeHoliday
                        }
                      />
                    </span>,
                    /* ZERO IS AN ANSWER — and this read `c.escalations.length || "—"`, so a
                       complaint that was never escalated rendered the SAME CELL as one whose
                       escalation count nobody knows. `0 || x` is `x` in JavaScript, which is
                       the recorded defect this product has already paid for twice (`?? ` passing
                       `false` through to React, and `0 || '—'` on an incident's affected-subject
                       estimate). *Never escalated* is a fact about a complaint, and on a
                       register a regulator reads it is the fact that matters most. */
                    formatNumber(c.escalations.length, language),
                    /* MODULE 12 item 2 — which of the three levels it has reached, in words. */
                    <span key="level" data-complaint-level-cell={c.id}>
                      {t(COMPLAINT_LEVEL_KEY[c.register?.levelReached ?? 'OFFICE'])}
                    </span>,
                  ],
                  /*
                   * ⟶ ONE BUTTON, AND IT NAMES THIS ROW'S OWN ACT — owner decision 195 ruling 2.
                   *
                   * ⛔ NOT «الإجراء»: that is the COLUMN's heading, so a button wearing it is the
                   * same word twice in one row, and a generic opener is the «+ جديد» her ruling
                   * removed. ⛔ And not a word written here — every label below is SHIPPED, which
                   * is what decision 180 ruling 1 leaves the engineer.
                   */
                  action: canLog ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() => setActingId(c.id)}
                      data-open-complaint-actions={c.id}
                    >
                      {t(principalActKey(c))}
                    </Button>
                  ) : null,
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /complaints` returns the array. */
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          panel: {
            open: panelOpen,
            heading: t('complaintsLogButton'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <Form
                labels={{
                  category: t('complaintsCategoryLabel'),
                  issue: t('complaintsIssueLabel'),
                  complainantName: t('m12ComplainantName'),
                }}
                onValidSubmit={submit} style={logFormStyle}>
                <EntitySearch
                  kind="customer"
                  value={customerId}
                  onChange={setCustomerId}
                  label={t('complaintsCustomerIdLabel')}
                  required
                />

                <Field
                  name="issue"
                  label={t('complaintsIssueLabel')}
                  required
                  error={logErrors.fieldError('issue')}
                >
                  {(props) => (
                    <TextArea
                      {...props}
                      dir="auto"
                      value={issue}
                      onChange={(e) => setIssue(e.target.value)}
                      required
                      rows={2}
                    />
                  )}
                </Field>

                <Field
                  name="category"
                  label={t('complaintsCategoryLabel')}
                  error={logErrors.fieldError('category')}
                >
                  {(props) => (
                    <Select
                      {...props}
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                    >
                      {/* THE EM DASH STAYS, and that is decision 60's classify-then-convert rather
                      than a site missed. It is a CHOICE PLACEHOLDER — *no category selected* —
                      and none of her three words is that: it has not failed to be done, it is
                      not inapplicable, and nothing is held and unresolvable. The nearest shipping
                      phrase, `commChannelDefaultOption` («التفضيل المسجّل»), is about a recorded
                      channel preference and would be a false statement here. Recorded in the
                      register rather than cleared by stretching a word onto it. */}
                      <option value="">—</option>
                      {COMPLAINT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {t(ENUM_LABEL.ComplaintCategory[c])}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>

                {/*
              THE DISPUTED CLAIM IS PICKED, NOT TYPED — OWNER DECISION 170.
              The owner's example: «Laila logs a complaint about a delayed claim.» Naming that claim
              meant pasting a uuid, which is why `complaintsClaimIdLabel` still opens with «معرّف».
              `GET /claims/search` is gated on the claim read codes PLUS `complaint.log` (ruling 1),
              so every reader of THIS screen can use the chooser — including COMPLIANCE_OFFICER and
              FINANCE_COLLECTIONS_OFFICER, who hold neither claim read code and were refused before.

              ⛔ The field stays OPTIONAL: a complaint need not dispute a claim, and the server
                refuses a claim that does not belong to the chosen customer (422) — so the
                constraint is enforced where it lives rather than guessed at here.
            */}
                <EntitySearch
                  kind="claim"
                  value={claimId}
                  onChange={setClaimId}
                  label={t('complaintsClaimPickerLabel')}
                />

                {/* MODULE 12 item 1 — how the complaint arrived. Optional: a complaint recorded
                    without it reads «طريقة الوصول غير مسجَّلة», never a guessed channel. */}
                <Field
                  name="channel"
                  label={t('m12ChannelLabel')}
                  error={logErrors.fieldError('channel')}
                >
                  {(props) => (
                    <Select
                      {...props}
                      name="channel"
                      value={channel}
                      onChange={(e) =>
                        setChannel(e.target.value as ComplaintChannel | '')
                      }
                      data-testid="complaint-channel"
                    >
                      <option value="">{t('m12ChannelChoose')}</option>
                      {COMPLAINT_CHANNELS.map((value) => (
                        <option key={value} value={value}>
                          {t(COMPLAINT_CHANNEL_KEY[value])}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <ComplainantFields
                  other={otherComplainant}
                  onOther={setOtherComplainant}
                  value={complainant}
                  onChange={setComplainant}
                  fieldError={logErrors.fieldError}
                />

                {/*
              OWNER DECISION 176 RULING 2 — the line above the form when two or more fields are
              wrong, and a business refusal where the server named no field. ⛔ Rendered HERE, inside
              the log form, rather than beside `actionError` at the top of the page: that banner
              belongs to the eleven per-row acts, and a sentence about this form appearing above a
              table of complaints would name a box the reader cannot see.
            */}
                {logErrors.banner ? (
                  <p role="alert" style={logFormBannerStyle}>
                    {logErrors.banner}
                  </p>
                ) : null}

                <div>
                  <Button type="submit" variant="primary" loading={busy}>
                    <Icon name="plus" size={14} />
                    {busy
                      ? t('complaintsSavingButton')
                      : t('complaintsLogButton')}
                  </Button>
                </div>
              </Form>
            ),
          },
          labels: {
            name: t('complaintsColCustomer'),
            /* ⛔ NO `stage` AND NO `daysInStage` — see `stages` above. The SLA column is the time
               fact this register is read by. */
            action: t('complaintsColAction'),
            empty: t('complaintsNone'),
            stripLabel: t('complaintsHeading'),
            terminalStripLabel: t('complaintsHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('complaintsLoading'),
          },
        }}
      />
      {/*
        🔴 WALK FINDING M12 — mounted LAST and `position: fixed`, so it floats over the list rather
        than inside any section's stacking context. ⛔ Not blocking: nothing traps focus and no
        control is disabled while it shows, which is owner decision 164 ruling 1's «لا تمنع الشاشة
        ولا تحتاج كبسة».
      */}
      <Toast
        message={toast}
        token={toastToken}
        onDismiss={() => setToast(null)}
        testId="complaint-logged-toast"
      />

      {/*
        THE ROW'S ACTIONS, OUT OF THE CELL — walk finding M13, pattern n3.

        The heading is the complaint's own subject, so a reader who pressed a button in a list of
        six knows which one they are acting on.
      */}
      {actingComplaint === null ? null : (
        <SidePanel
          open
          onClose={() => setActingId(null)}
          heading={actingComplaint.issue}
          /* 🔴 WALK 2 ROW 19 — the refusal is INSIDE the panel that raised it: a panel
             dims the page behind it, so a sentence rendered out there is unreadable. */
          error={actionError}
          closeLabel={t('commonClose')}
          testId={`complaint-actions-${actingComplaint.id}`}
        >
          {rowActionsPanel(actingComplaint)}
        </SidePanel>
      )}
    </main>
  );
}
