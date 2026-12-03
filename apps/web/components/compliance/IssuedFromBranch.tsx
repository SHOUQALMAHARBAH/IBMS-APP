'use client';

import { useLanguage } from '../../lib/i18n/language-context';
import { issuedFromBranchStyle } from './legal-values.styles';

/**
 * 🔴 OWNER DECISION 173 ROW 23 — «فرع المكتب عند الإصدار: {الاسم}», on all three of her surfaces.
 *
 * «على الوثيقة والطلب والتوصية» — the policy, the quote request and the recommendation.
 *
 * ## ONE COMPONENT, AND THAT IS NOT TIDINESS
 *
 * Three screens render one sentence about one fact. Three bespoke renders would be three places
 * where the ABSENT case could be answered differently — and the absent case is the only one any
 * reader sees today, so the three would diverge on the only branch that executes. Decision 124's
 * criterion 3 settles what the absent answer is; this is where that settlement lives.
 *
 * ## WHY THE ROW IS SHOWN WHEN THERE IS NO BRANCH
 *
 * Her row 23 is «{الاسم}», a NAME, and MEASURED on dev there is no name to print for any record:
 * 0 of 41 employees carry a branch, so all 197 existing policies, quote requests and
 * recommendations are stamped absent, and so is every one created today.
 *
 * ⛔ HIDING THE ROW WOULD BE THE WRONG ANSWER, and decision 124 says which answer is right:
 * «يُسجَّل ناقصاً صريحاً» — recorded explicitly incomplete. A hidden row lets a reader conclude the
 * branch was never asked for; «غير مسجَّل» says it was asked for and is not on record, which is both
 * true and the thing an inspector needs to know.
 *
 * ⛔ AND IT IS NOT «المركز الرئيسي» OR ANY OTHER GUESS: «ولا يُكتَب فرعٌ افتراضيٌّ من عندِ النظام».
 * Every office on dev has exactly one branch, so «the only branch there is» would look like a safe
 * inference and would be precisely the default she forbids — and it would be wrong the first day an
 * office opens a second branch.
 *
 * ## AND THE NAME IS THE READER'S LANGUAGE, FALLING BACK TO THE OTHER
 *
 * `Branch.nameAr` is NULLABLE while `name` is not, so an Arabic reader of a branch with no Arabic
 * name gets the Latin one rather than an empty sentence. ⚠️ That is a stated compromise: Latin text
 * in an Arabic sentence is decision 160 ruling 2's own defect, and the alternative here is a label
 * with nothing after the colon, which is worse. The repair is for the office to name its branches
 * in both scripts, which the branch screen already asks for.
 */
export function IssuedFromBranch({
  branch,
}: {
  branch: { name: string; nameAr: string | null } | null;
}) {
  const { t, language } = useLanguage();

  /*
   * 🔴 A NULLISH CHECK, AND THE POLICIES SPEC PROVED WHY — THE THIRD INSTANCE IN THIS SESSION.
   *
   * `=== null` was the first version, and `policies.spec.ts`'s `policy()` builder does not carry
   * this field: every one of that spec's PRE-EXISTING tests passed `undefined`, which is not
   * `null`, so the guard fell through and the next line read `.nameAr` off nothing. A throw in a
   * render UNMOUNTS THE WHOLE TREE — so the failures were «heading not visible», «Run check not
   * visible», «Rawabi Trading Co. not visible»: three assertions about a page that no longer
   * existed, none of which named a branch.
   *
   * ⚠️ MESSAGE 66 §69's CLASS, AND I HAD ALREADY FIXED IT TWICE TODAY — once in the api's branch
   * name map (`!== null` against a Prisma relation that arrives `undefined`) and once in
   * `/regulatory-compliance`'s suspension block. Writing the lesson down is evidently not the same
   * as applying it: the repair that works is the CHECK, in every new component that reads a field
   * the wire might not carry yet.
   *
   * ⟶ And degrading to «not recorded» is also the honest answer: a response that does not mention
   *   a branch is not a response reporting one.
   */
  if (branch == null) {
    return (
      <p style={issuedFromBranchStyle} data-issued-from-branch="none">
        {t('issuedFromBranchNotRecorded')}
      </p>
    );
  }

  return (
    <p style={issuedFromBranchStyle} data-issued-from-branch="named">
      {t('issuedFromBranch', {
        // `{الاسم}` is HER token, inside her own sentence — decision 172's device, and renaming it
        // would edit ratified text.
        الاسم: language === 'AR' ? (branch.nameAr ?? branch.name) : branch.name,
      })}
    </p>
  );
}
