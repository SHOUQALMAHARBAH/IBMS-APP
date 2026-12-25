/**
 * 🔴 OWNER DECISION 220 — WHO THE THIRD DEMO OFFICE IS. PURE DATA, NO SIDE EFFECTS.
 *
 * ⛔ IT IMPORTS NOTHING, and `demo-chain-plan.ts` records the same rule for the same reason:
 * `seed-demo-core.ts` THROWS AT MODULE LOAD when `DEMO_PASSWORD` is unset — deliberately, so a
 * seeding run cannot start without one — and a spec that imports it transitively dies before a
 * single assertion runs. Measured: `seed-demo-office-c.spec.ts`'s first draft did exactly that.
 *
 * ⟶ So the office's IDENTITY lives here and the seeding lives in `seed-demo-office-c.ts`. The
 *   unit suite reads this; the run reads both.
 */

/** ⛔ A literal, like office B's id — see `ORG_B_ID`'s own note on why these are not imported. */
export const ORG_C_ID = '00000000-0000-0000-0000-0000000000c1';
export const ORG_C_SLUG = 'office-c';
/** Her domain, verbatim: «بدي اياه ع هذا الدومين demo.…@office-c.ibms.internal نفس مكتب a و b». */
export const ORG_C_SUBDOMAIN = 'demo-office-c';

/**
 * ⛔ THE OWNER'S OWN NAMES, from decision 220's names section (17:40), byte for byte.
 *
 * ⚠️ NOT sliced from `demo-chain-plan.ts`'s `DEMO_OFFICE_NAMES` the way A and B are: that map is
 * re-sliced from `docs/decision-150-ratified-strings.md` §٦, and office C is not in decision 150.
 * Its name is in decision 220's own paper, which is in `docs/`.
 */
export const ORG_C_LEGAL_NAME = 'Amir Brokerage Office';
export const ORG_C_LEGAL_NAME_AR = 'مكتب أمير للوساطة';

/**
 * The role the walk signs in with. ⚠️ ITS NAME SAYS IT IS A TRIAL, because an office administrator
 * reading a role list must not mistake it for something a real office would define.
 */
export const ALL_PERMISSIONS_ROLE = 'DEMO_ALL_PERMISSIONS';
export const ALL_PERMISSIONS_ROLE_AR = 'كل الصلاحيات (تجربة)';
export const ALL_PERMISSIONS_ROLE_EN = 'All permissions (demo)';
export const ALL_PERMISSIONS_ROLE_DESCRIPTION =
  'دور تجريبي في مكتب تجربة: يحمل كل صلاحية يجوز لمكتب وساطة أن يحملها، ' +
  'ليُمشى النظام كلُّه من حساب واحد. لا وجود له في أي مكتب حقيقي.';

/** Decision 220's two accounts. ⚠️ Both keys already exist in `ACTOR_ROLE_DEFS`, so
 *  `actorEmail` composes her exact addresses and `demo:release` reaches both. */
export const OFFICE_C_ACTOR_KEYS = ['manager', 'officeAdmin'] as const;

/** Her names for the two people, from decision 220 (17:40). */
export const OFFICE_C_PERSON_NAMES: Record<
  (typeof OFFICE_C_ACTOR_KEYS)[number],
  string
> = {
  manager: 'أمير الخطيب',
  officeAdmin: 'لينا الحداد',
};

/**
 * The reason the office gives for declaring merged duties. ⚠️ A REASON IS NOT A LABEL: the
 * service keeps it permanently in the audit trail and it is what answers «who decided this, and
 * when», so it is written here once rather than composed at the call site.
 */
export const COMBINED_MODE_REASON =
  'مكتب تجربة صغير: الموظف نفسه يسجّل ويعتمد، وكل فعل من هذه الأفعال يُسجَّل بسببه.';

/**
 * Her two names, in the four parts `Actor` carries.
 *
 * ⛔ AND THE TWO MIDDLE PARTS STAY EMPTY RATHER THAN BEING INVENTED. She wrote «أمير الخطيب» and
 * «لينا الحداد» — a given name and a family name — and a father's and grandfather's name composed
 * here would be this script asserting something about a person the owner named. `personName()` is
 * not used for the same reason: it GENERATES a name, which is right for the two hundred demo
 * people and wrong for the two she chose.
 */
export function splitHerName(fullName: string): {
  given: string;
  father: string;
  grandfather: string;
  family: string;
} {
  const parts = fullName.trim().split(/\s+/);
  return {
    given: parts[0] ?? fullName,
    father: '',
    grandfather: '',
    family: parts.length > 1 ? parts[parts.length - 1] : '',
  };
}
