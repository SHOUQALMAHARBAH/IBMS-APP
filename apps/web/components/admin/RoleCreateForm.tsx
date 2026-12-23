'use client';

import { type FormEvent, useState } from 'react';
import { errorStyle } from '../auth/auth-form.styles';
import { useLanguage } from '../../lib/i18n/language-context';
import { PermissionMatrix } from './PermissionMatrix';
import { ScreenGrants } from './ScreenGrants';
import {
  createMatrixStyle,
  generatedNameStyle,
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
   * ⟶ The sentence is UNCHANGED and still true; what changes is WHEN it is earned. A reader has
   *   earned it once they have left the box (`blur`) or pressed the button — which is the moment
   *   the form has a right to an opinion about what they typed.
   *
   * ⛔ THE SUBMIT BUTTON'S `disabled` IS NOT GATED ON THIS, deliberately. The state «this form is
   * not ready» is true from the first paint; only the ACCUSATION is premature. Gating both would
   * mean a form that looks ready and refuses on press.
   */
  const [nameEnTouched, setNameEnTouched] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const showNameProblem = nameProblem !== null && (nameEnTouched || attempted);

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
      await onCreated(role);
    } catch (err) {
      onError(actionErrorText(err, t, 'roleCouldNotLoad'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} style={roleCreateFormStyle} noValidate>
      {/* English name FIRST, because the machine name is derived from it and a person should
          see the cause before the effect. Required — owner decision, 2026-09-24 — precisely
          because it is the source of a permanent identifier. */}
      <label style={roleCreateLabelStyle}>
        {t('roleFieldNameEn')}
        <input
          value={nameEn}
          onChange={(e) => setNameEn(e.target.value)}
          onBlur={() => setNameEnTouched(true)}
          required
          /* An explicit hook. The edit panel carries fields with the same labels, and a test
             that reaches for a label here has to guess which form it landed in. */
          data-create-name-en
        />
      </label>
      {/* GENERATED, shown, and never typed. An office administrator is a broker, not a
          programmer, and this string is immutable and lands in every audit row that mentions
          the role. Shown read-only as she types so nothing is written that she never saw. */}
      <label style={roleCreateLabelStyle}>
        {t('roleMachineNameLabel')}
        <output data-generated-machine-name style={generatedNameStyle}>
          {generatedName || t('roleMachineNameAwaitingEnglish')}
        </output>
        <small>{t('roleMachineNameHint')}</small>
      </label>
      {showNameProblem ? (
        <p role="alert" style={errorStyle} data-machine-name-problem>
          {nameProblem === 'empty'
            ? t('roleEnglishNameRequired')
            : t('roleMachineNameUnreadable')}
        </p>
      ) : null}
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
            <ScreenGrants selected={codes} onChange={setCodes} instance="create" />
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
      <button type="submit" data-create-role-submit disabled={busy || nameProblem !== null}>
        {busy ? t('roleCreating') : t('roleCreateButton')}
      </button>
    </form>
  );
}
