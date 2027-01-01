import {
  documentPage,
  escapeHtml,
  formatDocumentDate,
  ltrIsolate,
} from '../document-generation/document-html.util';
import type { DsrTouched } from './dsr-handling.config';

/** PRIV-SOP-05 step 8 — the answer to a data-subject request, the same paper for every kind. */
export interface DsrReplyData {
  officeName: string;
  recordNumber: string | null;
  writtenOn: Date;
  receivedOn: Date;
  /** Whose data it is. */
  subjectName: string;
  /** Who is written to, where somebody else asked for him. */
  requester: { name: string; capacity: 'GUARDIAN' | 'AGENT' | 'HEIR' } | null;
  type: DsrKind;
  outcome: DsrReplyOutcome;
  reason: string;
  touched: readonly DsrTouched[];
  officer: { name: string; phone: string | null; email: string | null } | null;
}

export type DsrReplyOutcome = 'DONE' | 'PARTLY_DONE' | 'REFUSED';
type DsrKind =
  | 'ACCESS'
  | 'CORRECTION'
  | 'DELETION'
  | 'OBJECTION'
  | 'RESTRICTION'
  | 'CONSENT_WITHDRAWAL';

const ASKED: Record<DsrKind, string> = {
  ACCESS: 'نسخة من البيانات',
  CORRECTION: 'تصحيح البيانات',
  DELETION: 'حذف البيانات',
  OBJECTION: 'الاعتراض على استعمال البيانات',
  RESTRICTION: 'إخفاء البيانات',
  CONSENT_WITHDRAWAL: 'سحب موافقة',
};
const DECIDED: Record<DsrReplyOutcome, string> = {
  DONE: 'نُفِّذ الطلب كاملاً',
  PARTLY_DONE: 'نُفِّذ بعض الطلب',
  REFUSED: 'لم يُقبَل الطلب',
};
const CAPACITY = {
  GUARDIAN: 'وليّ الأمر أو الوصي على',
  AGENT: 'الوكيل عن',
  HEIR: 'وارث أو ممثّل تركة',
} as const;
const TOUCHED: Record<DsrTouched, string> = {
  COPY_GIVEN: 'سُلِّمت نسخة من البيانات',
  CUSTOMER_DETAILS: 'صُحِّحت البيانات',
  CUSTOMER_FILE: 'مُحي الملف',
  MARKETING_CONSENT: 'سُحبت الموافقة على التسويق',
  OTHER_CONSENT: 'سُحبت موافقة أخرى',
};

const CSS = `
  h2 { font-size: 1rem; margin: 1.5rem 0 0.25rem; }
  .office-name { font-size: 1rem; margin: 0 0 1.25rem; }
  .sign { margin-top: 2.5rem; }
`;

export function buildDsrReplyHtml(data: DsrReplyData): string {
  const { requester, officer } = data;
  const rows: [string, string][] = [
    ...(data.recordNumber
      ? ([['رقم الطلب', data.recordNumber]] as [string, string][])
      : []),
    ['تاريخ وصول الطلب', formatDocumentDate(data.receivedOn, 'ar')],
    ['صاحب البيانات', data.subjectName],
    ['المطلوب', ASKED[data.type]],
    ['القرار', DECIDED[data.outcome]],
  ];
  const contact = [
    officer?.phone ? `الهاتف: ${ltrIsolate(officer.phone)}` : null,
    officer?.email ? `البريد الإلكتروني: ${ltrIsolate(officer.email)}` : null,
  ].filter((line) => line !== null);
  const line = (text: string) => `<p>${escapeHtml(text)}</p>`;
  return documentPage({
    language: 'AR',
    css: CSS,
    body: `
    <p class="office-name">${escapeHtml(data.officeName)}</p>
    <h1>الرد على طلب يخصّ البيانات الشخصية</h1>
    <p class="meta">${formatDocumentDate(data.writtenOn, 'ar')}</p>
    ${line(`إلى: ${requester ? `${requester.name}، ${CAPACITY[requester.capacity]} ${data.subjectName}` : data.subjectName}`)}
    <table>
      ${rows.map(([k, v]) => `<tr><th scope="row">${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`).join('')}
    </table>
    <h2>${data.outcome === 'REFUSED' ? 'السبب' : 'ما فعلناه، ولماذا'}</h2>
    ${data.reason
      .split('\n')
      .filter((text) => text.trim() !== '')
      .map(line)
      .join('')}
    ${data.touched.map((key) => line(`• ${TOUCHED[key]}.`)).join('')}
    <h2>إن كان عندك سؤال</h2>
    ${line('راجع مسؤول حماية البيانات في مكتبنا، واذكر رقم طلبك.')}
    ${contact.map(line).join('')}
    <p class="sign">${escapeHtml(`مسؤول حماية البيانات: ${officer?.name ?? '........................'}`)}</p>
    ${line('التوقيع: ........................')}`,
  });
}
