"use client";

import { useCallback, useEffect, useState } from "react";
import { EntitySearch } from "../../../components/ui/EntitySearch";
import { WorkflowHistoryLink } from "../../../components/ui/WorkflowHistoryLink";
import { ENUM_LABEL } from "../../../lib/i18n/enum-labels";
import { useRouter } from "next/navigation";
import { useAuth } from "../../../lib/auth/auth-context";
import { CombinedDutyOnRecord } from "../../../components/ui/CombinedDutyOnRecord";
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from "../../../components/ui/CombinedDutyReasonField";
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
} from "../../../lib/customer-service/complaint-api";
import { ApiError } from "../../../lib/auth/api-client";
import { actionErrorText } from '../../../lib/i18n/action-error';
import { useFieldErrors } from '../../../lib/i18n/use-field-errors';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Icon,
  PageHeader,
  Select,
  SkeletonList,
  Table,
  Td,
  TextArea,
  TextInput,
  Th,
  Tr,
} from "../../../components/ui";
import { pageStackStyle } from "../../../components/lead/lead.styles";
import {
  actionBlockStyle,
  actionStackStyle,
  logFormStyle,
  stackedControlStyle,
  logFormBannerStyle,
} from "./complaints.styles";
import { hasAnyPermission } from "../../../lib/auth/permissions";
import { formatNumber, formatDate } from "../../../lib/i18n/format";
import { useLanguage } from "../../../lib/i18n/language-context";
import type { Language } from "../../../lib/i18n/translations";
import type { TranslationKey } from "../../../lib/i18n/translations";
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
const LOG_PERMISSIONS = ["complaint.log"];
const ESCALATE_ROLES = ["complaint.escalate"];
const CLOSE_ROLES = ["complaint.close"];

/** ComplaintStatus -> label key. Typed against the union so a new status is
 * a compile error rather than a raw token on screen. */
const STATUS_LABEL_KEY: Record<Complaint["status"], TranslationKey> = {
  LOGGED: "complaintsStatusLogged",
  ASSIGNED: "complaintsStatusAssigned",
  IN_PROGRESS: "complaintsStatusInProgress",
  ESCALATED: "complaintsStatusEscalated",
  RESOLVED: "complaintsStatusResolved",
  CLOSED: "complaintsStatusClosed",
};

function slaLabel(
  c: Complaint,
  t: (k: TranslationKey, p?: Record<string, string | number>) => string,
  language: Language,
): string {
  if (!c.sla) return t("complaintsSlaNone");
  if (c.sla.resolvedAt) return t("complaintsSlaResolved");
  // 🔴 Item 14 — this date is interpolated into a TRANSLATED sentence, so it is rendered.
  const date = formatDate(c.sla.dueAt, language);
  return c.sla.breached
    ? t("complaintsSlaBreached", { date })
    : t("complaintsSlaDue", { date });
}

/** One per-complaint text box's value, keyed by complaint id so two rows cannot share one. */
type ByComplaint = Record<string, string>;

