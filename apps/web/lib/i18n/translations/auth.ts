// Part F — Bilingual UI. The four pre-authentication screens.
//
// These were recorded as "already done" when the app-wide pass shipped; they
// were not — every string below was hard-coded English, on the first screen
// anyone sees. `LanguageProvider` wraps the whole tree from app/layout.tsx,
// so nothing about being unauthenticated prevented this; the pages simply
// never called `useLanguage`.
export const AUTH = {
  AR: {
    /* THE BRAND PANEL'S OWN WORDS — the owner's brand pack, not written here.
       Her flyers carry the headline, the product sentence and the capability lines in BOTH
       languages; reference page B, which she approved, composes three of them into this
       panel, and she instructed that the wording be taken from there. The Arabic was read
       byte for byte out of that page's HTML rather than transcribed from the flyer PNG,
       because transcribing Arabic from an image is where the shadda/vowel-order trap bites:
       the two orders render identically and compare unequal. NFC asserted when written. */
    authBrandHeadline: 'تحوّل رقميّ، بامتثال كامل.',
    authBrandPitch: 'المنصّة المحوكمة المصمَّمة خصيصاً لوسطاء التأمين — من أوّل لقاء مع العميل حتى إشعار التجديد.',
    authBrandChipAudit: 'سجلّ تدقيق كامل',
    authBrandChipChannel: 'قناة موحّدة مع شركات التأمين',
    authBrandChipPrivacy: 'خصوصيّة مدمجة',

    /*
     * ⚠️ THE BOARD'S OWN HEADING -- owner decision 199 ruling 1, «copy it ... you do not
     * rewrite its text». `docs/design-system/templates/Login.dc.html` reads «أهلاً بعودتك»
     * over «سجّل دخولك إلى مكتبك.», where this screen shipped the bare act «تسجيل الدخول».
     * ⛔ Both sentences are HERS, from the board she approved, so neither belongs in
     * `docs/arabic-written-by-engineer.md` -- claiming her words in that register is the
     * one thing it exists to prevent.
     */
    authSignInHeading: 'أهلاً بعودتك',
    authSignInSubheading: 'سجّل دخولك إلى مكتبك.',
    /** The board's line under «وسيط 360» on the dark half. Her words, byte for byte. */
    authBrandTagline: 'إدارة مكتب الوساطة، من العميل الأول حتى التسوية',
    authMfaPrompt: 'أدخل الرمز المكوَّن من 6 أرقام من تطبيق المصادقة.',
    authMfaCodeLabel: 'رمز المصادقة',
    authVerifying: 'جارٍ التحقق…',
    authVerifyButton: 'تحقّق',
    authEmailLabel: 'البريد الإلكتروني',
    authPasswordLabel: 'كلمة المرور',
    authSigningIn: 'جارٍ تسجيل الدخول…',
    authSignInButton: 'تسجيل الدخول',
    /*
     * HER OWN BOARD'S LINE, SLICED FROM `docs/design-system/templates/Login.dc.html` rather than
     * retyped — `signin-board-strings.test.ts` reads it out of that file and compares.
     *
     * ⛔ IT IS NOT IN `docs/arabic-written-by-engineer.md`, and that is a boundary rather than an
     * omission: the Arabic is hers, from a board decision 195 ruling 1 approved. The ENGLISH half
     * is the engineer's, which that register does not cover.
     *
     * ⚠️ And it says two things, both of which a reader of a system they did not choose needs: who
     * this is for, and that the act they are about to perform is recorded.
     */
    authSignInFootnote: 'نظام خاص بمكاتب الوساطة المرخّصة. كل دخول يُسجَّل.',
    authForgotLink: 'هل نسيت كلمة المرور؟',
    authNoAccount: 'ليس لديك حساب؟',
    authSignUpLink: 'إنشاء حساب',
    authGenericError: 'حدث خطأ ما — حاول مرة أخرى.',
    authInvalidCode: 'رمز غير صحيح — حاول مرة أخرى.',

    authCreateAccountHeading: 'إنشاء حساب',
    authFullNameLabel: 'الاسم الكامل',
    authPasswordRule:
      '12 حرفاً على الأقل، وتشمل حرفاً كبيراً وحرفاً صغيراً أو حرفاً عربياً، ورقماً ورمزاً.',
    authCreatingAccount: 'جارٍ إنشاء الحساب…',
    authSignUpButton: 'إنشاء حساب',
    authAlreadyHaveAccount: 'لديك حساب بالفعل؟',

    authForgotHeading: 'استعادة كلمة المرور',
    authDevModeNotice: 'وضع التطوير — لم يُهيّأ مزوّد بريد إلكتروني بعد:',
    authDevModeLink: 'المتابعة إلى إعادة تعيين كلمة المرور',
    authSending: 'جارٍ الإرسال…',
    authSendResetLinkButton: 'إرسال رابط إعادة التعيين',
    authBackToSignIn: 'العودة إلى تسجيل الدخول',
    authUnlockButton: 'إلغاء القفل',
    authUnlocking: 'جارٍ إلغاء القفل…',
    authUnlockError: 'تعذّر إلغاء القفل — حاول مرة أخرى.',
    authSignOutInstead: 'تسجيل الخروج بدلاً من ذلك',
    authSessionLocked: 'الجلسة مقفلة',
    authIdlePrompt: 'لم يُسجَّل أي نشاط منذ فترة. أعد إدخال كلمة المرور للمتابعة.',

    authResetHeading: 'إعادة تعيين كلمة المرور',
    authResetMissingToken: 'هذا الرابط ينقصه الرمز — اطلب رابطاً جديداً من',
    authResetDone: 'تم تحديث كلمة المرور — يجري تحويلك إلى تسجيل الدخول…',
    authNewPasswordLabel: 'كلمة المرور الجديدة',
    authResetting: 'جارٍ إعادة التعيين…',
    authResetButton: 'إعادة تعيين كلمة المرور',
    pwRequirementsLabel: 'متطلبات كلمة المرور',
    pwRuleMinLength: '12 حرفاً على الأقل',
    pwRuleMaxBytes: 'لا تزيد على 72 بايت — الحرف العربي يشغل أكثر من بايت',
    /*
     * 🔴 OWNER DECISION 146 RULING 3 — THE TWO CONDITIONS BECAME ONE, AND HER WORDS ARE THE OPTION
     * SHE CHOSE, BYTE FOR BYTE.
     *
     * «حرف كبير وحرف صغير، أو حرف عربي واحد على الأقل» — sliced from the annex's §٤, where it is
     * recorded as «نصّ الخيار الذي اختارته الإدارة بحرفه».
     *
     * ⛔ THE TWO OLD KEYS STAY IN THIS FILE and are rendered by nothing — the
     * `oppListCustomerLabel` precedent: her Arabic is not deleted because a rule merged. ⚠️ And
     * they said «حرف لاتيني», which is exactly what her ruling corrects: an Arabic letter has no
     * case, so a password written entirely in Arabic could never satisfy either of them.
     */
    pwRuleLetterCase: 'حرف كبير وحرف صغير، أو حرف عربي واحد على الأقل',
    pwRuleLowercase: 'حرف لاتيني صغير',
    pwRuleUppercase: 'حرف لاتيني كبير',
    pwRuleDigit: 'رقم',
    pwRuleSymbol: 'رمز',
    pwRuleMet: 'مستوفى',
    pwRuleUnmet: 'غير مستوفى',
    authChangeHeading: 'اختر كلمة مرور جديدة',
    authChangeIntro:
      'هذا أول تسجيل دخول لك بكلمة المرور المؤقتة التي أنشأها المسؤول. اختر كلمة مرور يعرفها أنت وحدك للمتابعة.',
    authConfirmPasswordLabel: 'تأكيد كلمة المرور',
    authPasswordMismatch: 'كلمتا المرور غير متطابقتين.',
    authChangeSubmit: 'حفظ ومتابعة',
    authChangingButton: 'جارٍ الحفظ…',
    authChangeMissingToken: 'انتهت صلاحية هذه الخطوة. سجّل الدخول مرة أخرى للبدء من جديد.',
  },
  EN: {
    /* THE BRAND PANEL'S OWN WORDS — the owner's brand pack, not written here.
       Her flyers carry the headline, the product sentence and the capability lines in BOTH
       languages; reference page B, which she approved, composes three of them into this
       panel, and she instructed that the wording be taken from there. The Arabic was read
       byte for byte out of that page's HTML rather than transcribed from the flyer PNG,
       because transcribing Arabic from an image is where the shadda/vowel-order trap bites:
       the two orders render identically and compare unequal. NFC asserted when written. */
    authBrandHeadline: 'Go digital. Stay compliant.',
    authBrandPitch: 'The governed digital platform built for insurance brokers — from the first client meeting to the renewal notice.',
    authBrandChipAudit: 'Complete audit trail',
    authBrandChipChannel: 'One channel to every insurer',
    authBrandChipPrivacy: 'Privacy by design',

    authSignInHeading: 'Welcome back',
    authSignInSubheading: 'Sign in to your office.',
    authBrandTagline: 'Running the brokerage office, from the first client to settlement',
    authMfaPrompt: 'Enter the 6-digit code from your authenticator app.',
    authMfaCodeLabel: 'Authentication code',
    authVerifying: 'Verifying…',
    authVerifyButton: 'Verify',
    authEmailLabel: 'Email',
    authPasswordLabel: 'Password',
    authSigningIn: 'Signing in…',
    authSignInButton: 'Sign in',
    authSignInFootnote:
      'A system for licensed insurance brokerage offices. Every sign-in is recorded.',
    authForgotLink: 'Forgot your password?',
    authNoAccount: 'No account?',
    authSignUpLink: 'Sign up',
    authGenericError: 'Something went wrong — try again.',
    authInvalidCode: 'Invalid code — try again.',

    authCreateAccountHeading: 'Create an account',
    authFullNameLabel: 'Full name',
    authPasswordRule:
      'At least 12 characters, with an uppercase letter, lowercase letter, digit, and symbol.',
    authCreatingAccount: 'Creating account…',
    authSignUpButton: 'Sign up',
    authAlreadyHaveAccount: 'Already have an account?',

    authForgotHeading: 'Forgot password',
    authDevModeNotice: 'Dev mode — no email provider configured yet:',
    authDevModeLink: 'continue to reset password',
    authSending: 'Sending…',
    authSendResetLinkButton: 'Send reset link',
    authBackToSignIn: 'Back to sign in',
    authUnlockButton: 'Unlock',
    authUnlocking: 'Unlocking…',
    authUnlockError: 'Could not unlock — try again.',
    authSignOutInstead: 'Sign out instead',
    authSessionLocked: 'Session locked',
    authIdlePrompt: "You've been idle for a while. Re-enter your password to continue.",

    authResetHeading: 'Reset password',
    authResetMissingToken: 'This reset link is missing its token — request a new one from',
    authResetDone: 'Password updated — redirecting to sign in…',
    authNewPasswordLabel: 'New password',
    authResetting: 'Resetting…',
    authResetButton: 'Reset password',
    pwRequirementsLabel: 'Password requirements',
    pwRuleMinLength: 'At least 12 characters',
    pwRuleMaxBytes: 'No more than 72 bytes — an Arabic letter takes more than one',
    pwRuleLetterCase:
      'Both an uppercase and a lowercase letter, or at least one Arabic letter',
    pwRuleLowercase: 'A lowercase letter',
    pwRuleUppercase: 'An uppercase letter',
    pwRuleDigit: 'A digit',
    pwRuleSymbol: 'A symbol',
    pwRuleMet: 'met',
    pwRuleUnmet: 'not met',
    authChangeHeading: 'Choose a new password',
    authChangeIntro:
      'This is your first sign-in with the temporary password your administrator set. Choose one only you know to continue.',
    authConfirmPasswordLabel: 'Confirm password',
    authPasswordMismatch: 'The two passwords do not match.',
    authChangeSubmit: 'Save and continue',
    authChangingButton: 'Saving…',
    authChangeMissingToken: 'This step has expired. Sign in again to start over.',
  },
} as const;
