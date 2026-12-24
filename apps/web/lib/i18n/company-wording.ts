import type { Language, TranslationKey } from './translations';

/**
 * 🔴 MODULE 19 ITEM 9 — «Its screens say «شركتك», not «مكتبك».»
 *
 * An insurance company signs in to screens that were written for a brokerage: the home screen,
 * roles, users, departments and branches, security, and every permission refusal. Measured on
 * 2026-12-24 over the transitive imports of those screens: **128 dictionary keys whose Arabic
 * contains «مكتب»** are reachable from them, and every one addresses the reader's own
 * organization as an office.
 *
 * ## One chokepoint, not fifty call sites
 *
 * The wording is decided WHERE A KEY IS RESOLVED — `translate()` and `lookupOptional()` ask this
 * module first — so no screen learns what kind of organization is reading it, and a screen
 * written tomorrow that reuses `permissionRefusal` is already right for a company.
 *
 * `LanguageProvider` declares the audience from the signed-in account's `organizationType`. An
 * absent type is «unknown» and reads as before: ⛔ a brokerage, the platform operator, and a
 * session whose `/auth/me` predates the field all read EXACTLY what they read yesterday, because
 * this table is consulted for one audience only.
 *
 * ## What is in the table, and what is deliberately not
 *
 * IN: the sentences a company's person can actually meet — the shell and home, the three
 * administration screens, the conflict-of-interest register on «الأمان», the five
 * permission-refusal frames, the refusals those screens' own acts answer with, and the names and
 * descriptions of the company's own administration codes on its role matrix.
 *
 * NOT IN: a sentence only a brokerage's work can produce (a licence, a customer, a claim, the
 * CBJ), which a company never reaches; and the sign-in screens, which are drawn BEFORE anybody
 * is signed in, so there is no organization type to decide by.
 *
 * ⚠️ EVERY ARABIC SENTENCE HERE IS THE ENGINEER'S REWORDING of a shipped one, with «المكتب»
 * replaced by «الشركة» and the agreement that follows from it — and nothing else changed. Each
 * is listed in `docs/arabic-written-by-engineer.md` §٥٧ for the owner to read and change.
 * `company-wording.test.ts` holds the table to its originals: same keys in both languages, the
 * same `{placeholders}` as the sentence it replaces, and no «مكتب» left in any of them.
 */

/** Keys that are not in the dictionary: a permission FAMILY's heading on the role matrix. */
export type CompanyFamilyKey = 'family:branch' | 'family:department';
export type CompanyWordingKey = TranslationKey | CompanyFamilyKey;

type Table = Readonly<Partial<Record<CompanyWordingKey, string>>>;

