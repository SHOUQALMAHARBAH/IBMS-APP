'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import { useLanguage } from '../../../../lib/i18n/language-context';
import {
  loadIndependently,
  namedFailures,
} from '../../../../lib/load-independently';
import { hasPermission } from '../../../../lib/auth/permissions';
import {
  createBranch,
  createDepartment,
  deactivateBranch,
  deactivateDepartment,
  listBranchesIncludingRetired,
  listDepartmentsIncludingRetired,
  reactivateBranch,
  reactivateDepartment,
  renameBranch,
  renameDepartment,
  type OrgUnit,
} from '../../../../lib/admin/user-admin-api';
import {
  Badge,
  Button,
  ConfirmButton,
  ErrorState,
  Field,
  PageHeader,
  SidePanel,
  Table,
  Td,
  Th,
  Tr,
  Form,
} from '../../../../components/ui';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { SettingsPage } from '../../../../components/templates';
import {
  buttonStyle,
  errorStyle,
  inputStyle,
  successStyle,
} from '../../../../components/auth/auth-form.styles';
import {
  orgUnitRenameFieldsStyle,
} from '../../../../components/admin/admin.styles';
import { permissionRefusalAnyOf } from '../../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { orgUnitDisplayName } from '../../../../lib/i18n/names';

/**
 * Departments and branches — the smallest thing that makes the person form honest.
 *
 * ## Why this screen exists at all
 *
 * `ProvisionUserDto` REQUIRES `departmentId` and `branchId`, and until now nothing in the product
 * could create either. The users screen offered two empty dropdowns, submitted two empty strings,
 * and the API answered 400 — which reached the owner as "the create button is broken". A screen that
 * asks for a value whose source was never built is the defect; this is the source.
 *
 * ## What this is NOT
 *
 * Named units, office-scoped. No hierarchy, no parent/child, no manager, no cost centre, no
 * per-branch licence, and nothing in the system reads a department or branch to make an
 * authorization decision — there is a test asserting that last part, so "minimal" cannot quietly
 * become org structure. The full Phase 4 org model is still Phase 4.
 *
 * ## The four actions
 *
 * These two entities are the pilot for the owner's scheme: view / create / edit / delete as four
 * separate permissions, so a role can be given view without edit. This screen renders each control
 * only for the code that gates it — a person with `department.read` alone sees the list and no
 * buttons, which is the scheme visible rather than merely implemented.
 */