export default function ComplaintsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();
  const canLog = hasAnyPermission(user, LOG_PERMISSIONS);
  const canEscalate = hasAnyPermission(user, ESCALATE_ROLES);
  const canClose = hasAnyPermission(user, CLOSE_ROLES);

  const [rows, setRows] = useState<Complaint[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Part 4 — the combined-duty reason, keyed by record so two rows cannot share one box.
  const [declarations, setDeclarations] = useState<Record<string, string>>({});

  const [customerId, setCustomerId] = useState("");
  const [issue, setIssue] = useState("");
  const [category, setCategory] = useState("");
  const [claimId, setClaimId] = useState("");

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

  const load = useCallback(async () => {
    try {
      setRows(await listComplaints());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'complaintsRefusalAct', 'complaint.log')
          : actionErrorText(err, t, "complaintsLoadError"),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push("/login");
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
  async function downloadAcknowledgement(id: string) {
    setActionError(null);
    try {
      const blob = await downloadComplaintAcknowledgement(id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `complaint-acknowledgement-${id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(
        actionErrorText(err, t, "complaintsAckError"),
      );
    }
  }

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, "complaintsActionError"),
      );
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
    customerId: t("complaintsCustomerIdLabel"),
    issue: t("complaintsIssueLabel"),
    category: t("complaintsCategoryLabel"),
    claimId: t("complaintsClaimPickerLabel"),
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
      });
      setCustomerId("");
      setIssue("");
      setCategory("");
      setClaimId("");
      await load();
    } catch (err) {
      logErrors.capture(err, "complaintsActionError");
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
  const valueOf = (map: ByComplaint, id: string) => map[id] ?? "";
  const put =
    (set: React.Dispatch<React.SetStateAction<ByComplaint>>, id: string) =>
    (next: string) =>
      set((prev) => ({ ...prev, [id]: next }));

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <PageHeader
        title={t("complaintsHeading")}
        description={t("complaintsIntro")}
      />

      {/* THE FORM COMES FIRST AND IT IS A CARD, which is this product's own rule (B.7 rule 1:
          a create form sits above the list it adds to) — what changed is that it now reads as
          one piece of work rather than four loose controls floating under a heading.

          FOUR `aria-label`s WERE WITHDRAWN HERE and two of them were actively WRONG, which is
          the commonest defect this pass keeps finding: an `aria-label` REPLACES the accessible
          name, so where it disagrees with the visible label the two readers are told different
          things and nobody proof-reads the invisible one. `complaintsCategoryAria` said
          «التصنيف» where the visible label says «التصنيف (اختياري)», so a screen-reader user was
          NOT told the field is optional; the issue and claim fields duplicated their own visible
          labels verbatim, which buys nothing and is one more string to drift. `Field` associates
          the visible label with its control, which is what the attribute was standing in for. */}
      {canLog ? (
        <Card title={t("complaintsLogButton")}>
          <form onSubmit={submit} style={logFormStyle}>
            <EntitySearch
              kind="customer"
              value={customerId}
              onChange={setCustomerId}
              label={t("complaintsCustomerIdLabel")}
              required
            />

            <Field
              label={t("complaintsIssueLabel")}
              required
              error={logErrors.fieldError("issue")}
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
              label={t("complaintsCategoryLabel")}
              error={logErrors.fieldError("category")}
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
              label={t("complaintsClaimPickerLabel")}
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
              <Button type="submit" loading={busy}>
                <Icon name="plus" size={14} />
                {busy ? t("complaintsSavingButton") : t("complaintsLogButton")}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {/* THE TWO ERRORS ARE KEPT APART, deliberately. An ACTION error belongs beside the thing
          that failed and a LOAD error replaces the list; collapsing them would put a failed
          button press where the register should be. */}
      {actionError ? <ErrorState title={actionError} /> : null}
      {loadError ? <ErrorState title={loadError} /> : null}

      {rows ? (
        rows.length === 0 ? (
          <EmptyState title={t("complaintsNone")} />
        ) : (
          <Card padded={false}>
            <Table>
              <thead>
                <tr>
                  <Th>{t("complaintsColCustomer")}</Th>
                  <Th>{t("complaintsColIssue")}</Th>
                  <Th>{t("complaintsColStatus")}</Th>
                  {/* WHO IS HANDLING IT. The screen could assign a complaint and then never say
                      who to — so a register a regulator reads could not answer the first question
                      anybody asks about a complaint. */}
                  <Th>{t("complaintsColAssignee")}</Th>
                  <Th>{t("complaintsColSla")}</Th>
                  <Th numeric>{t("complaintsColEscalations")}</Th>
                  <Th>{t("complaintsColAction")}</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <Tr key={c.id}>
                    {/* RULE 2 — the name, never the id. `bdi` because a legal name may be in
                        the other script from the page it is rendered on. */}
                    <Td>
                      <bdi>{c.customerName}</bdi>
                    </Td>
                    <Td>
                      <bdi>{c.issue}</bdi>
                    </Td>
                    <Td>
                      <Badge
                        tone={c.isClosed ? "success" : "neutral"}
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
                    </Td>
                    {/* THE NAME, resolved by the api through `displayNamesForUserIds` (decision 48)
                        — ⛔ never the uuid this row holds in `responsibleEmployeeUserId`. The em
                        dash covers BOTH null cases: nobody assigned yet, and a name that could not
                        be resolved. A reader cannot act on the difference between them. */}
                    <Td>
                      <bdi data-complaint-assignee={c.id}>
                        {c.responsibleEmployeeName ?? "—"}
                      </bdi>
                    </Td>
                    <Td>{slaLabel(c, t, language)}</Td>
                    {/* ZERO IS AN ANSWER — and this read `c.escalations.length || "—"`, so a
                        complaint that was never escalated rendered the SAME CELL as one whose
                        escalation count nobody knows. `0 || x` is `x` in JavaScript, which is
                        the recorded defect this product has already paid for twice (`?? ` passing
                        `false` through to React, and `0 || '—'` on an incident's affected-subject
                        estimate). *Never escalated* is a fact about a complaint, and on a
                        register a regulator reads it is the fact that matters most. */}
                    <Td numeric>{formatNumber(c.escalations.length, language)}</Td>
                    <Td>
                      {/* Owner decision 41 — fills `/audit-trail`'s workflow-history fields from
                          here, so reading this complaint's state history no longer needs a uuid
                          pasted by hand. Renders nothing without `workflow-history.read`. */}
                      <div style={stackedControlStyle}>
                        <WorkflowHistoryLink entityType="Complaint" entityId={c.id} />
                      </div>
                      {canLog ? (
                        <button
                          type="button"
                          onClick={() => void downloadAcknowledgement(c.id)}
                          style={stackedControlStyle}
                        >
                          {t("complaintsDownloadAckButton")}
                        </button>
                      ) : null}
                      {c.isClosed ? (
                        <bdi>{c.resolution ?? "—"}</bdi>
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
                          {canLog && c.status === "LOGGED" ? (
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
                                label={t("complaintsAssigneeLabel")}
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
                                      await assignComplaint(
                                        c.id,
                                        valueOf(assignee, c.id),
                                      );
                                      put(setAssignee, c.id)("");
                                    })
                                  }
                                >
                                  {t("complaintsAssignButton")}
                                </button>
                              </div>
                            </div>
                          ) : null}

                          {canLog &&
                          (c.status === "ASSIGNED" ||
                            c.status === "ESCALATED") ? (
                            <div>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void run(() => startComplaint(c.id))
                                }
                              >
                                {t("complaintsStartButton")}
                              </button>
                            </div>
                          ) : null}

                          {canLog && c.status === "IN_PROGRESS" ? (
                            <div style={actionBlockStyle}>
                              <Field label={t("complaintsActionLabel")}>
                                {(props) => (
                                  <TextInput
                                    {...props}
                                    dir="auto"
                                    value={valueOf(actionText, c.id)}
                                    onChange={(e) =>
                                      put(setActionText, c.id)(e.target.value)
                                    }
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
                                      put(setActionText, c.id)("");
                                    })
                                  }
                                >
                                  {t("complaintsAddActionButton")}
                                </button>
                              </div>
                            </div>
                          ) : null}

                          {canLog &&
                          (c.status === "IN_PROGRESS" ||
                            c.status === "ESCALATED") ? (
                            <div style={actionBlockStyle}>
                              <Field label={t("complaintsResolutionLabel")}>
                                {(props) => (
                                  <TextInput
                                    {...props}
                                    dir="auto"
                                    value={valueOf(resolution, c.id)}
                                    onChange={(e) =>
                                      put(setResolution, c.id)(e.target.value)
                                    }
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
                                      await resolveComplaint(
                                        c.id,
                                        valueOf(resolution, c.id),
                                      );
                                      put(setResolution, c.id)("");
                                    })
                                  }
                                >
                                  {t("complaintsResolveButton")}
                                </button>
                              </div>
                            </div>
                          ) : null}

                          {canEscalate && c.status === "IN_PROGRESS" ? (
                            <div style={actionBlockStyle}>
                              <Field
                                label={t("complaintsEscalationReasonLabel")}
                              >
                                {(props) => (
                                  <TextInput
                                    {...props}
                                    dir="auto"
                                    value={valueOf(escalationReason, c.id)}
                                    onChange={(e) =>
                                      put(
                                        setEscalationReason,
                                        c.id,
                                      )(e.target.value)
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
                                        reason:
                                          valueOf(escalationReason, c.id) ||
                                          undefined,
                                      });
                                      put(setEscalationReason, c.id)("");
                                    })
                                  }
                                >
                                  {t("complaintsEscalateButton")}
                                </button>
                              </div>
                            </div>
                          ) : null}

                          {canClose && c.status === "RESOLVED"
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
                                  alreadyDecided:
                                    c.closureApprovedByUserId != null,
                                });
                                const declaration = declarations[c.id] ?? "";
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
                                          busy ||
                                          (needs &&
                                            combinedDutyTooShort(declaration))
                                        }
                                        onClick={() =>
                                          void run(() =>
                                            closeComplaint(
                                              c.id,
                                              needs
                                                ? declaration.trim()
                                                : undefined,
                                            ),
                                          )
                                        }
                                      >
                                        {t("complaintsCloseButton")}
                                      </button>
                                    </div>
                                  </div>
                                );
                              })()
                            : null}
                        </div>
                      )}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Card>
        )
      ) : loadError ? null : (
        <SkeletonList rows={4} label={t("complaintsLoading")} />
      )}
    </main>
  );
}