export const COMPANY_WORDING: Readonly<Record<Language, Table>> = {
  AR: {
    // ── the shell and the home screen ──────────────────────────────────────────────────
    homeNoDestinations:
      'لا توجد شاشة متاحة لحسابك حالياً — لم تُسند إليك أي صلاحية بعد. راجع مسؤول النظام في شركتك.',
    homeScopeOffice: 'الشركة كلها',
    navOrgUnits: 'أقسام الشركة وفروعها',

    // ── users, roles, departments and branches ─────────────────────────────────────────
    accessAdminIntro:
      'مستخدمو الشركة وأدوارهم وصلاحياتهم، والفصل بين المهام الذي يحكمها.',
    roleIntro:
      'كل دور هنا يخصّ شركتك وحدها. تُحدَّد الصلاحيات لكل دور، ولا يمنح أي دور شيئاً لم يُعطَ له صراحةً.',
    roleRefusalAct: 'عرض أدوار شركتك',
    roleSystemExplain:
      'دور يحدّده النظام لا تحدّده الشركة: لا يمكن تغيير اسمه ولا تعطيله ولا تعديل صلاحياته. هذه العلامة لا تمنح أي صلاحية بحد ذاتها.',
    dutyModeRefusalAct: 'الاطلاع على كيفية فصل المهام في هذه الشركة',
    dutySegRefusalAct: 'عرض توزيع الفصل بين المهام على أدوار الشركة',
    usrBranch: 'فرع الشركة',
    commonListBranches: 'قائمة فروع الشركة',
    empAccountNeedsOrgUnits:
      'حساب الدخول يحتاج قسماً وفرعاً للشركة. أنشئ واحداً من كل منهما من شاشة أقسام الشركة وفروعها، ثم عد إلى هنا.',
    empOrgUnitsLink: 'أقسام الشركة وفروعها',
    orgUnitHeading: 'أقسام الشركة وفروعها',
    orgUnitBranches: 'فروع الشركة',
    orgUnitIntro:
      'أسماء أقسام شركتك وفروعها. تُسند كل موظفة إلى قسم وفرع للشركة، ولهذا يجب إنشاؤها قبل تسجيل أول شخص. لا تمنح هذه الأسماء أي صلاحية ولا تحدّد من يرى ماذا.',
    orgUnitLoadError: 'تعذّر تحميل أقسام الشركة وفروعها — حاول مرة أخرى.',
    orgUnitRefusalAct: 'عرض أقسام الشركة وفروعها',

    // ── the conflict-of-interest register on «الأمان» ──────────────────────────────────
    coiRegEmpty: 'لا يوجد إفصاح مسجّل في هذه الشركة بعد.',
    coiRegIntro:
      'إذا كان لديك مصلحة قد تتعارض مع عملك في الشركة — صلة بعميل أو بشركة تأمين أو بوسيط، أو عمل آخر، أو منفعة — فأفصح عنها هنا. الإفصاح عن نفسك لا يحتاج صلاحية: أنت صاحب الشأن، ومن عليه تضارب يجب أن يستطيع قوله. ولا يُعدَّل الإفصاح ولا يُحذَف بعد تسجيله؛ والتصحيح إفصاح جديد.',
    coiRegTableHeading: 'سجل الإفصاح في الشركة',

    // ── the five permission-refusal frames ─────────────────────────────────────────────
    permissionRefusal:
      'ليست لديك صلاحية {act} — اطلبها ممن يدير الصلاحيات في شركتك. ({name})',
    permissionRefusalAnyOf:
      'ليست لديك صلاحية {act}، وتكفي أي واحدة من هذه الصلاحيات — اطلبها ممن يدير الصلاحيات في شركتك. ({name})',
    permissionRefusalAllOf:
      'ليست لديك صلاحية {act}، وهي تحتاج إلى هذه الصلاحيات كلها — اطلبها ممن يدير الصلاحيات في شركتك. ({name})',
    permissionMayBeMissing:
      'تعذّر {act} — قد لا تكون لديك الصلاحية اللازمة. اطلبها ممن يدير الصلاحيات في شركتك. ({name})',
    reducedCapability:
      'يمكنك {can}، لكن لا يمكنك {cannot} — اطلب ذلك ممن يدير الصلاحيات في شركتك. ({name})',

    // ── refusals the same screens' own acts answer with ────────────────────────────────
    drPermissionIsNotHeld:
      'هذا الإجراء يحتاج صلاحية لا تحملها. راجع من يدير الصلاحيات في شركتك.',
    drAccessWindowEnded:
      'انتهت مدّة دخولك المحدَّدة. راجع مسؤول النظام في شركتك ليمدّها إن كان العمل ما زال قائماً.',
    drAccessWindowNotStarted:
      'مدّة دخولك لم تبدأ بعد. حسابك مفتوح من تاريخ لاحق — راجع مسؤول النظام في شركتك إن كان التاريخ خطأ.',
    drAccountIsDisabled:
      'هذا الحساب موقوف. راجع مسؤول النظام في شركتك ليعيد تفعيله.',
    drLastActiveUserAdmin:
      'هذا آخرُ مسؤولِ مستخدمين نشطٍ، وإيقافه يترك الشركة بلا من يدخل ويعيد الصلاحية. وفّر مسؤولاً ثانياً أولاً.',
    drLastRoleUserAdminDelete:
      'هذا الدور الوحيد الذي يمنح إدارة المستخدمين، وحذفه يترك الشركة بلا من يعيدها. أعطِ دوراً آخر هذه الصلاحية أولاً.',
    drLastRoleUserAdminRetire:
      'هذا الدور الوحيد الذي يمنح إدارة المستخدمين، وإيقافه يترك الشركة بلا من يعيدها. أعطِ دوراً آخر هذه الصلاحية أولاً.',
    drLastRoleWithUserAdmin:
      'هذا الدور الوحيد الذي يملك حاملوه إدارة المستخدمين، وسحبها منه يترك الشركة بلا من يعيدها. أعطِ دوراً آخر هذه الصلاحية، وأعطِ شخصاً ذاك الدور، أولاً.',
    drLastUserAdminGrant:
      'هذا آخرُ منحٍ ساري لإدارة المستخدمين، وسحبه يترك الشركة بلا من يعيده. أعطِ شخصاً ثانياً هذه الصلاحية أولاً.',
    drProvisionNeedsBranch:
      'لكل حساب فرعٌ يعمل فيه. اختر فرعاً من قائمة فروع شركتك، أو أضف الفرع أولاً من شاشة أقسام الشركة وفروعها.',
    drProvisionNeedsDepartment:
      'لكل حساب قسمٌ يُسجَّل فيه. اختر قسماً من قائمة أقسام شركتك، أو أضف القسم أولاً من شاشة أقسام الشركة وفروعها.',
    drRoleDefinedByPlatform:
      'هذا الدور تعرّفه المنصّة ولا يُعدَّل من هنا. أنشئ دوراً خاصّاً بشركتك بدلاً منه.',
    drUnknownBranch: 'هذا الفرع غير معروف. اختر من فروع شركتك.',
    drUnknownDepartment: 'هذا القسم غير معروف. اختر من أقسام شركتك.',
    drUnknownEmployee: 'هذا الموظف غير معروف. اختر من سجلّات موظفي شركتك.',
    drUnknownRoleId:
      'هذا الدور غير معروف في شركتك — والدور يخصّ جهةً واحدة. اختر من أدوار شركتك.',
    drUnknownRoleIds:
      'بعض الأدوار التي اخترتها غير معروفة في شركتك — والدور يخصّ جهةً واحدة، فدورُ جهةٍ أخرى يُقرأ هنا مجهولاً، وذلك مقصود. اختر من أدوار شركتك.',
    drPlatformCodeNotGrantable:
      'بعض الرموز التي اخترتها أثرُها يعبر الجهات، فلا تُمنَح إلا لدور من مشغّل المنصّة. شركتك لا تمنحها لنفسها، ولا تغيّر ذلك أي صلاحية — هي صفةُ الرمز لا صفةُ دورك.',
    drNotOneOfYours: '{الخانة} ليست من {النطاق} في شركتك. اختر من القائمة.',

    // ── the company's own administration codes, on its role matrix ─────────────────────
    'family:branch': 'فروع الشركة',
    'family:department': 'أقسام الشركة',
    'perm:branch.read':
      'يرى فروع الشركة. يلزم من يُسند شخصاً إلى فرع، أو يقرأ تقريراً موزّعاً على الفروع',
    'perm:department.read': 'يرى أقسام الشركة. يلزم من يُسند شخصاً إلى قسم',
    'perm:role.create': 'يُعرّف دوراً جديداً في كتالوج الشركة',
    'perm:role.read': 'يرى أدوار الشركة وما يمنحه كل دور',
    'perm:user.manage':
      'أوسع صلاحية في النظام. يُنشئ حسابات الدخول ويلغيها، ويسند الأدوار ويسحبها. ومن يملكها يقدر أن يبني دوراً ويعطي نفسه أي صلاحية فيه — تُمنح لأقل عدد ممكن. والنظام يرفض أن تبقى الشركة بلا أحد يملكها',
  },
  EN: {
    homeNoDestinations:
      'No screen is available to your account yet — no permissions have been granted to it. Ask your company administrator.',
    homeScopeOffice: 'the whole company',

    accessAdminIntro:
      'The company’s users, their roles and permissions, and the separation of duties that governs them.',
    roleIntro:
      'Every role here belongs to your company alone. Permissions are set per role, and a role grants nothing it has not explicitly been given.',
    roleRefusalAct: "view this company's roles",
    roleSystemExplain:
      'A role the platform defines rather than your company: it cannot be renamed, retired, or re-granted. The flag itself grants nothing.',
    dutyModeRefusalAct: 'view how this company separates duties',
    dutySegRefusalAct: 'view how this company separates duties across its roles',
    orgUnitIntro:
      "Your company's department and branch names. Every employee is assigned to one of each, which is why these must exist before the first person is registered. These names grant no permission and decide nothing about who sees what.",
    orgUnitRefusalAct: "view the company's departments and branches",

    coiRegEmpty: 'Nobody in this company has recorded a disclosure yet.',
    coiRegIntro:
      'If you hold an interest that could conflict with your work for this company — a connection to a customer, an insurer or a broker, other employment, or a benefit — declare it here. Declaring about yourself needs no permission: you are the subject, and somebody who has a conflict must be able to say so. A disclosure cannot be edited or deleted once recorded; a correction is a new disclosure.',
    coiRegTableHeading: 'This company disclosure register',

    permissionRefusal:
      'You do not hold permission to {act} — ask whoever manages permissions in your company. ({code})',
    permissionRefusalAnyOf:
      'You do not hold permission to {act}, and any one of these permissions grants it — ask whoever manages permissions in your company. ({code})',
    permissionRefusalAllOf:
      'You do not hold permission to {act}, and it needs all of these permissions — ask whoever manages permissions in your company. ({code})',
    permissionMayBeMissing:
      'Could not {act} — you may not hold the permission for it. Ask whoever manages permissions in your company. ({code})',
    reducedCapability:
      'You can {can}, but not {cannot} — ask whoever manages permissions in your company to change that. ({code})',

    drPermissionIsNotHeld:
      'This act needs a permission you do not hold. Ask whoever manages permissions in your company.',
    drAccessWindowEnded:
      'Your time-boxed access has ended. Ask whoever administers the system in your company to extend it if the work is still running.',
    drAccessWindowNotStarted:
      'Your access window has not started. The account opens on a later date — ask whoever administers the system in your company if that date is wrong.',
    drAccountIsDisabled:
      'This account is disabled. Ask whoever administers the system in your company to re-enable it.',
    drLastActiveUserAdmin:
      'This is the last active user administrator, and deactivating them would leave the company with nobody able to sign in and grant the access back. Provision a second administrator first.',
    drLastRoleUserAdminDelete:
      'This is the only role that grants user administration, and deleting it would leave the company with nobody able to grant it back. Give another role that permission first.',
    drLastRoleUserAdminRetire:
      'This is the only role that grants user administration, and retiring it would leave the company with nobody able to grant it back. Give another role that permission first.',
    drLastRoleWithUserAdmin:
      'This is the only role whose holders have user administration, and removing it would leave the company with nobody able to grant it back. Give another role that permission, and somebody that role, first.',
    drLastUserAdminGrant:
      'This is the last active grant of user administration, and revoking it would leave the company with nobody able to grant it back. Give a second person that permission first.',
    drProvisionNeedsBranch:
      'Every account works at a branch. Pick one of your company’s branches, or add the branch first on the departments and branches screen.',
    drProvisionNeedsDepartment:
      'Every account is filed under a department. Pick one of your company’s departments, or add the department first on the departments and branches screen.',
    drRoleDefinedByPlatform:
      "This role is defined by the platform and is not changed here. Create your company's own role instead.",
    drUnknownBranch:
      "That branch is not known. Pick one of your company's own branches.",
    drUnknownDepartment:
      "That department is not known. Pick one of your company's own departments.",
    drUnknownEmployee:
      "That employee is not known. Pick one of your company's own employee records.",
    drUnknownRoleId:
      "That role is not known in your company — a role belongs to one organization. Pick from your company's own roles.",
    drUnknownRoleIds:
      "Some of the roles chosen are not known in your company — a role belongs to one organization, so another organization's role reads as unknown here, which is deliberate. Pick from your company's own roles.",
    drPlatformCodeNotGrantable:
      'Some of the codes chosen have an effect that reaches across organizations, so they are granted only to a role of the platform operator. Your company cannot grant them to itself, and no permission changes that — it is a property of the code, not of your role.',
    drNotOneOfYours:
      '{الخانة} is not one of your company’s {النطاق}. Choose from the list.',

    'perm:branch.read': "View the company's branches",
    'perm:department.read': "View the company's departments",
    'perm:role.create': "Define a new role in the company's catalogue.",
    'perm:role.read':
      "See the company's roles and what each one grants, without changing them.",
  },
};

/**
 * WHO IS READING. Module state rather than React state, deliberately: `translate()` is called from
 * plain functions (`permissionNameAr`, `refusalSentence`, a pick-list's option words) that hold no
 * context, and they must resolve the same wording as the component that called them.
 *
 * ⚠️ `LanguageProvider` is the ONLY writer. It declares the audience during its own render, from
 * the account, and its `t` changes identity when the audience does — which is what re-renders
 * every reader of the dictionary on the render the account arrives in.
 */
let audienceIsInsuranceCompany = false;

export function declareWordingAudience(
  organizationType: string | null | undefined,
): boolean {
  audienceIsInsuranceCompany = organizationType === 'INSURANCE_COMPANY';
  return audienceIsInsuranceCompany;
}

/** The company's wording of a key, or `undefined` — for every other reader, and every other key. */
export function companyWording(
  language: Language,
  key: string,
): string | undefined {
  if (!audienceIsInsuranceCompany) return undefined;
  return (COMPANY_WORDING[language] as Record<string, string | undefined>)[
    key
  ];
}
