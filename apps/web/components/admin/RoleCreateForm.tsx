'use client';

import { type FormEvent, useState } from 'react';
import { errorStyle } from '../auth/auth-form.styles';
import { useLanguage } from '../../lib/i18n/language-context';
import { PermissionMatrix } from './PermissionMatrix';
import { ScreenGrants } from './ScreenGrants';
import {
  createMatrixStyle,
  roleCreateFormStyle,
  roleCreateLabelStyle,
} from './admin.styles';
import { machineNameProblem, toMachineName } from '../../lib/admin/role-name';
import {
  createRole,
  type PermissionCatalogueEntry,
  type RoleAdminEntry,
} from '../../lib/admin/role-admin-api';
import { actionErrorText } from '../../lib/i18n/action-error';

/*
 * «إنشاء دور» — ONE FORM, TWO HOSTS. Owner walk sentence 22.
 *
 * ## 🔴 WHY IT IS A COMPONENT AND NOT A SECOND FORM
 *
 * Her sentence asks to create a role *from the users pane and stay there*: «اقدر لما افتح
 * المستخدمين اعمل مستخدم و اسندله دور منشأ من قبل زي ماهو حاليا أو أنشأ دور من نفس الصفحة اضغط
 * انشاء جديد ع الادوار و انشأه و انا بنفس الصفحة و اسنده للمستخدم».
 *
 * ⛔ A SECOND FORM WOULD BE THE WORST WAY TO ANSWER IT. This form decides what a role may do —
 * the machine name that lands in every audit row, and the grant set. Two copies is two places a
 * rule can be added to one of, and the first divergence would be a role created from the users
 * pane that cannot be created from the roles pane, or (far worse) one that skips a check the
 * other makes. ⟶ `RoleAdminScreen` and `UserAdminScreen` render THIS, and neither owns a field.
 *
 * ⚠️ AND THE TEST HOOKS ARE THE ONES THAT ALREADY SHIPPED — `data-create-name-en`,
 * `data-generated-machine-name`, `data-machine-name-problem`, `data-create-name-ar`,
 * `data-create-role-submit`. The extraction is a move, so a spec written against the roles pane
 * must keep passing unchanged; renaming a hook here would turn a refactor into a silent test
 * rewrite.
 *
 * ⛔ AND ONLY ONE HOST IS EVER MOUNTED. `AccessAdministration` renders one tab at a time and the
 * users pane nests this inside its own create panel, so the hooks stay unique on the page.
 */