export default function OrgUnitsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();

  const [departments, setDepartments] = useState<OrgUnit[] | null>(null);
  const [branches, setBranches] = useState<OrgUnit[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /* ⚠️ TYPED AS THE KIND, not `string`: the open tab IS which unit kind is being
     administered, and `renderCreateForm` reads it to pick a draft — so a third value
     here should be a compile error rather than a silent fall-through to branches. */
  const [tab, setTab] = useState<'department' | 'branch'>('department');
  const [panelOpen, setPanelOpen] = useState(false);

  const [newDept, setNewDept] = useState({ name: '', nameAr: '' });
  const [newBranch, setNewBranch] = useState({ name: '', nameAr: '' });
  /*
   * Per-row edit state, keyed by id. Shared state here would show one row's draft in every row —
   * the defect the users screen has with its grant dropdown.
   *
   * BOTH NAMES, 2026-11-07. It was a bare `string` — the English name alone — so the Arabic name
   * of a department or branch could not be corrected from anywhere in this system. Creation has
   * REQUIRED `nameAr` since 2026-10-28, which means every office has one and none could fix a
   * typo in it. The server never needed changing: `RenameOrgUnitDto` has accepted `nameAr` alone
   * all along, and its own comment names this control as the remedy for exactly this case. Only
   * the screen was missing the field.
   */
  const [editing, setEditing] = useState<
    Record<string, { name: string; nameAr: string }>
  >({});

  const canReadDept = hasPermission(user, 'department.read');
  const canCreateDept = hasPermission(user, 'department.create');
  const canUpdateDept = hasPermission(user, 'department.update');
  const canRetireDept = hasPermission(user, 'department.deactivate');
  const canReadBranch = hasPermission(user, 'branch.read');
  const canCreateBranch = hasPermission(user, 'branch.create');
  const canUpdateBranch = hasPermission(user, 'branch.update');
  const canRetireBranch = hasPermission(user, 'branch.deactivate');

  /*
   * ITEM 8 — the two halves of this screen are independent and were loaded as if they were not.
   *
   * `Promise.all` plus `setDepartments(null)` meant a refused BRANCH read blanked the department
   * table as well, under one sentence naming neither. This screen already understood the principle
   * one layer up — `noAccess = !canReadDept && !canReadBranch` renders the half the reader holds —
   * and the loader then threw that away on a refusal.
   *
   * `null` is reserved for "did not arrive", which is what the tables below already read it as, so
   * a failed half stays `null` and the other half renders.
   */
  const load = useCallback(async () => {
    const { values, failures } = await loadIndependently([
      /*
       * 🔴 THE RETIRED UNITS ARE ASKED FOR — OWNER MESSAGE 79, AND WITHOUT THIS THERE IS NOTHING
       * TO PUT A BUTTON ON.
       *
       * Both plain reads default to live-only, so a retired department vanished from the ONE
       * screen that could bring it back and the only way back was a hand-written UPDATE. The api
       * said so in its own words when the reactivate route shipped — «a retired unit vanished from
       * the only screen that could show it» — and `user-admin-api.ts` then declared the two
       * client helpers dead «until the design batch adds the control». This is that control.
       *
       * ⛔ `listDepartments`/`listBranches` ARE NOT WIDENED. Their own comment says why: the
       * provisioning form and `/settings/users` call them, and a retired unit must never be
       * OFFERED. This screen administers the register rather than picking from it, which is the
       * one place the two sets legitimately differ — and `includeRetired` is gated on the same
       * `.read` code, so no reader sees anything their code does not already admit.
       */
      ...(canReadDept
        ? [
            {
              key: 'departments',
              label: t('commonListDepartments'),
              load: listDepartmentsIncludingRetired,
            },
          ]
        : []),
      ...(canReadBranch
        ? [
            {
              key: 'branches',
              label: t('commonListBranches'),
              load: listBranchesIncludingRetired,
            },
          ]
        : []),
    ]);
    setDepartments(canReadDept ? ((values.departments as OrgUnit[]) ?? null) : []);
    setBranches(canReadBranch ? ((values.branches as OrgUnit[]) ?? null) : []);
    setLoadError(
      /*
       * OWNER DECISION 172 — the api's own message no longer joins this sentence.
       *
       * It read «{commonListsMissing} {which lists} — {the first failure's English}». The screen's
       * own half already names WHICH lists failed, which is the actionable part; what is dropped is
       * the first failure's English prose. ⚠️ So the `ApiError` branch and the plain branch now
       * produce the same text, and the branch is gone rather than left as two identical arms.
       */
      failures.length === 0
        ? null
        : `${t('commonListsMissing')} ${namedFailures(failures)}`,
    );
  }, [canReadDept, canReadBranch, t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  // The async IIFE is the house pattern, and it is what the cascading-render lint rule wants:
  // everything this effect does settles on a promise before any state is set.
  useEffect(() => {
    if (!user || (!canReadDept && !canReadBranch)) return;
    void (async () => {
      await load();
    })();
  }, [user, canReadDept, canReadBranch, load]);

  async function run(work: () => Promise<unknown>, done: string) {
    setBusy(true);
    setActionError(null);
    setMessage(null);
    try {
      await work();
      setMessage(done);
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'orgUnitLoadError'),
      );
    } finally {
      setBusy(false);
    }
  }

  function onCreate(kind: 'department' | 'branch') {
    return (e: FormEvent) => {
      e.preventDefault();
      const draft = kind === 'department' ? newDept : newBranch;
      /*
       * THE ARABIC NAME, 2026-10-28. It used to be omitted when blank, which left a unit with no
       * Arabic name on an Arabic-first platform — it then rendered as its Latin name to a reader
       * who does not read it. Guarded here as well as by the input's `required`, because a screen
       * must not send a request it already knows the api will refuse.
       *
       * 🔴 AND THE ENGLISH NAME IS OPTIONAL SINCE 2026-12-05 — owner decision 151/3, closure B
       * item 12: «القسم وفرع المكتب: العربي إجباري والإنجليزي اختياري». It had `|| !draft.name
       * .trim()` beside the Arabic, so BOTH were mandatory and her sentence was satisfied in
       * neither half.
       *
       * ⛔ OMITTED rather than sent as `''`. `CreateOrgUnitDto.name` is `@Length(1, 100)` behind
       * `@IsOptional()`, so an empty string is a 400 and `undefined` is the absence she ruled for;
       * `Branch.name`/`Department.name` lost NOT NULL in `20270104100000` to hold it.
       */
      if (!draft.nameAr.trim()) return;
      const english = draft.name.trim();
      const payload = {
        name: english === '' ? undefined : english,
        nameAr: draft.nameAr.trim(),
      };
      void run(async () => {
        if (kind === 'department') {
          await createDepartment(payload);
          setNewDept({ name: '', nameAr: '' });
        } else {
          await createBranch(payload);
          setNewBranch({ name: '', nameAr: '' });
        }
      }, t('orgUnitCreated'));
    };
  }

  if (isLoading || !user) return null;

  const noAccess = !canReadDept && !canReadBranch;

  /**
   * THE CREATE FORM FOR ONE KIND — it used to sit INSIDE each column, above that
   * column's list. Owner decision 195 ruling 2 puts the data first and the create form
   * behind a button at the top edge, so it lives in the screen's own `SidePanel` now.
   *
   * ⚠️ ONE FUNCTION FOR BOTH KINDS, because the two forms were byte-for-byte identical
   * apart from the kind they post — which is why `onCreate` already took the kind as an
   * argument. A second copy here would be two homes for one form.
   *
   * ⛔ The `data-` hooks keep their names: they are what `org-units.spec.ts` addresses.
   */
  function renderCreateForm(kind: 'department' | 'branch') {
    /* ⚠️ THE DRAFT IS RESOLVED FROM THE KIND, not passed in. The two forms were identical
       apart from which draft they read, and `renderColumn` used to take the pair as two
       arguments — which is how one function serving both ends up with a signature nobody can
       read. One place decides. */
    const draft = kind === 'department' ? newDept : newBranch;
    const setDraft = kind === 'department' ? setNewDept : setNewBranch;
    return (
      /*
       * 🔴 WALK 2 ROW 51's SECOND HALF — «والضغط على «إضافة» والخانات فارغة لا يقول شيئاً».
       *
       * ⚠️ THE CAUSE IS TWO MISSING ATTRIBUTES AND AN EMPTY MAP, and it is the exact failure
       * `form-errors.ts` warns about: `nativeFieldErrors` iterates the form's elements and skips
       * any control with no `name` (`if (!el.name || el.disabled) continue`). Neither input had
       * one. ⟶ `Form` collected ZERO sentences from a form it had correctly found invalid, the
       * summary line's two-field threshold was never met, and `noValidate` had already taken the
       * browser's own bubble away. **A submit button that does nothing and says nothing** —
       * «worse than the defect», in that file's own words.
       *
       * ⟶ A `name` on each control, the labels map filled from the same keys the `<label>`s draw,
       *   and `Field` so the sentence lands UNDER the box it is about rather than in `Form`'s
       *   leftover note.
       *
       * ⛔ The `data-` hooks keep their names: they are what `org-units.spec.ts` addresses these
       * inputs by.
       */
      <Form
        labels={{
          nameAr: t('orgUnitNameAr'),
          name: t('orgUnitNameEn'),
        }}
        onValidSubmit={onCreate(kind)}>
        {/*
          🔴 ARABIC FIRST AND `required`; ENGLISH SECOND AND NOT — owner decision 151/3,
          closure B item 12. The two were the other way round, with `required` on BOTH.
        */}
        <Field name="nameAr" label={t('orgUnitNameAr')} required>
          {(fieldProps) => (
            <input
              {...fieldProps}
              name="nameAr"
              value={draft.nameAr}
              onChange={(e) => setDraft({ ...draft, nameAr: e.target.value })}
              required
              style={inputStyle}
              data-new-name-ar={kind}
            />
          )}
        </Field>
        <Field name="name" label={t('orgUnitNameEn')}>
          {(fieldProps) => (
            <input
              {...fieldProps}
              name="name"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              style={inputStyle}
              data-new-name={kind}
            />
          )}
        </Field>
        <button
          type="submit"
          disabled={busy}
          style={buttonStyle}
          data-create={kind}
        >
          {t('orgUnitCreateButton')}
        </button>
      </Form>
    );
  }

  /**
   * ONE COLUMN'S LIST — the form that used to sit above it is in the screen's own side panel now.
   *
   * ⚠️ AND ITS `<h2>` IS GONE: the tab strip names each kind, so a heading repeating its own tab
   * label is decision 153 ruling 1's two copies in one viewport — the same call
   * `/retention-disposal` records for its six panels.
   */
  function renderColumn(
    kind: 'department' | 'branch',
    units: OrgUnit[] | null,
    can: { read: boolean; create: boolean; update: boolean; retire: boolean },
  ) {
    if (!can.read) return null;
    return (
      <div data-org-unit-kind={kind}>
        {units === null ? <p role="status">{t('commonLoading')}</p> : null}
        {units !== null && units.length === 0 ? (
          <p role="status" data-empty={kind}>
            {t('orgUnitNone')}
          </p>
        ) : null}

        {/*
          🔴 A LIST, NOT A STACK OF BARE ROWS — OWNER DECISION 199 RULING 2, ITEM 14: «one bare
          row with two buttons; make it a list».

          Each unit was a flex `<div>` with a top border, so the register had no column headings,
          no alignment between a name and the controls beside it, and nothing a screen reader could
          announce as a table. ⟶ `Table`: the name in its own column, the acts in theirs.

          ⛔ The row's own hook stays on the `<Tr>`: three specs find a unit by `data-org-unit`,
          and a re-layout must not move what a test addresses.
        */}
        <Table>
          <thead>
            <Tr>
              <Th>{t('orgUnitNameAr')}</Th>
              <Th>{t('usrAction')}</Th>
            </Tr>
          </thead>
          <tbody>
        {(units ?? []).map((u) => {
          const draft = editing[u.id];
          return (
            <Tr key={u.id} data-org-unit={u.id}>
              <Td>
              {draft === undefined ? (
                <span>
                  <bdi>{orgUnitDisplayName(u, language) ?? t('commonNameNotResolved')}</bdi>
                  {/*
                    ⚠️ THE MARK IS BESIDE THE NAME, NOT IN A THIRD COLUMN. The register has two
                    columns and decision 199 item 17's ceiling is a screen and a half; a status
                    column would be one word on every live row to carry a word on the few retired
                    ones. ⛔ And it is not a colour alone: «معطّل» is the word, so the fact
                    survives a reader who cannot tell the tones apart.
                  */}
                  {u.retiredAt !== null ? (
                    <>
                      {' '}
                      <Badge tone="neutral" data-org-unit-retired={u.id}>
                        {t('orgUnitRetiredBadge')}
                      </Badge>
                    </>
                  ) : null}
                </span>
              ) : (
                <span style={orgUnitRenameFieldsStyle}>
                  <input
                    value={draft.name}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        [u.id]: { ...draft, name: e.target.value },
                      })
                    }
                    style={inputStyle}
                    data-rename-input={u.id}
                    aria-label={t('orgUnitNameEn')}
                  />
                  <input
                    value={draft.nameAr}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        [u.id]: { ...draft, nameAr: e.target.value },
                      })
                    }
                    style={inputStyle}
                    data-rename-input-ar={u.id}
                    aria-label={t('orgUnitNameAr')}
                  />
                </span>
              )}

              </Td>
              <Td>
              {can.update && draft === undefined ? (
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      ...editing,
                      // `?? ''` rather than `?? u.name`: a row with no Arabic name must open an
                      // EMPTY Arabic field, never one pre-filled with the Latin name, which a
                      // person would reasonably save as though it were the Arabic one.
                      // `name` takes `?? ''` for the same reason, one column over: it is
                      // nullable since decision 151/3, and the rename field is a text input
                      // whose value cannot be null.
                      [u.id]: { name: u.name ?? '', nameAr: u.nameAr ?? '' },
                    })
                  }
                  data-rename={u.id}
                >
                  {t('orgUnitRename')}
                </button>
              ) : null}

              {can.update && draft !== undefined ? (
                <Button
                  type="button"
                  disabled={
                    busy ||
                    (draft.name.trim().length === 0 &&
                      draft.nameAr.trim().length === 0)
                  }
                  /* 🔴 WALK 2 ROW 14 — see `orgUnitRenameNeedsAName` for why this one keeps its
                     `disabled` and says why rather than becoming a `required`. */
                  disabledReason={
                    draft.name.trim().length === 0 &&
                    draft.nameAr.trim().length === 0
                      ? t('orgUnitRenameNeedsAName')
                      : undefined
                  }
                  data-save-rename={u.id}
                  onClick={() =>
                    void run(async () => {
                      /*
                       * A DIFF, not the whole form — each half is sent only when it carries a
                       * value. `RenameOrgUnitDto` validates every field it RECEIVES
                       * (`@IsOptional()` + `@Length(1, 100)`), so posting a blank one is a 400
                       * naming a field the person may never have touched; that is the insurer
                       * panel's recorded defect, and the 11 of 14 live branches db-test holds
                       * with no Arabic name at all are exactly the rows that would hit it.
                       * The service refuses a both-blank body itself, so the two agree.
                       *
                       * The cost, stated rather than hidden: a cleared field reads as
                       * UNCHANGED, so this control can set and change an Arabic name and cannot
                       * REMOVE one. No value the DTO accepts means "remove this", and inventing
                       * a sentinel is an api decision rather than a screen's.
                       */
                      const payload = {
                        ...(draft.name.trim()
                          ? { name: draft.name.trim() }
                          : {}),
                        ...(draft.nameAr.trim()
                          ? { nameAr: draft.nameAr.trim() }
                          : {}),
                      };
                      if (kind === 'department')
                        await renameDepartment(u.id, payload);
                      else await renameBranch(u.id, payload);
                      const next = { ...editing };
                      delete next[u.id];
                      setEditing(next);
                    }, t('orgUnitRenamed'))
                  }
                >
                  {t('commonSave')}
                </Button>
              ) : null}

              {can.retire && u.retiredAt === null ? (
                /* OWNER MESSAGE 65 §2 — retiring a branch or a department takes it out of
                   every picker in the office. ⚠️ `data-retire` is KEPT on the trigger: an e2e
                   finds the control by it, and a dialog in front must not move the hook. */
                <ConfirmButton
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  data-retire={u.id}
                  onConfirm={() =>
                    run(async () => {
                      if (kind === 'department') await deactivateDepartment(u.id);
                      else await deactivateBranch(u.id);
                    }, t('orgUnitRetired'))
                  }
                  triggerLabel={t('orgUnitRetire')}
                  confirmLabel={t('orgUnitRetire')}
                  cancelLabel={t('commonCancel')}
                  heading={t('commonConfirmHeading')}
                  body={u.name}
                  /*
                   * 🔴 «لا يمكن التراجع عن هذا الإجراء.» IS GONE, AND REMOVING IT IS HALF OF THIS
                   * REPAIR. The dialog told the reader the act could not be undone; the api has
                   * carried `POST /:id/reactivate` since that route shipped, and the control
                   * beside this one now exercises it. ⛔ A warning that is false is worse than no
                   * warning: it is the reason an office would hand-write an UPDATE instead of
                   * pressing the button two pixels away.
                   */
                  testId="org-unit-retire"
                />
              ) : null}

              {can.retire && u.retiredAt !== null ? (
                /*
                 * 🔴 OWNER MESSAGE 79 — THE WAY BACK. On `<kind>.deactivate`, which is the api's
                 * own grain and its own stated reason: «retiring and un-retiring are one
                 * capability, and a separate code would let an office grant the power to retire a
                 * unit without the power to undo it». ⛔ So no permission is granted anywhere and
                 * no new code exists — a reader who could retire this row can bring it back.
                 *
                 * ⚠️ AND IT IS NOT BEHIND A CONFIRMATION. `ConfirmButton` stands in front of a
                 * loss; this act RESTORES a unit to the pickers and is itself undone by the
                 * control it replaces.
                 */
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  data-reactivate={u.id}
                  onClick={() =>
                    void run(async () => {
                      if (kind === 'department') await reactivateDepartment(u.id);
                      else await reactivateBranch(u.id);
                    }, t('orgUnitReactivated'))
                  }
                >
                  {t('orgUnitReactivate')}
                </Button>
              ) : null}
              </Td>
            </Tr>
          );
        })}
          </tbody>
        </Table>
      </div>
    );
  }

  /*
   * THE TWO PANES, EACH GATED ON ITS OWN READ CODE.
   *
   * ⚠️ BUILT FROM THE READER'S PERMISSIONS RATHER THAN FILTERED AFTERWARDS, so a reader holding
   * one code sees ONE tab rather than two with one refusing — decision 170's rule. A reader with
   * neither gets the refusal sentence below and no strip at all, which is why `tabs` can be empty
   * here and the `SettingsPage` is not rendered in that case.
   */
  const tabs = [
    ...(canReadDept
      ? [
          {
            key: 'department',
            label: t('orgUnitDepartments'),
            count: departments?.length ?? null,
          },
        ]
      : []),
    ...(canReadBranch
      ? [
          {
            key: 'branch',
            label: t('orgUnitBranches'),
            count: branches?.length ?? null,
          },
        ]
      : []),
  ];
  /* ⚠️ ANNOTATED, because `SettingsTab`'s own identifier field is a `string` while every reader
     of this value wants the KIND — `renderCreateForm` picks a draft from it. The one cast sits on
     the line that crosses the primitive's boundary rather than at each of the four call sites. */
  const activeTab: 'department' | 'branch' | undefined = tabs.some(
    (item) => item.key === tab,
  )
    ? tab
    : (tabs[0]?.key as 'department' | 'branch' | undefined);

  /*
   * ⚠️ THE CREATE CONTROL'S LABEL FOLLOWS THE OPEN TAB — the `/operational-pi-risk` precedent.
   * `SettingsPage` has no panel of its own, so the page renders `SidePanel` and the button names
   * the thing the open tab lists. ⛔ Not two buttons in one header, one of which would create
   * something the open tab does not show.
   *
   * ⛔ And it is gated on the CREATE code for the open kind, not on either — so a reader who may
   * read branches and create departments is offered the control on one tab and not the other.
   */
  const canCreateOpen =
    activeTab === 'department' ? canCreateDept : canCreateBranch;
  const createLabel =
    activeTab === 'department'
      ? t('orgUnitAddDepartment')
      : t('orgUnitAddBranch');

  return (
    <main style={pageStackStyle}>
      {/*
        * ⚠️ THE REFUSAL BRANCH KEEPS ITS OWN `PageHeader`, deliberately — the `/rfqs` precedent.
        *
        * A reader holding NEITHER read code has no tab, so `SettingsPage` is not rendered at all;
        * without this they would read a refusal sentence under no title and have no way to tell
        * which screen refused them. 🔴 My first version dropped it, and `org-units.spec.ts`
        * caught it by asserting the level-1 heading.
        *
        * ⛔ And `SettingsPage` is NOT rendered with an empty tab list instead: that would draw an
        * empty strip over a sentence saying they may not read either register.
        */}
      {noAccess ? (
        <>
          <PageHeader title={t('orgUnitHeading')} />
          <p role="status" style={errorStyle}>
            {permissionRefusalAnyOf(t, 'orgUnitRefusalAct', ['department.read', 'branch.read'])}
          </p>
        </>
      ) : null}
      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}
      {/* 🔴 WALK 2 ROW 19 — ONE REFUSAL, IN ONE PLACE. While the panel is open the
          sentence is INSIDE it (see its `error` prop) and this copy stands down: the page
          is behind the scrim, and two copies also make every locator naming it ambiguous. */}
      {actionError && !panelOpen ? (
        <p style={errorStyle}>{actionError}</p>
      ) : null}
      {message ? (
        <p role="status" style={successStyle}>
          {message}
        </p>
      ) : null}

      {/*
        * `SettingsPage` — owner decision 195 ruling 1.
        *
        * ## 🔴 TWO COLUMNS SIDE BY SIDE BECAME TWO TABS
        *
        * `orgUnitGridStyle` put departments and branches next to each other, each with its own
        * `<h2>`, its own create form ABOVE its own list, and its own four permission reads. On a
        * phone that is two narrow columns of forms; on a desktop it is two subjects competing for
        * one viewport while an administrator is only ever working on one of them.
        *
        * ⛔ AND THE TABS ARE GATED INDIVIDUALLY, which is the whole risk of a merge: an any-of
        * gate would show a reader holding ONE code two tabs, one of them empty beneath its own
        * gate (170).
        */}
      {activeTab !== undefined ? (
        <SettingsPage
          title={t('orgUnitHeading')}
          description={t('orgUnitIntro')}
          createAction={
            canCreateOpen ? (
              <Button
                onClick={() => setPanelOpen(true)}
                data-testid="org-unit-new"
              >
                {createLabel}
              </Button>
            ) : null
          }
          tabs={tabs}
          activeTab={activeTab}
          onSelectTab={(next) => setTab(next as 'department' | 'branch')}
          tabStripLabel={t('orgUnitHeading')}
        >
          {activeTab === 'department'
            ? renderColumn('department', departments, {
                read: canReadDept,
                create: canCreateDept,
                update: canUpdateDept,
                retire: canRetireDept,
              })
            : renderColumn('branch', branches, {
                read: canReadBranch,
                create: canCreateBranch,
                update: canUpdateBranch,
                retire: canRetireBranch,
              })}
        </SettingsPage>
      ) : null}

      {/*
        * THE CREATE FORM, IN THE SCREEN'S OWN PANEL — owner decision 195 ruling 2: the data comes
        * first and the create form opens from a button at the top edge.
        *
        * ⚠️ ONE FORM FOR BOTH KINDS, keyed on the open tab. The two were byte-for-byte identical
        * apart from the kind they post, which is why `onCreate` already took the kind as an
        * argument — so a second copy here would be two homes for one form.
        */}
      <SidePanel
        open={panelOpen && activeTab !== undefined && canCreateOpen}
        heading={createLabel}
        /* 🔴 WALK 2 ROW 19 — the refusal is INSIDE the panel that raised it: a panel
           dims the page behind it, so a sentence rendered out there is unreadable. */
        error={actionError}
        closeLabel={t('commonClose')}
        onClose={() => setPanelOpen(false)}
        testId="org-unit-panel"
      >
        {activeTab !== undefined ? renderCreateForm(activeTab) : null}
      </SidePanel>
    </main>
  );
}
