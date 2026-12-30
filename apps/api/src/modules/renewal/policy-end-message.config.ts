import type { PolicyEndNoticeKind, Prisma } from '@ibms/db';
import { formatMoney } from '../../common/money.util';

/**
 * OWNER DECISION 243/2 — «برسالة جاهزة يقرؤها الموظف قبل الإرسال».
 *
 * The text a customer is sent about the end of his policy. It is written from the policy itself and
 * the employee may change it before it leaves; the subject is not his to change.
 */
export interface PolicyEndMessageFacts {
  customerName: string;
  officeName: string;
  insurerName: string;
  /** NULL where no Arabic name is stored: the message leaves the line out, not in English. */
  lineNameAr: string | null;
  policyNumber: string | null;
  endsOn: Date;
  /** What the insurer asks for the new period, where its notice said it. */
  offeredPremium: Prisma.Decimal | null;
  today: Date;
}

/** `2027-03-05` as `05/03/2027`. */
function dayWords(day: Date): string {
  const [year, month, date] = day.toISOString().slice(0, 10).split('-');
  return `${date}/${month}/${year}`;
}

/** Thousands apart, three decimals: `1,240.500`. */
function amountWords(amount: Prisma.Decimal): string {
  const [whole, fils] = formatMoney(amount).split('.');
  return `${whole.replace(/\B(?=(\d{3})+$)/g, ',')}.${fils}`;
}

export function policyEndMessage(
  kind: PolicyEndNoticeKind,
  facts: PolicyEndMessageFacts,
): { subject: string; body: string } {
  const policy = [
    'وثيقة تأمينك',
    ...(facts.policyNumber ? [`رقم ${facts.policyNumber}`] : []),
    ...(facts.lineNameAr ? [`(${facts.lineNameAr})`] : []),
  ].join(' ');
  const day = dayWords(facts.endsOn);
  const ended = facts.endsOn.getTime() < facts.today.getTime();
  const lines =
    kind === 'INSURER_WISHES_TO_RENEW'
      ? [
          `أبلغتنا ${facts.insurerName} أنها ترغب في تجديد ${policy}، و${ended ? 'قد انتهت' : 'هي تنتهي'} يوم ${day}.`,
          ...(facts.offeredPremium
            ? [
                `القسط الذي تعرضه للتجديد: ${amountWords(facts.offeredPremium)} دينار أردني.`,
              ]
            : []),
        ]
      : [
          `${ended ? 'انتهت' : 'تنتهي'} ${policy} لدى ${facts.insurerName} يوم ${day}.`,
        ];
  return {
    subject:
      kind === 'INSURER_WISHES_TO_RENEW'
        ? 'شركة التأمين ترغب في تجديد وثيقتك'
        : `${ended ? 'انتهت' : 'تنتهي'} وثيقة تأمينك يوم ${day}`,
    body: [
      `مرحباً ${facts.customerName}،`,
      '',
      ...lines,
      ended
        ? 'إذا رغبت في التجديد أو كان لديك سؤال، تواصل معنا.'
        : 'إذا رغبت في التجديد أو كان لديك سؤال، تواصل معنا قبل هذا اليوم.',
      '',
      facts.officeName,
    ].join('\n'),
  };
}
