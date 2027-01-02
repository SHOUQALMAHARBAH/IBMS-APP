import type { LanguagePreference } from '@ibms/db';
import type {
  MessageAttachment,
  OutboundMessage,
} from './email-provider.types';

/**
 * Part I §6 — the complete set of messages this platform may send.
 *
 * ## Why templates, and not a `body: string` parameter
 *
 * §6 requires that sensitive content — KYC documents, quotations with pricing,
 * policy documents — is NEVER placed in an email body: the message is a
 * notification carrying a link back into the platform, where access is
 * authenticated and audited. A `sendEmail(to, subject, body)` API makes
 * violating that a one-line mistake in any future module.
 *
 * A closed set of templates makes it a reviewable change to THIS file instead.
 * There is no HTML field, and one template alone carries files: the request for
 * quotes to an insurance company, whose package leaves locked.
 *
 * ## Language
 *
 * The platform's primary language is Arabic; English is the secondary. Each
 * template renders in the recipient's own `languagePreference`, Arabic by
 * default (it is the schema default for `User` too), and every template must
 * supply both — a missing Arabic body would leave the main audience reading
 * English, which is the wrong way round for this system.
 */

export interface PasswordResetParams {
  recipientName: string;
  resetUrl: string;
  expiresInMinutes: number;
}

export interface MailboxTestParams {
  organizationName: string;
  connectedEmail: string;
}

/**
 * DECISION 25 — the invitation that is the ONLY DOOR into a brand-new organization.
 *
 * ## One kind for both routes, because it is one act
 *
 * The office route and the insurance-company route are separate because their permission codes and
 * their refusals are separate. The MESSAGE is not: "you have been given the first account in this
 * organization, here is how to set your password". The organization's name is a parameter, so the
 * two share this kind rather than drifting into two wordings of one sentence.
 *
 * ## Why this message is load-bearing rather than a courtesy
 *
 * The invited account is created with a `randomBytes(32)` hash nobody holds, so the documented way
 * in is a password reset. MEASURED: `forgotPassword` resolves the mailbox of the organization in
 * context, and a freshly registered office has connected none — so it resolves
 * `NotConfiguredEmailProvider` and sends nothing. The reset route therefore cannot reach the first
 * administrator of any new office. This message, sent from the PROVIDER's own mailbox at the moment
 * of invitation, is the only route into that organization that exists.
 *
 * ## What the body carries, and what it may never carry
 *
 * The link and the expiry. Not a password — there is none to send, and the owner's rule is that
 * nobody handles a credential. Not the token as readable text beside the link, because a token
 * printed as text is a token somebody forwards. ⛔ This message carries no file.
 */
export interface OrganizationInvitationParams {
  recipientName: string;
  /** The organization the account was created in — the office or the insurance company. */
  organizationName: string;
  setPasswordUrl: string;
  expiresInMinutes: number;
}

/** MODULE 4 — sent to a CUSTOMER in the office's name. It carries the link and none of the terms. */
export interface MandateLinkParams {
  customerName: string;
  officeName: string;
  url: string;
}

export interface MandateRequestParams extends MandateLinkParams {
  expiresAt: Date;
}

/** MODULE 4 item 15 — the office's own published notice, word for word. */
export interface PrivacyNoticeChangeParams {
  customerName: string;
  officeName: string;
  noticeText: string;
}

/**
 * OWNER DECISION 243/2 — the end of his policy, or that its insurer wishes to renew. The subject is
 * ours; the body is the ready text as the employee read it and left it.
 */
export interface PolicyEndNoticeParams {
  subject: string;
  body: string;
}

/** MODULE 17 — the link to his statement of account. ⛔ No figure and no policy travels in a message. */
export interface CustomerStatementParams extends MandateLinkParams {
  expiresAt: Date;
}

/**
 * ط٥٩ — a request for quotes, sent to an insurance company. The subject and the text are the
 * employee's own, as he read them; the files are the package he would have downloaded, locked.
 * ⛔ No other template carries a file, and the password is never in the text.
 */
export interface RfqPackageParams {
  subject: string;
  body: string;
  files: readonly MessageAttachment[];
}

/** Every message kind the platform can send. */
export type NotificationTemplate =
  | { kind: 'password_reset'; params: PasswordResetParams }
  | { kind: 'mailbox_test'; params: MailboxTestParams }
  | {
      kind: 'organization_administrator_invitation';
      params: OrganizationInvitationParams;
    }
  | { kind: 'mandate_request'; params: MandateRequestParams }
  | { kind: 'mandate_withdrawal_link'; params: MandateLinkParams }
  | { kind: 'privacy_notice_change'; params: PrivacyNoticeChangeParams }
  | { kind: 'policy_end_notice'; params: PolicyEndNoticeParams }
  | { kind: 'customer_statement'; params: CustomerStatementParams }
  | { kind: 'rfq_package'; params: RfqPackageParams };