export function RoleCreateForm({
  catalogue,
  onCreated,
  onError,
}: {
  /** The permission catalogue, loaded by the HOST — both panes already read it for their own
   *  reasons, and a second fetch here would double the request on the roles pane. */
  catalogue: PermissionCatalogueEntry[];
  /** What the host does with the new role: the roles pane re-reads its list and shows her toast,
   *  the users pane TICKS IT for the account being provisioned. */
  onCreated: (role: RoleAdminEntry) => void | Promise<void>;
  /** Where a failure is shown. ⛔ Not swallowed here: the two hosts put their errors in
   *  different places and a sentence in the wrong panel is a sentence nobody reads. */
  onError: (message: string) => void;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [description, setDescription] = useState('');
  const [codes, setCodes] = useState<Set<string>>(new Set());

  const generatedName = toMachineName(nameEn);
  const nameProblem = machineNameProblem(nameEn);

  /*
   * 🔴 WALK FINDING A24, PATTERN ن٤ — «خطأ «الاسم بالإنجليزية مطلوب» أحمر قبل أن يكتب أحد».
   *
   * `machineNameProblem('')` is `'empty'`, and `nameEn` starts empty — so the panel opened with a
   * red `role="alert"` under the first box, telling a reader off for not having done something
   * they had not yet had the chance to do. ⚠️ A screen reader announced it on open, too.
   *
   * ⟶ The sentence is UNCHANGED and still true; what changes is WHEN it is earned: pressing the
   *   button, which is the moment the form has a right to an opinion about what is in it.
   *
   * 🔴 AND THERE IS DELIBERATELY NO `onBlur`, WHICH COST A BISECTION TO LEARN. The first draft
   * also revealed the sentence when the reader left the box empty — reasonable, and it broke
   * four `roles.spec.ts` tests that never touch this field. Clicking a permission module BLURS
   * this input, so the handler re-rendered the form mid-click, and `<details>`'s `toggle` event
   * is ASYNCHRONOUS: the module the reader had just expanded snapped shut before React heard
   * about it. ⟶ `PermissionMatrix` no longer fights the DOM for that attribute either (its own
   * note records why), and this form no longer re-renders on a click that is not about it.
   *
   * ⛔ THE SUBMIT BUTTON'S `disabled` IS NOT GATED ON THIS, deliberately. The state «this form is
   * not ready» is true from the first paint; only the ACCUSATION is premature. Gating both would
   * mean a form that looks ready and refuses on press.
   */
  const [attempted, setAttempted] = useState(false);
  /*
   * ⚠️ AND THE GATE IS ON `'empty'` ALONE, WHICH THE SPEC IS WHAT SHARPENED.
   *
   * `machineNameProblem` answers two different things:
   *
   *   `'empty'`       nothing has been typed. 🔴 Her A24 exactly — an accusation before the act.
   *   `'unreadable'`  something HAS been typed and no identifier can be derived from it
   *                   («دور جديد» folds to nothing). ⟶ That is feedback about what the reader
   *                   just did, and waiting for a blur to say so would make them type a whole
   *                   name before learning the box cannot take it.
   *
   * ⛔ So only the first waits. `roles.spec.ts` asserts the second appears on typing, and it was
   * right to: a first draft gated both and broke it, which is the test doing its job.
   */
  const showNameProblem =
    nameProblem === 'empty' ? attempted : nameProblem !== null;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    /* ⚠️ BEFORE THE REFUSAL BELOW: pressing the button is what earns the sentence, and a form
       submitted with Enter on an empty box must say why rather than doing nothing. */
    setAttempted(true);
    // The form refuses rather than storing an identifier nobody can read back to a role. Checked
    // here as well as on the button, because a form can be submitted with Enter.
    if (machineNameProblem(nameEn)) return;
    setBusy(true);
    try {
      const role = await createRole({
        // The GENERATED name, not a typed one.
        name: generatedName,
        nameEn,
        nameAr,
        description: description || undefined,
        // Required by the API, and the whole point of the flow: the role arrives with its
        // permissions rather than existing for a while able to do nothing.
        permissionCodes: [...codes],
      });
      setNameEn('');
      setNameAr('');
      setDescription('');
      setCodes(new Set());
      /*
       * 🔴 WALK 2 ROW 45 — «إنشاء دور ينجح واللوحة تبقى مفتوحة وتُفرَّغ وتظهر جملة حمراء
       * «الاسم بالإنجليزية مطلوب»، فيبدو أنه فشل».
       *
       * The four lines above empty the form, and `attempted` was set TRUE at the top of this
       * handler and never put back — so `showNameProblem` became `attempted` over an empty box and
       * the panel redrew the red sentence it had just earned, on a form whose act had SUCCEEDED.
       * The reader's only evidence was a refusal.
       *
       * ⟶ The accusation is reset with the fields it was about. ⛔ Not by leaving the fields
       *   filled, which the paragraph on `attempted` already settles: clearing is right, and what
       *   was wrong is that one piece of state did not clear with the rest.
       *
       * ⚠️ AND THE PANEL IS CLOSED BY THE CALLER, not here — `onCreated` is what both callers hang
       * their own confirmation on, and a form that closed the surface hosting it would be deciding
       * something about a parent it cannot see.
       */
      setAttempted(false);
      await onCreated(role);
    } catch (err) {
      onError(actionErrorText(err, t, 'roleCouldNotLoad'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} style={roleCreateFormStyle} noValidate>
      {/*
        🔴 WALK FINDING A24 — ARABIC FIRST, AND IT REVERSES THIS FILE'S OWN RECORDED REASONING.
        ═══════════════════════════════════════════════════════════════════════════════════════

        This read «English name FIRST, because the machine name is derived from it and a person
        should see the cause before the effect» — sound about the derivation, and it put the
        SECOND language at the top of a form in an Arabic product, on the screen where an office
        names a role its own staff will read.

        ⚠️ Her sentence answers it directly: Arabic first. ⛔ The English field STAYS and stays
        required — it is the source of the permanent identifier and nothing about that changed.
      */}
      <label style={roleCreateLabelStyle}>
        {t('roleFieldNameAr')}
        <input
          value={nameAr}
          onChange={(e) => setNameAr(e.target.value)}
          required
          data-create-name-ar
        />
      </label>
      <label style={roleCreateLabelStyle}>
        {t('roleFieldNameEn')}
        <input
          value={nameEn}
          onChange={(e) => setNameEn(e.target.value)}
          required
          /* An explicit hook. The edit panel carries fields with the same labels, and a test
             that reaches for a label here has to guess which form it landed in. */
          data-create-name-en
        />
      </label>
      {/*
        🔴 AND THE PROGRAMMATIC NAME IS NOT SHOWN — WALK FINDING A24's SECOND HALF.
        ═══════════════════════════════════════════════════════════════════════════

        An `<output>` printed `office_administrator` as she typed, under the argument that
        «nothing is written that she never saw». ⚠️ Every clause of that held and the conclusion
        showed a broker a snake_case identifier on a form about naming a role — her own sentence
        for this screen is that the programmatic name does not belong on it.

        ⛔ NOTHING ABOUT THE IDENTIFIER CHANGED: it is still derived from the English name, still
        immutable, still what lands in every audit row. `generatedName` is still what is sent, so
        the form has no second source of truth — ⛔ and `machineNameProblem` still refuses a
        submit whose English name cannot produce one, which is the half that protects her.
      */}
      {/*
        🔴 A STABLE SLOT, AND IT IS NOT TIDINESS — IT IS WHAT `roles.spec.ts` MEASURED.
        
        Gating the sentence changed this form's FIRST RENDER: the `<p>` used to be present on
        mount (an empty English name is `'empty'`, which was always truthy) and now it is not.
        ⟶ Four tests that never touch this field began failing, the sharpest being «the
        section-level control selects EVERY permission in that section»: a `<details>` in the
        permission matrix below would not open on a click.
        
        ⚠️ ISOLATED BY BISECTION, not by reading — three suspects reverted and rebuilt, the test
        passed; `RoleCreateForm` restored alone, it failed again. ⛔ A conditional element that
        appears and disappears in a long child list is a reconciliation hazard for everything
        after it, so the SLOT is always rendered and only its CONTENTS come and go.
      */}
      <div data-machine-name-slot="">
        {showNameProblem ? (
          <p role="alert" style={errorStyle} data-machine-name-problem>
            {nameProblem === 'empty'
              ? t('roleEnglishNameRequired')
              : t('roleMachineNameUnreadable')}
          </p>
        ) : null}
      </div>
      {/* ⚠️ THE ARABIC NAME MOVED TO THE TOP (walk finding A24) and is NOT duplicated here. */}
      <label style={roleCreateLabelStyle}>
        {t('roleFieldDescription')}
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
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
              selected={codes}
              onChange={setCodes}
              instance="create"
            />
            <PermissionMatrix
              catalogue={catalogue}
              selected={codes}
              onChange={setCodes}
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
  );
}
