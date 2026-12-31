/**
 * MODULE 12 item 3 — «التوضيح للعميل عن آلية تقديم الشكاوى، سواء لديه أو لدى شركة التأمين أو
 * البنك المركزي» (CBJ Instructions 9/2026 art. 15/س).
 *
 * ONE function builds the three levels, and both papers read it: the acknowledgement a customer
 * is handed for his complaint, and the page the office prints in its own name. So the two cannot
 * say different things.
 *
 * ⛔ What is NOT here: how to reach the Central Bank. Owner decision 236 (M12/4) — the platform
 * provider writes it once, with its source and date (`CentralBankComplaintsContact`); while it is
 * empty the page names the Bank and prints nothing else. No value stands in this repository.
 * And an office that has not entered its own complaints contact gets a sentence that SAYS so —
 * never an empty line that reads as if nothing were missing.
 */
import { ltrIsolate } from '../document-generation/document-html.util';

export interface ComplaintsContact {
  name: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
}

export const EMPTY_COMPLAINTS_CONTACT: ComplaintsContact = {
  name: null,
  phone: null,
  email: null,
  address: null,
};

export function contactIsEmpty(contact: ComplaintsContact): boolean {
  return (
    contact.name === null &&
    contact.phone === null &&
    contact.email === null &&
    contact.address === null
  );
}

export interface MechanismLevel {
  level: 'OFFICE' | 'INSURER' | 'CENTRAL_BANK';
  heading: string;
  lines: string[];
  /** True only on the office's level, when the office has entered no contact at all. */
  contactMissing: boolean;
}

export interface ComplaintMechanism {
  title: string;
  lead: string;
  levels: MechanismLevel[];
  /** The record-keeping sentence at the foot. */
  foot: string;
}

const AR = {
  title: 'آلية تقديم الشكاوى',
  lead: (office: string) =>
    `لكم أن تتقدّموا بشكواكم لدى ${office}، أو لدى شركة التأمين، أو لدى البنك المركزي الأردني.`,
  office: (office: string) => `أولاً: لدى ${office}`,
  officeHow:
    'تُقدَّم الشكوى إلى المكتب حضورياً أو بالهاتف أو كتابةً، فتُقيَّد في سجلّ الشكاوى برقمٍ متسلسل ويُسلَّم صاحبُها إشعاراً باستلامها.',
  contactName: (v: string) => `المسؤول عن الشكاوى: ${v}`,
  contactPhone: (v: string) => `الهاتف: ${ltrIsolate(v)}`,
  contactEmail: (v: string) => `البريد الإلكتروني: ${ltrIsolate(v)}`,
  contactAddress: (v: string) => `العنوان: ${v}`,
  contactMissing: 'لم يُدخِل المكتب بعدُ جهة الاتصال الخاصة بالشكاوى.',
  insurer: 'ثانياً: لدى شركة التأمين',
  insurerHow:
    'إن لم تُحَلّ الشكوى لدى المكتب، أو كانت على شركة التأمين نفسها، فلكم أن تتقدّموا بها إلى شركة التأمين المصدِرة للوثيقة، ويساعدكم المكتب في إيصالها ومتابعتها.',
  bank: 'ثالثاً: لدى البنك المركزي الأردني',
  bankHow: 'ولكم أن تتقدّموا بشكواكم إلى البنك المركزي الأردني.',
  foot: 'يحتفظ المكتب بسجلٍّ خاصٍّ بالشكاوى، ويُقيَّد فيه متى انتقلت الشكوى من مستوى إلى آخر.',
};

const EN = {
  title: 'How to make a complaint',
  lead: (office: string) =>
    `You may make your complaint to ${office}, to the insurance company, or to the Central Bank of Jordan.`,
  office: (office: string) => `First: to ${office}`,
  officeHow:
    'A complaint is made to the office in person, by phone or in writing. It is entered in the complaints register under a serial number and you are given an acknowledgement.',
  contactName: (v: string) => `Complaints contact: ${v}`,
  contactPhone: (v: string) => `Phone: ${v}`,
  contactEmail: (v: string) => `E-mail: ${v}`,
  contactAddress: (v: string) => `Address: ${v}`,
  contactMissing: 'The office has not yet entered its complaints contact.',
  insurer: 'Second: to the insurance company',
  insurerHow:
    'If the complaint is not resolved at the office, or is about the insurance company itself, you may make it to the insurance company that issued the policy. The office helps you deliver and follow it.',
  bank: 'Third: to the Central Bank of Jordan',
  bankHow: 'You may also make your complaint to the Central Bank of Jordan.',
  foot: 'The office keeps a complaints register, and records in it when a complaint moves from one level to the next.',
};

/** One printed line for each line the provider wrote. */
function textLines(text: string | null): string[] {
  return (text ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

export function complaintMechanism(
  officeName: string,
  contact: ComplaintsContact,
  lang: 'ar' | 'en',
  /** The Central Bank's contact as the provider wrote it, or null: then nothing is printed. */
  centralBankText: string | null,
): ComplaintMechanism {
  const t = lang === 'ar' ? AR : EN;
  const missing = contactIsEmpty(contact);
  const contactLines = missing
    ? [t.contactMissing]
    : [
        ...(contact.name ? [t.contactName(contact.name)] : []),
        ...(contact.phone ? [t.contactPhone(contact.phone)] : []),
        ...(contact.email ? [t.contactEmail(contact.email)] : []),
        ...(contact.address ? [t.contactAddress(contact.address)] : []),
      ];
  return {
    title: t.title,
    lead: t.lead(officeName),
    levels: [
      {
        level: 'OFFICE',
        heading: t.office(officeName),
        lines: [t.officeHow, ...contactLines],
        contactMissing: missing,
      },
      {
        level: 'INSURER',
        heading: t.insurer,
        lines: [t.insurerHow],
        contactMissing: false,
      },
      {
        level: 'CENTRAL_BANK',
        heading: t.bank,
        lines: [t.bankHow, ...textLines(centralBankText)],
        contactMissing: false,
      },
    ],
    foot: t.foot,
  };
}