export type NotificationKind = NotificationTemplate['kind'];

function passwordReset(
  p: PasswordResetParams,
  language: LanguagePreference,
): Omit<OutboundMessage, 'to'> {
  if (language === 'EN') {
    return {
      subject: 'Reset your WASEET 360 password',
      bodyText: [
        `Hello ${p.recipientName},`,
        '',
        'A password reset was requested for your account. Open the link below to choose a new password:',
        '',
        p.resetUrl,
        '',
        `The link stops working after ${p.expiresInMinutes} minutes.`,
        'If you did not request this, you can ignore this message — your password has not changed.',
      ].join('\n'),
    };
  }
  return {
    subject: 'إعادة تعيين كلمة المرور — وسيط 360',
    bodyText: [
      `مرحباً ${p.recipientName}،`,
      '',
      'تم طلب إعادة تعيين كلمة المرور لحسابك. افتح الرابط التالي لاختيار كلمة مرور جديدة:',
      '',
      p.resetUrl,
      '',
      `ينتهي عمل الرابط بعد ${p.expiresInMinutes} دقيقة.`,
      'إذا لم تكن أنت من طلب ذلك، يمكنك تجاهل هذه الرسالة — لم تتغيّر كلمة المرور.',
    ].join('\n'),
  };
}

function mailboxTest(
  p: MailboxTestParams,
  language: LanguagePreference,
): Omit<OutboundMessage, 'to'> {
  if (language === 'EN') {
    return {
      subject: 'WASEET 360 mailbox connection test',
      bodyText: [
        `This is a test message from WASEET 360 for ${p.organizationName}.`,
        '',
        `It was sent from your own connected mailbox, ${p.connectedEmail}.`,
        'Receiving it confirms the connection works and that outbound mail will',
        "show your office's address as the sender.",
      ].join('\n'),
    };
  }
  return {
    subject: 'اختبار الاتصال ببريد المكتب — وسيط 360',
    bodyText: [
      // BEYOND THE LETTER OF THE RULING, AND REPORTED AS SUCH. The owner's 2026-10-29 decision
      // names the SUBJECTS. This is a BODY — and its English sibling four lines up has always read
      // *from WASEET 360*, so leaving «النظام» here would have the same message name the product in
      // one language and describe it generically in the other, which is the asymmetry her ruling
      // exists to close. One line, same substitution, same reason; it is in the register as a
      // judgement rather than as something she asked for.
      `هذه رسالة اختبار من وسيط 360 لمكتب ${p.organizationName}.`,
      '',
      `أُرسلت من صندوق بريد المكتب نفسه: ${p.connectedEmail}.`,
      'وصولها يؤكد نجاح الاتصال وأن الرسائل الصادرة ستظهر باسم عنوان مكتبكم.',
    ].join('\n'),
  };
}

function organizationAdministratorInvitation(
  p: OrganizationInvitationParams,
  language: LanguagePreference,
): Omit<OutboundMessage, 'to'> {
  if (language === 'EN') {
    return {
      subject: `You have been given the first account for ${p.organizationName} on WASEET 360`,
      bodyText: [
        `Hello ${p.recipientName},`,
        '',
        `An account has been created for you as the first administrator of ${p.organizationName}.`,
        '',
        'No password was set for it, and nobody has one to give you. Open the link below to choose',
        'your own:',
        '',
        p.setPasswordUrl,
        '',
        `The link stops working after ${p.expiresInMinutes} minutes. If it expires, ask whoever`,
        'invited you to send another — a new link can always be issued.',
      ].join('\n'),
    };
  }
  return {
    subject: `حساب الإدارة الأول لـ ${p.organizationName} — وسيط 360`,
    bodyText: [
      `مرحباً ${p.recipientName}،`,
      '',
      `أُنشئ لك حساب كأول مسؤول إداري لـ ${p.organizationName}.`,
      '',
      'لم تُحدَّد له كلمة مرور، ولا يملك أحدٌ كلمةً يعطيك إيّاها. افتح الرابط التالي لاختيار كلمة',
      'المرور الخاصة بك:',
      '',
      p.setPasswordUrl,
      '',
      `ينتهي عمل الرابط بعد ${p.expiresInMinutes} دقيقة. وإذا انتهى، اطلب من الذي دعاك إرسال رابط`,
      'جديد — يمكن إصدار رابط آخر في أي وقت.',
    ].join('\n'),
  };
}

/*
 * The three below are written to a customer, in Arabic, whatever language the caller names: the text he
 * is asked to agree to, and the notice, exist in Arabic.
 */
