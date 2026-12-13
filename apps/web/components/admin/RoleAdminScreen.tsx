'use client';

import { errorStyle } from '../auth/auth-form.styles';
import {
  Card,
  ErrorState,
  Table,
  Td,
  Th,
  Toast,
  Tr,
} from '../ui';
import {
  type CSSProperties,
  type FormEvent,
  useCallback,
  useEffect,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../lib/auth/auth-context';
import { useLanguage } from '../../lib/i18n/language-context';
import { SidePanel } from '../ui';
import { hasPermission } from '../../lib/auth/permissions';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { ApiError } from '../../lib/auth/api-client';
import { PermissionMatrix } from '../admin/PermissionMatrix';
import { ScreenGrants } from '../admin/ScreenGrants';
import { permissionDisplayName } from '../../lib/admin/permission-names';
import { dutyRowName } from '../../lib/admin/duty-segregation-rows';
import {
  createMatrixStyle,
  generatedNameStyle,
  matrixNameStyle,
} from '../admin/admin.styles';
import {
  machineNameProblem,
  toMachineName,
} from '../../lib/admin/role-name';
import { stepUp } from '../../lib/auth/auth-api';
import {
  createRole,
  deleteRole,
  getRoleWithGrants,
  listPermissionCatalogue,
  dismissNewPermissionMark,
  listRolesForAdmin,
  setRolePermissions,
  setRoleScope,
  setRoleSecurityAttributes,
  setRoleStatus,
  updateRole,
  violatesSegregationPair,
  type PermissionCatalogueEntry,
  type RoleAdminEntry,
  type RoleWithGrants,
} from '../../lib/admin/role-admin-api';
import {
  listDutySegregationReadiness,
  type DutySegregationReadiness,
} from '../../lib/admin/role-admin-api';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import {
  listInsuranceLines,
  type InsuranceLine,
} from '../../lib/insurer/insurance-line-api';
import { grantsWithNoNavRoute } from '../../lib/admin/grant-reachability';
import { actionErrorText } from '../../lib/i18n/action-error';

/** Worst first: the row that says nobody can complete an operation is why the list exists. */
const STATUS_ORDER: Record<DutySegregationReadiness['status'], number> = {
  NOBODY: 0,
  SINGLE_HOLDER: 1,
  READY: 2,
};

/** The keys `ENUM_LABEL.RoleName` actually has — the legacy names. A role an
 *  office defines is deliberately NOT one of these. */
type LegacyRoleName = keyof typeof ENUM_LABEL.RoleName;

const sectionStyle: CSSProperties = { margin: '1.75rem 0' };
const formStyle: CSSProperties = {
  margin: '1rem 0',
  display: 'grid',
  gap: 'var(--space-2)',
  maxWidth: '30rem',
};
const labelStyle: CSSProperties = { display: 'grid', gap: 'var(--space-1)' };
const badgeStyle: CSSProperties = {
  display: 'inline-block',
  padding: '0.1rem 0.4rem',
  borderRadius: '0.25rem',
  border: '1px solid var(--border-default)',
  fontSize: '0.8rem',
  marginInlineStart: '0.4rem',
};
const warningStyle: CSSProperties = {
  border: '1px solid var(--border-default)',
  borderInlineStartWidth: '4px',
  padding: '0.6rem 0.75rem',
  margin: '0.75rem 0',
  maxWidth: '48rem',
};
const codeRowStyle: CSSProperties = {
  display: 'flex',
  gap: '0.5rem',
  alignItems: 'baseline',
  padding: '0.2rem 0',
};

/**
 * Office-scoped custom RBAC, PHASE 3 — the screen the whole rework exists for.
 *
 * Phases 1 and 2 removed every reason a role an office defines would behave
 * differently from a seeded one: no authorization decision reads a role name, the
 * two MFA controls are columns that default to strict, cross-owner visibility is
 * seven permissions, and the last-administrator guard keys on a capability under
 * an advisory lock. What was missing was the screen to create one.
 *
 * Two permissions, and the split matters. `role.read` renders everything here;
 * the role write codes are what turn the controls on. A caller with only the first sees
 * the catalogue and no buttons, which is why the prep step separated those names
 * before this screen was written.
 */
/*
 * ONE OF THE THREE PANELS OF `/settings/roles` — owner message 70 §5: «merge users + roles +
 * duty segregation on ONE page».
 *
 * ⚠️ IT MOVED HERE UNCHANGED, AND THAT IS THE POINT. This was a page of its own; what the merge
 * changed is that it no longer draws its own `<main>` or its own `PageHeader` — the merged screen
 * draws one of each, and this panel's old title is now its TAB LABEL, which is the nav's own word
 * for it. ⛔ Nothing about what it DOES moved: the same reads, the same permission checks and the
 * same refusals, which is what `AccessAdministration` relies on to gate per tab.
 *
 * ⚠️ AND ITS INTRO PARAGRAPH STAYED. A tab strip over the three subjects already names them, so a
 * second heading inside the panel would be decision 153 ruling 1's two copies — but the intro says
 * something the label does not, and that is exactly the test `Card`'s own rule applies.
 */
export function RoleAdminScreen({
  creating = false,
  onCloseCreate,
}: {
  /*
   * 🔴 THE CREATE CONTROL LIVES IN THE PAGE HEADER — owner decision 199 ruling 2, item 8. The
   * flag comes from `AccessAdministration` because `SettingsPage.createAction` renders in the
   * shared head, and the head belongs to the page that knows which tab is open.
   */
  creating?: boolean;
  onCloseCreate?: () => void;
} = {}) {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();
  const isArabic = language === 'AR';
  const canRead = hasPermission(user, 'role.read');
  // The umbrella became three codes, and this screen is where that has to be visible: an office can
  // now give someone the ability to define roles without the ability to retire them, or to adjust what
  // an existing role grants without being able to add new ones. Each control asks for its own.
  const canCreate = hasPermission(user, 'role.create');
  /** Part 5: the operations that need two people, and whether this office has them. */
  const [readiness, setReadiness] = useState<DutySegregationReadiness[] | null>(
    null,
  );
  const [readinessError, setReadinessError] = useState<string | null>(null);
  const canUpdate = hasPermission(user, 'role.update');
  const canRetire = hasPermission(user, 'role.deactivate');
  /** The actions column exists if ANY row action does. */
  const canActOnRow = canUpdate || canRetire;
  const canReadCatalogue = hasPermission(user, 'permission.read');

  const [roles, setRoles] = useState<RoleAdminEntry[] | null>(null);
  const [catalogue, setCatalogue] = useState<PermissionCatalogueEntry[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  /*
   * OWNER DECISION 164 RULING 1 — the role-created confirmation, as a self-dismissing toast.
   *
   * ⚠️ SEPARATE STATE FROM `savedMessage`, deliberately. `savedMessage` is the inline line under
   * the form that STAYS until the next act replaces it, and three other acts on this screen write
   * it (`roleDeleted`, `roleMatrixSaved`, `roleNamesSaved`). Her ruling is about ONE act and asks
   * for something that disappears by itself; routing it through the shared line would either make
   * the other three vanish too or leave this one on screen, and neither is what she ruled.
   *
   * ⛔ And the two are never both set for one act — see `onCreate`.
   *
   * `toastToken` restarts the dismissal clock when the SAME sentence is shown twice, which is what
   * two roles created in a row do. See `Toast`.
   */
  const [toast, setToast] = useState<string | null>(null);
  const [toastToken, setToastToken] = useState(0);

  // The role whose matrix is open, with the grants it currently holds.
  const [editing, setEditing] = useState<RoleWithGrants | null>(null);
  /** The grant set being chosen for a role that does not exist yet. */
  const [newCodes, setNewCodes] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState<RoleAdminEntry | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [description, setDescription] = useState('');
  const [mfaAlways, setMfaAlways] = useState(true);
  /** Module 0 item (h). '' is the UNRESTRICTED option — see the save handler for why that matters. */
  const [scopeCategory, setScopeCategory] = useState<'' | 'GENERAL' | 'LIFE'>(
    '',
  );
  const [scopeLineIds, setScopeLineIds] = useState<string[]>([]);
  const [lines, setLines] = useState<InsuranceLine[]>([]);
  const [hardwareToken, setHardwareToken] = useState(true);

  // Create form.
  const [newNameEn, setNewNameEn] = useState('');
  // Derived on every keystroke so the permanent identifier is visible before it is written, and so
  // the refusal appears while there is still something to fix.
  const generatedName = toMachineName(newNameEn);
  const nameProblem = machineNameProblem(newNameEn);
  const [newNameAr, setNewNameAr] = useState('');
  const [newDescription, setNewDescription] = useState('');

  /**
   * The step-up challenge, held as pending work rather than run inline.
   *
   * Only ONE operation needs it — the two MFA security attributes — because only
   * that one can WEAKEN a control. The endpoint carries `@RequireStepUp()` and is
   * its first consumer anywhere in the app, so this is also the first screen that
   * has had to satisfy that gate.
   */
  const [stepUpPending, setStepUpPending] = useState<
    null | (() => Promise<void>)
  >(null);
  const [stepUpPassword, setStepUpPassword] = useState('');
  const [stepUpCode, setStepUpCode] = useState('');

  /**
   * How a role is named on screen — the same ordering `settings/users` uses.
   *
   * The legacy roles keep their translated labels: that is real Arabic copy the
   * office did not write. A role an office DEFINES has no translation key and
   * never will, so it falls back to the bilingual display names stored on the
   * role itself, and finally to the machine name.
   */
  const roleLabel = (role: {
    name: string;
    nameEn: string;
    nameAr: string;
  }): string => {
    const key = ENUM_LABEL.RoleName[role.name as LegacyRoleName];
    if (key) return t(key);
    return (isArabic ? role.nameAr : role.nameEn) || role.name;
  };

  const load = useCallback(async () => {
    try {
      const rows = await listRolesForAdmin();
      setRoles(rows);
      setLoadError(null);
    } catch (err) {
      setRoles(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'roleRefusalAct', 'role.read')
          : actionErrorText(err, t, 'roleCouldNotLoad'),
      );
    }
  }, [t]);

  /**
   * Delete a role. The confirmation is a step, not a gate: it exists because the act is one-way, and
   * it explains the two consequences the owner explicitly accepted — the role is withdrawn from
   * everyone with no reassignment, and a user left with nothing keeps nothing.
   */
  const onDelete = useCallback(
    async (role: RoleAdminEntry) => {
      setBusy(true);
      setActionError(null);
      try {
        await deleteRole(role.id);
        setDeleting(null);
        // Close the matrix if it was open on the role that no longer exists.
        setEditing((current) =>
          current && current.id === role.id ? null : current,
        );
        setSavedMessage(t('roleDeleted'));
        await load();
      } catch (err) {
        setActionError(
          actionErrorText(err, t, 'roleCouldNotLoad'),
        );
      } finally {
        setBusy(false);
      }
    },
    [t, load],
  );

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  /*
   * MODULE 0 ITEM (h) — the line catalogue the scope section ticks.
   *
   * Its OWN effect, and written at the same time as the state it fills: item (e) shipped a section
   * that rendered nothing at all because the loader was never added to the mount effect — the api,
   * the client and the markup were all correct, and nothing type-checks "is this loader called".
   * Only the Playwright tests could catch it, and did.
   *
   * A failure here empties the branch list and nothing else: the type select still works, so a role
   * can still be scoped to every branch within a type, which is the common case.
   */
  useEffect(() => {
    if (!user || !canRead) return;
    void (async () => {
      try {
        setLines(await listInsuranceLines());
      } catch {
        setLines([]);
      }
    })();
  }, [user, canRead]);

  // The readiness list. Its own effect and its own error line: a failure here must not blank the role
  // catalogue beside it, which is what this screen is actually for.
  useEffect(() => {
    if (!user || !canRead) return;
    void (async () => {
      try {
        setReadiness(await listDutySegregationReadiness());
        setReadinessError(null);
      } catch (err) {
        setReadiness(null);
        setReadinessError(
          err instanceof ApiError && err.status === 403
            ? permissionRefusal(t, 'dutySegRefusalAct', 'role.read')
            : t('dutySegLoadError'),
        );
      }
    })();
  }, [user, canRead, t]);

  // The async IIFE is the house pattern here, and it is also what the
  // cascading-render lint rule wants: everything this effect does has to settle
  // on a promise before any state is set.
  useEffect(() => {
    if (!user || !canRead) return;
    void (async () => {
      await load();
      // The catalogue is GLOBAL — it describes the software, not any office's
      // configuration — so reading all of it leaks nothing between offices. It
      // is still behind its own permission, which is why a caller without
      // `permission.read` gets the role list and no matrix.
      if (!canReadCatalogue) return;
      try {
        setCatalogue(await listPermissionCatalogue());
      } catch {
        setCatalogue([]);
      }
    })();
  }, [user, canRead, canReadCatalogue, load]);

  /**
   * OWNER DECISION 134 — clear the «جديدة» mark on a code this office will not grant.
   *
   * ONLY passed to the editor matrix, and only when `canUpdate` holds: the route is gated on
   * `role.update`, and the create form is reached on `role.create`. A reader with create and not
   * update would otherwise see a button that always answers 403.
   *
   * THE CATALOGUE IS RE-READ RATHER THAN PATCHED IN PLACE. `isNew` is DERIVED by the api from
   * three facts this screen does not hold (when the office was created, whether any role here
   * holds the code, whether a dismissal row exists), so flipping the flag locally would be this
   * screen computing a second answer to a question the server already answers. Re-reading also
   * means a mark cleared in another tab disappears here too.
   */
  const onDismissNew = useCallback(
    async (code: string) => {
      setActionError(null);
      try {
        await dismissNewPermissionMark(code);
        setCatalogue(await listPermissionCatalogue());
      } catch (err) {
        /*
         * `roleCouldNotLoad`, NOT A NEW STRING. A dismissal that fails needs a sentence and
         * OWNER DECISIONS 133 and 134 do not contain one, so writing one here would be
         * inventing Arabic — reported as an empty cell instead. This is the same fallback
         * `onDelete` already uses for the same reason, and it is only reached for a NON-api
         * error: a refusal from the server shows the server's own message.
         */
        setActionError(
          actionErrorText(err, t, 'roleCouldNotLoad'),
        );
      }
    },
    [t],
  );

  const segregationWarning = violatesSegregationPair(selected);
  /**
   * MODULE 0 ITEM (i) — the grants that open NO screen in the navigation.
   *
   * Computed from the ticked set as it stands, not on save, so an administrator sees it while they
   * are still deciding rather than after the write. A warning that only appears afterwards is a
   * report, not a check.
   */
  const unreachableGrants = grantsWithNoNavRoute([...selected]);

  async function openMatrix(roleId: string) {
    setActionError(null);
    setSavedMessage(null);
    try {
      const role = await getRoleWithGrants(roleId);
      setEditing(role);
      // The editor now renders above the table, so it is already in view for most of the page — but
      // not for someone who scrolled down a long list of roles to reach the row they clicked. A
      // deliberate scroll is what makes the click's effect unmissable rather than merely present.
      requestAnimationFrame(() => {
        document
          .querySelector('[data-matrix-for]')
          ?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      });
      setSelected(new Set(role.permissionCodes));
      setNameEn(role.nameEn);
      setNameAr(role.nameAr);
      setDescription(role.description ?? '');
      setMfaAlways(role.requiresMfaAlways);
      // Module 0 item (h). '' is the UNRESTRICTED option and must send an explicit null: omitting
      // the field means "leave the scope alone", so a blank select that sent nothing would make
      // "every insurance type" a no-op that looks like it saved.
      setScopeCategory(role.insuranceLineCategory ?? '');
      setScopeLineIds([...role.scopeLineIds, ...role.scopeOfficeLineIds]);
      setHardwareToken(role.requiresHardwareToken);
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'roleCouldNotLoad'),
      );
    }
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    // The form refuses rather than storing an identifier nobody can read back to a role. Checked
    // here as well as on the button, because a form can be submitted with Enter.
    if (machineNameProblem(newNameEn)) return;
    setBusy(true);
    setActionError(null);
    try {
      await createRole({
        // The GENERATED name, not a typed one.
        name: generatedName,
        nameEn: newNameEn,
        nameAr: newNameAr,
        description: newDescription || undefined,
        // Required by the API, and the whole point of the flow: the role arrives with its
        // permissions rather than existing for a while able to do nothing.
        permissionCodes: [...newCodes],
      });
      setNewNameEn('');
      setNewNameAr('');
      setNewDescription('');
      setNewCodes(new Set());
      /*
       * ✅ OWNER DECISION 164 RULING 1 — THE SUCCESS MESSAGE IS SHOWN HERE NOW, AND IT IS HERS.
       *
       * «تم إنشاء الدور بنجاح», as a small self-dismissing toast with a green check — her words
       * and her shape: «بتطلع زي بوب أب صغيرة شكلها متناسق مع الشاشة و فيها صح أخضر».
       *
       * ⛔ `setSavedMessage` IS NOT ALSO CALLED. One act, one confirmation: writing both would put
       * the same sentence in two places on one screen, one of which never leaves.
       *
       * ## AND THE PARAGRAPH BELOW IS THE REPORT THAT ASKED FOR THIS WORD — KEPT, NOT DELETED
       *
       * Decision 163 ruling 5 said «المهندس بيدوّر على جملة نجاح موجودة وبيعرضها، وما بتنحطّ قبل
       * ما تشوفها الإدارة. وإذا ما في، ما بينبني إشي» — find a shipped sentence, show it, and if
       * there is none build nothing. The search below is what was reported back, and decision 164
       * is her answer to it. It stays because it records WHY this word had to come from her and
       * could not be assembled here.
       */
      setToast(t('roleCreatedToast'));
      setToastToken((n) => n + 1);
      /*
       * ⚠️ OWNER DECISION 163 RULING 5 — THE SEARCH THAT FOUND NOTHING, AND THE REPORT IT
       * PRODUCED. Answered by decision 164 above.
       *
       * Her ruling: «المهندس بيدوّر على جملة نجاح موجودة وبيعرضها، وما بتنحطّ قبل ما تشوفها
       * الإدارة. وإذا ما في، ما بينبني إشي.» ⟶ So the dictionary was searched and the answer is
       * reported rather than acted on.
       *
       * MEASURED: no shipped Arabic string says a ROLE WAS CREATED. The three nearest are
       *
       *     `roleDeleted`      «تم حذف الدور.»          this screen, same object, the opposite act
       *     `roleMatrixSaved`  «تم حفظ الصلاحيات.»      this screen, and it names the PERMISSIONS
       *     `empCreatedPerson` «تم تسجيل الشخص.»        another screen, another object
       *
       * ⛔ AND «تم إنشاء الدور.» WAS NOT BUILT, because it did not ship: it would have been «تم
       * إنشاء» taken from `empdLoginCreated` joined to «الدور» taken from `roleDeleted`, which is
       * two shipped words made into a third — the composition decision 125 forbids by name.
       *
       * ⟶ AND THE WORD SHE GAVE IS NOT THAT COMPOSITION. «تم إنشاء الدور بنجاح» ends in «بنجاح»
       *   and carries NO full stop, where `roleDeleted` beside it has one. Refusing to guess was
       *   right: the sentence that shipped is not the one that would have been assembled.
       */
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'roleCouldNotLoad'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function onSavePermissions() {
    if (!editing) return;
    setBusy(true);
    setActionError(null);
    try {
      await setRolePermissions(editing.id, [...selected]);
      setSavedMessage(t('roleMatrixSaved'));
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'roleCouldNotLoad'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function onSaveNames() {
    if (!editing) return;
    setBusy(true);
    setActionError(null);
    try {
      await updateRole(editing.id, {
        nameEn,
        nameAr,
        description: description || undefined,
      });
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'roleCouldNotLoad'),
      );
    } finally {
      setBusy(false);
    }
  }

  /**
   * MODULE 0 ITEM (h) — save the role's insurance-line scope.
   *
   * NOT behind a step-up challenge, unlike the MFA attributes beside it: step-up guards those
   * because relaxing one WEAKENS a security control, and a scope only ever narrows what a role
   * reaches. Said here because the neighbouring handler has it and a reader would otherwise wonder
   * whether it was forgotten.
   *
   * `null` is sent EXPLICITLY for the unrestricted option. The api treats an absent field as "leave
   * the scope alone", so sending nothing would make "every insurance type" a no-op that reports
   * success — the same trap the CBJ approval's status has, and the same resolution.
   */
  async function onSaveScope() {
    if (!editing) return;
    const roleId = editing.id;
    setBusy(true);
    setActionError(null);
    try {
      // Which catalogue each id belongs to is decided HERE, from the catalogue itself, because the
      // api addresses the two by different fields and exactly one may name a given branch.
      const standard = scopeLineIds.filter(
        (id) => lines.find((l) => l.id === id)?.isStandard !== false,
      );
      const office = scopeLineIds.filter(
        (id) => lines.find((l) => l.id === id)?.isStandard === false,
      );
      await setRoleScope(roleId, {
        insuranceLineCategory: scopeCategory === '' ? null : scopeCategory,
        insuranceLineIds: scopeCategory === '' ? [] : standard,
        officeInsuranceLineIds: scopeCategory === '' ? [] : office,
      });
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'roleCouldNotLoad'),
      );
    } finally {
      setBusy(false);
    }
  }

  /** The one operation behind a step-up challenge. See `stepUpPending`. */
  function onSaveSecurityAttributes() {
    if (!editing) return;
    const roleId = editing.id;
    const attributes = {
      requiresMfaAlways: mfaAlways,
      requiresHardwareToken: hardwareToken,
    };
    setStepUpPending(() => async () => {
      await setRoleSecurityAttributes(roleId, attributes);
      await load();
    });
  }

  async function onConfirmStepUp(e: FormEvent) {
    e.preventDefault();
    if (!stepUpPending) return;
    setBusy(true);
    setActionError(null);
    try {
      await stepUp({
        password: stepUpPassword,
        code: stepUpCode || undefined,
      });
      await stepUpPending();
      setStepUpPending(null);
      setStepUpPassword('');
      setStepUpCode('');
    } catch (err) {
      setActionError(
        /*
         * OWNER DECISION 172, and ⛔ THE 401 BRANCH IS PRESERVED DELIBERATELY. A 401 here is the
         * step-up itself being refused — a wrong authenticator code — not a session that ended, so
         * `refusalSentence`'s #34 «انتهت جلستك. ادخل مرة أخرى.» would tell the reader to sign in
         * again when they are already signed in and simply mistyped six digits.
         */
        err instanceof ApiError && err.status === 401
          ? t('roleStepUpFailed')
          : actionErrorText(err, t, 'roleStepUpFailed'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function onToggleStatus(role: RoleAdminEntry) {
    setBusy(true);
    setActionError(null);
    try {
      await setRoleStatus(
        role.id,
        role.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
      );
      await load();
    } catch (err) {
      // The refusal worth surfacing verbatim: retiring the last role that grants
      // user administration is refused by the API under an advisory lock, and its
      // message explains what to do instead.
      setActionError(
        actionErrorText(err, t, 'roleCouldNotLoad'),
      );
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !user) return null;

  return (
    <>
      <p>{t('roleIntro')}</p>

      {loadError ? (
        <ErrorState title={loadError} data-testid="roles-load-error" />
      ) : null}
      {actionError ? <p style={errorStyle}>{actionError}</p> : null}

      {/* A caller the CLIENT already knows cannot read roles never reaches `load()`, so the
          no-permission message — which lived only in that function's catch — never rendered. The
          screen showed a heading, one sentence of intro, and nothing else: no table, no empty state,
          no reason. Measured at 157 characters inside `main`.

          Stated as its own branch rather than by making the effect fire a request it knows will be
          refused: asking the API in order to be told what we already know is a round trip for a
          sentence, and it would put a guaranteed 403 in everyone's network log. */}
      {!canRead ? (
        <p role="status" style={errorStyle}>
          {permissionRefusal(t, 'roleRefusalAct', 'role.read')}
        </p>
      ) : null}

      {/* And the window before the first response: `roles` is null and there is no error yet, which
          used to render nothing at all. A person who opens this screen on a slow connection must see
          that something is happening. */}
      {canRead && roles === null && !loadError ? (
        <p role="status">{t('commonLoading')}</p>
      ) : null}

      {roles && roles.length === 0 ? <p>{t('roleNoRoles')}</p> : null}

      {/* 🔴 ORDER, SETTLED A THIRD WAY — OWNER DECISION 199 RULING 2, ITEM 8: «Roles tab: opens on
          the LIST of roles. «+ دور جديد» opens the form.»

          This comment used to argue the opposite and was RIGHT about the comparison it was making:
          the create form had sat BELOW the table, so adding a role meant scrolling past every
          existing one, and it was moved above. ⟶ What ruling 2 settles is that neither position is
          the answer — the form is not on the screen until it is asked for, so the list is first
          AND nothing has to be scrolled past to create. The open editor and the table keep their
          order behind it.

          ⛔ Corrected rather than deleted, because the argument it records is why the form moved in
          the first place. */}

      {canCreate && creating ? (
        <SidePanel
          open
          onClose={() => onCloseCreate?.()}
          heading={t('roleCreateHeading')}
          closeLabel={t('commonClose')}
          testId="role-create-panel"
        >
          <form onSubmit={onCreate} style={formStyle}>
            {/* English name FIRST, because the machine name is derived from it and a person should
                see the cause before the effect. Required — owner decision, 2026-09-24 — precisely
                because it is the source of a permanent identifier. */}
            <label style={labelStyle}>
              {t('roleFieldNameEn')}
              <input
                value={newNameEn}
                onChange={(e) => setNewNameEn(e.target.value)}
                required
                /* An explicit hook. The edit panel carries fields with the same labels, and a test
                   that reaches for a label here has to guess which form it landed in. */
                data-create-name-en
              />
            </label>
            {/* GENERATED, shown, and never typed. An office administrator is a broker, not a
                programmer, and this string is immutable and lands in every audit row that mentions
                the role. Shown read-only as she types so nothing is written that she never saw. */}
            <label style={labelStyle}>
              {t('roleMachineNameLabel')}
              <output data-generated-machine-name style={generatedNameStyle}>
                {generatedName || t('roleMachineNameAwaitingEnglish')}
              </output>
              <small>{t('roleMachineNameHint')}</small>
            </label>
            {nameProblem ? (
              <p role="alert" style={errorStyle} data-machine-name-problem>
                {nameProblem === 'empty'
                  ? t('roleEnglishNameRequired')
                  : t('roleMachineNameUnreadable')}
              </p>
            ) : null}
            <label style={labelStyle}>
              {t('roleFieldNameAr')}
              <input
                value={newNameAr}
                onChange={(e) => setNewNameAr(e.target.value)}
                required
                data-create-name-ar
              />
            </label>
            <label style={labelStyle}>
              {t('roleFieldDescription')}
              <input
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
              />
            </label>
            {/* Permissions belong to CREATION. Choosing what a role can do is part of making it,
                not an errand to be found later — and the API has always accepted the whole set in
                the same POST (`CreateRoleDto.permissionCodes` is required, which is why the old
                four-field form could not create a role at all: it omitted the field and got a 400
                about it). */}
            <fieldset style={createMatrixStyle}>
              <legend>{t('roleCreatePermissionsHeading')}</legend>
              <p>{t('roleCreatePermissionsIntro')}</p>
              {catalogue.length > 0 ? (
                <>
                  {/* OWNER DECISION 171 — above the matrix, because granting by SCREEN is the
                      coarse decision and the matrix is where it is then adjusted. */}
                  <ScreenGrants
                    selected={newCodes}
                    onChange={setNewCodes}
                    instance="create"
                  />
                  <PermissionMatrix
                    catalogue={catalogue}
                    selected={newCodes}
                    onChange={setNewCodes}
                  />
                </>
              ) : (
                <p role="status">{t('roleMatrixNeedsCatalogue')}</p>
              )}
            </fieldset>
            {/* An explicit hook, for the same reason `data-create-name-en` above has one: the
                edit panel below carries a submit button too, and `base-style.spec.ts` reads
                this one's DISABLED state. */}
            <button
              type="submit"
              data-create-role-submit
              disabled={busy || nameProblem !== null}
            >
              {busy ? t('roleCreating') : t('roleCreateButton')}
            </button>
          </form>
        </SidePanel>
      ) : null}

      {/* THE TWO-PERSON-OPERATIONS GRID SITS BELOW THE CREATE FORM, moved 2026-10-16 on the
          owner's instruction after she walked this screen: whoever opens it opens it to create a
          role, and the grid is reference read afterwards. The comment above this screen's first
          section already stated that order — "the thing a person just asked for was rendered
          last... Create, then the editor, then the table" — and this block was still above it,
          so the rule was written down and not followed. */}
      {readinessError ? (
        <p
          role="alert"
          style={errorStyle}
          data-testid="duty-segregation-load-error"
        >
          {readinessError}
        </p>
      ) : null}
      {readiness ? (
        <section style={sectionStyle} data-duty-segregation>
          <h2>{t('dutySegHeading')}</h2>
          <p style={{ color: 'var(--ink-secondary)', maxWidth: '46rem' }}>
            {t('dutySegIntro')}
          </p>
          <Table>
            <thead>
              <tr>
                {/* DECISION 157 ruling 11 — the OPERATION column is removed. It printed the
                    programmatic entity name (`KYCRecord`, `PolicyChecking`), which is the one
                    thing on this table a reader cannot act on. The permission column stays and
                    carries the permission’s ratified Arabic name (DECISION 127). */}
                <Th>{t('dutySegColPermission')}</Th>
                <Th>{t('dutySegColHolders')}</Th>
                <Th>{t('dutySegColStatus')}</Th>
              </tr>
            </thead>
            <tbody>
              {/* WORST FIRST. Sorted by how badly the office is missing a second person, not
                  alphabetically and not by entity: a row saying "nobody can complete this" is the reason
                  the list exists, and it must not be below fourteen rows saying "ready". */}
              {[...readiness]
                .sort(
                  (a, b) =>
                    STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
                    a.entityType.localeCompare(b.entityType),
                )
                .map((row) => (
                  <tr
                    key={row.constraint ?? row.entityType + row.pairLabel}
                    data-duty-row={row.status}
                  >
                    <Td>
                      {/* OWNER DECISION 127 — the approver's permission by its ratified name.
                          English keeps the code: no decision rules an English name.

                          🔴 THE FINAL WALK §ب-١, APPLIED HERE TOO. This is the SECOND site on
                          the same screen where a ratified Arabic name sat inside `<code>`, and
                          the cause is identical: a monospace family chosen for Latin
                          identifiers has no Arabic face, so the letters lose their joins. The
                          walk named the matrix; this is the dual-control table two sections
                          below it, on the screen the presenter opens. Reported rather than
                          found, because it was not in the walk's list. */}
                      {language === 'AR' ? (
                        <span
                          style={matrixNameStyle}
                          data-permission-name={row.checkerPermission}
                        >
                          {dutyRowName(row, readiness, language, t)}
                        </span>
                      ) : (
                        <code>{dutyRowName(row, readiness, language, t)}</code>
                      )}
                    </Td>
                    <Td>{row.holderCount}</Td>
                    <Td>
                      {row.status === 'NOBODY'
                        ? t('dutySegStatusNobody')
                        : row.status === 'SINGLE_HOLDER'
                          ? t('dutySegStatusSingle')
                          : t('dutySegStatusReady')}
                    </Td>
                  </tr>
                ))}
            </tbody>
          </Table>
        </section>
      ) : null}

      {deleting ? (
        <section style={sectionStyle} data-delete-confirm={deleting.name}>
          <h2>
            {t('roleDeleteConfirmHeading', { role: roleLabel(deleting) })}
          </h2>
          <p>{t('roleDeleteConfirmBody')}</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onDelete(deleting)}
            data-confirm-delete
          >
            {t('roleDeleteConfirmButton')}
          </button>
          <button
            type="button"
            onClick={() => setDeleting(null)}
            style={{ marginInlineStart: '0.4rem' }}
          >
            {t('commonCancel')}
          </button>
        </section>
      ) : null}

      {editing ? (
        <section style={sectionStyle} data-matrix-for={editing.name}>
          <h2>{t('roleMatrixHeading', { role: roleLabel(editing) })}</h2>
          <p>{t('roleMatrixIntro')}</p>
          {editing.isSystem ? <p>{t('roleMatrixReadOnly')}</p> : null}
          <p>
            {t('roleMatrixSelectedCount', {
              count: String(selected.size),
              total: String(catalogue.length),
            })}
          </p>

          {segregationWarning ? (
            <p style={warningStyle} role="status" data-segregation-warning="">
              {t('roleSegregationWarning')}
            </p>
          ) : null}

          {/* MODULE 0 ITEM (i). A WARNING, never a refusal: a grant that opens no screen is often
              correct — the code may gate a control on a screen reached by another permission (7 do,
              measured), or be exercised by an integration, or its screen may not be built yet. So
              this says what it knows and leaves the judgement to the administrator. */}
          {unreachableGrants.length > 0 ? (
            <p style={warningStyle} role="status" data-unreachable-grants="">
              {/* OWNER DECISION 127 — the wall of codes becomes a list of names. The template's
                  own words do not change; only what fills its `{codes}` slot, which this page
                  resolves because it is the only caller and it already holds the language. */}
              {t('roleUnreachableGrantsWarning', {
                count: String(unreachableGrants.length),
                codes: unreachableGrants
                  .map((code) => permissionDisplayName(code, language))
                  .join(', '),
              })}
            </p>
          ) : null}

          {savedMessage ? <p role="status">{savedMessage}</p> : null}

          {/* The SAME component the creation form uses. It was two implementations for about an
              hour, and that hour produced two matrices on one page with the same `data-code` hooks —
              which broke three pre-existing tests with a strict-mode ambiguity and would have let
              the two drift. One matrix, used twice. */}
          {/* OWNER DECISION 171 — the same component the creation form uses, for the same reason
              the matrix is: two implementations of one control is two controls that drift.
              `disabled` follows the matrix exactly — a system role's permissions are read-only,
              and a «give the whole screen» button on one would offer an edit the route refuses. */}
          <ScreenGrants
            selected={selected}
            onChange={setSelected}
            disabled={editing.isSystem}
            instance="edit"
          />

          <PermissionMatrix
            catalogue={catalogue}
            selected={selected}
            onChange={setSelected}
            disabled={editing.isSystem}
            onDismissNew={canUpdate ? onDismissNew : undefined}
          />

          {editing.isSystem ? null : (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onSavePermissions()}
              >
                {busy ? t('roleMatrixSaving') : t('roleMatrixSave')}
              </button>

              <h3>{t('roleFieldDescription')}</h3>
              <div style={formStyle}>
                <label style={labelStyle}>
                  {t('roleFieldNameEn')}
                  <input
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                  />
                </label>
                <label style={labelStyle}>
                  {t('roleFieldNameAr')}
                  <input
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                  />
                </label>
                <label style={labelStyle}>
                  {t('roleFieldDescription')}
                  <input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onSaveNames()}
                >
                  {t('roleSaveNamesButton')}
                </button>
              </div>

              <h3>{t('roleScopeHeading')}</h3>
              <p>{t('roleScopeIntro')}</p>
              <div style={formStyle} data-role-scope="">
                <label>
                  {t('roleScopeTypeLabel')}
                  <select
                    aria-label={t('roleScopeTypeLabel')}
                    value={scopeCategory}
                    onChange={(e) =>
                      setScopeCategory(
                        e.target.value as '' | 'GENERAL' | 'LIFE',
                      )
                    }
                  >
                    {/* The unrestricted option is NAMED, not blank. § 5 of the design note: a role
                        somebody MEANT to scope and left blank is unrestricted and nothing warns, so
                        the screen states it in words an administrator can disagree with. */}
                    <option value="">{t('roleScopeEveryType')}</option>
                    <option value="GENERAL">
                      {t(ENUM_LABEL.InsuranceLineCategory.GENERAL)}
                    </option>
                    <option value="LIFE">
                      {t(ENUM_LABEL.InsuranceLineCategory.LIFE)}
                    </option>
                  </select>
                </label>

                {scopeCategory === '' ? (
                  <p style={{ opacity: 0.75 }} data-role-scope-unrestricted="">
                    {t('roleScopeEveryTypeNote')}
                  </p>
                ) : (
                  <>
                    <p>{t('roleScopeBranchesIntro')}</p>
                    {lines
                      .filter((line) => line.category === scopeCategory)
                      .map((line) => (
                        <label key={line.id} style={codeRowStyle}>
                          <input
                            type="checkbox"
                            checked={scopeLineIds.includes(line.id)}
                            onChange={(e) =>
                              setScopeLineIds((prev) =>
                                e.target.checked
                                  ? [...prev, line.id]
                                  : prev.filter((id) => id !== line.id),
                              )
                            }
                          />
                          <span>
                            <bdi>
                              {language === 'AR' ? line.nameAr : line.nameEn}
                            </bdi>
                          </span>
                        </label>
                      ))}
                    {/* Ticking nothing is a real and common answer, so it is said rather than
                        implied by an empty list. */}
                    {scopeLineIds.length === 0 ? (
                      <p
                        style={{ opacity: 0.75 }}
                        data-role-scope-every-branch=""
                      >
                        {t('roleScopeEveryBranchNote')}
                      </p>
                    ) : null}
                  </>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onSaveScope()}
                >
                  {t('roleScopeSave')}
                </button>
              </div>

              <h3>{t('roleMfaHeading')}</h3>
              <p>{t('roleMfaIntro')}</p>
              <div style={formStyle}>
                <label style={codeRowStyle}>
                  <input
                    type="checkbox"
                    checked={mfaAlways}
                    onChange={(e) => setMfaAlways(e.target.checked)}
                  />
                  <span>{t('roleMfaAlwaysLabel')}</span>
                </label>
                <label style={codeRowStyle}>
                  <input
                    type="checkbox"
                    checked={hardwareToken}
                    onChange={(e) => setHardwareToken(e.target.checked)}
                  />
                  <span>{t('roleMfaHardwareLabel')}</span>
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onSaveSecurityAttributes}
                >
                  {t('roleMfaSave')}
                </button>
              </div>
            </>
          )}

          <button type="button" onClick={() => setEditing(null)}>
            {t('roleMatrixClose')}
          </button>
        </section>
      ) : null}

      {roles && roles.length > 0 ? (
        <section style={sectionStyle}>
          <Table>
            <thead>
              <tr>
                <Th>{t('roleTableName')}</Th>
                <Th>{t('roleTableStatus')}</Th>
                <Th>{t('roleTableHolders')}</Th>
                <Th>{t('roleTablePermissions')}</Th>
                <Th>{t('roleTableMfa')}</Th>
                {canActOnRow ? <Th>{t('roleTableActions')}</Th> : null}
              </tr>
            </thead>
            <tbody>
              {roles.map((role) => (
                <Tr key={role.id} data-role={role.name}>
                  <Td>
                    <bdi>{roleLabel(role)}</bdi>
                    {role.isSystem ? (
                      <span
                        style={badgeStyle}
                        title={t('roleSystemExplain')}
                        data-system-badge=""
                      >
                        {t('roleSystemBadge')}
                      </span>
                    ) : null}
                  </Td>
                  <Td data-status={role.status}>
                    {role.status === 'ACTIVE'
                      ? t('roleStatusActive')
                      : t('roleStatusInactive')}
                  </Td>
                  <Td>{role.holderCount}</Td>
                  <Td>{role.permissionCount}</Td>
                  <Td>
                    {role.requiresMfaAlways
                      ? t('roleMfaAlwaysLabel')
                      : t('roleMfaNotAlwaysLabel')}
                  </Td>
                  {canActOnRow ? (
                    <Td>
                      <button
                        type="button"
                        onClick={() => void openMatrix(role.id)}
                      >
                        {t('roleEditButton')}
                      </button>
                      {/* A system role is protected from retirement, so the
                          control is absent rather than present-and-refused. */}
                      {role.isSystem ? null : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void onToggleStatus(role)}
                          style={{ marginInlineStart: '0.4rem' }}
                        >
                          {role.status === 'ACTIVE'
                            ? t('roleRetireButton')
                            : t('roleReactivateButton')}
                        </button>
                      )}
                      {/* Absent on a system role, like the retire control beside it — the platform
                          defined those rows and the office's screen does not get to remove them. */}
                      {!role.isSystem ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setDeleting(role)}
                          data-delete-role={role.name}
                          style={{ marginInlineStart: '0.4rem' }}
                        >
                          {t('roleDeleteButton')}
                        </button>
                      ) : null}
                    </Td>
                  ) : null}
                </Tr>
              ))}
            </tbody>
          </Table>
        </section>
      ) : null}

      {stepUpPending ? (
        <section style={sectionStyle} data-step-up="">
          <h2>{t('roleStepUpHeading')}</h2>
          <p>{t('roleStepUpIntro')}</p>
          <form onSubmit={onConfirmStepUp} style={formStyle}>
            <label style={labelStyle}>
              {t('roleStepUpPassword')}
              <input
                type="password"
                value={stepUpPassword}
                onChange={(e) => setStepUpPassword(e.target.value)}
                required
              />
            </label>
            <label style={labelStyle}>
              {t('roleStepUpCode')}
              <input
                value={stepUpCode}
                onChange={(e) => setStepUpCode(e.target.value)}
              />
            </label>
            <button type="submit" disabled={busy}>
              {t('roleStepUpConfirm')}
            </button>
            <button type="button" onClick={() => setStepUpPending(null)}>
              {t('roleStepUpCancel')}
            </button>
          </form>
        </section>
      ) : null}

      {/* OWNER DECISION 164 RULING 1 — mounted LAST and `position: fixed`, so it floats over the
          form without being inside any section's stacking context. ⛔ It is not blocking: nothing
          here traps focus and no control is disabled while it shows, which is her «لا تمنع
          الشاشة ولا تحتاج كبسة». */}
      <Toast
        message={toast}
        token={toastToken}
        onDismiss={() => setToast(null)}
        testId="role-created-toast"
      />
    </>
  );
}