function mandateRequest(p: MandateRequestParams): Omit<OutboundMessage, 'to'> {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Amman',
  }).format(p.expiresAt);
  return {
    subject: `طلب تفويض من ${p.officeName}`,
    bodyText: [
      `مرحباً ${p.customerName}،`,
      '',
      `يطلب منك ${p.officeName} تفويضاً ليعمل نيابةً عنك مع شركات التأمين.`,
      'افتح الرابط التالي لتقرأ نصّ التفويض، ثم توافق عليه أو ترفضه:',
      '',
      p.url,
      '',
      `يعمل الرابط مرة واحدة، حتى ${day}.`,
      'ستطلب منك الصفحة آخر أربعة أرقام من رقمك الوطني أو جواز سفرك، أو من رقم تسجيل شركتك.',
      'إذا لم تكن تتوقع هذه الرسالة، تجاهلها. لا يُسجَّل أي تفويض قبل موافقتك.',
    ].join('\n'),
  };
}

function mandateWithdrawalLink(
  p: MandateLinkParams,
): Omit<OutboundMessage, 'to'> {
  return {
    subject: `تفويضك لـ ${p.officeName}`,
    bodyText: [
      `مرحباً ${p.customerName}،`,
      '',
      `تفويضك لـ ${p.officeName} ساري المفعول.`,
      'يمكنك أن تسحبه في أي وقت، بلا شرط وبلا مقابل، من الرابط التالي:',
      '',
      p.url,
      '',
      'احتفظ بهذه الرسالة. ويمكنك أيضاً أن تطلب من المكتب سحب التفويض.',
    ].join('\n'),
  };
}

function privacyNoticeChange(
  p: PrivacyNoticeChangeParams,
): Omit<OutboundMessage, 'to'> {
  return {
    subject: `تغيير في إشعار الخصوصية لدى ${p.officeName}`,
    bodyText: [
      `مرحباً ${p.customerName}،`,
      '',
      `غيّر ${p.officeName} إشعار الخصوصية الذي يشرح كيف يعالج بياناتك. هذا نصّه الجديد:`,
      '',
      p.noticeText,
    ].join('\n'),
  };
}

function customerStatement(
  p: CustomerStatementParams,
  language: LanguagePreference,
): Omit<OutboundMessage, 'to'> {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Amman',
  }).format(p.expiresAt);
  if (language === 'EN') {
    return {
      subject: `Your statement of account from ${p.officeName}`,
      bodyText: [
        `Hello ${p.customerName},`,
        '',
        `${p.officeName} has prepared your statement of account. Open this link to read it and to keep a copy:`,
        '',
        p.url,
        '',
        `Open it for the first time by ${day} at the latest. After you first open it, it opens again for a few days, and the page says until when.`,
        'The page asks for the last four digits of your national or passport number, or of your company registration number.',
        'If you were not expecting this message, tell the office and ignore it.',
      ].join('\n'),
    };
  }
  return {
    subject: `كشف حسابك من ${p.officeName}`,
    bodyText: [
      `مرحباً ${p.customerName}،`,
      '',
      `أعدّ لك ${p.officeName} كشف حسابك. افتح الرابط التالي لتقرأه وتحتفظ بنسخة منه:`,
      '',
      p.url,
      '',
      `افتحه أول مرة حتى ${day} على الأكثر. وبعد أن تفتحه يبقى مفتوحاً أياماً معدودة، وتقول لك الصفحة حتى متى.`,
      'ستطلب منك الصفحة آخر أربعة أرقام من رقمك الوطني أو جواز سفرك، أو من رقم تسجيل شركتك.',
      'إذا لم تكن تتوقع هذه الرسالة، أخبر المكتب وتجاهلها.',
    ].join('\n'),
  };
}

export function renderNotification(
  template: NotificationTemplate,
  language: LanguagePreference,
): Omit<OutboundMessage, 'to'> {
  switch (template.kind) {
    case 'password_reset':
      return passwordReset(template.params, language);
    case 'mandate_request':
      return mandateRequest(template.params);
    case 'mandate_withdrawal_link':
      return mandateWithdrawalLink(template.params);
    case 'privacy_notice_change':
      return privacyNoticeChange(template.params);
    case 'policy_end_notice':
      return {
        subject: template.params.subject,
        bodyText: template.params.body,
      };
    case 'rfq_package':
      return {
        subject: template.params.subject,
        bodyText: template.params.body,
        attachments: template.params.files,
      };
    case 'customer_statement':
      return customerStatement(template.params, language);
    case 'mailbox_test':
      return mailboxTest(template.params, language);
    case 'organization_administrator_invitation':
      return organizationAdministratorInvitation(template.params, language);
  }
}
