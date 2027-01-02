import {
  escapeHtml,
  formatDocumentDate,
  formatDocumentMoney,
  type DocumentLanguage,
} from '../document-generation/document-html.util';
import { officePaper, type PaperLanguage } from '../finance/office-paper';
import {
  isAsked,
  type NeedsAssessmentQuestion,
} from './needs-assessment.config';

/** Owner decision 252 item 1 — the assessment on paper: every question it was asked, in the words it was asked in. */
export interface NeedsAssessmentPaper {
  officeName: { ar: string; en: string };
  customerName: string;
  askedOn: Date;
  preparedBy: string | null;
  questions: readonly NeedsAssessmentQuestion[];
  answers: Record<string, unknown>;
  cover: readonly { ar: string; en: string }[];
}

const WORDS = {
  ar: {
    title: 'تقييم احتياجات التأمين',
    customer: 'العميل',
    day: 'التاريخ',
    by: 'أعدّه',
    questions: 'الأسئلة والأجوبة',
    question: 'السؤال',
    answer: 'الجواب',
    yes: 'نعم',
    no: 'لا',
    none: 'لم يُجب',
    cover: 'التغطيات المقترحة',
    noCover: 'لم تقترح هذه الأجوبة تغطية.',
  },
  en: {
    title: 'Insurance needs assessment',
    customer: 'Customer',
    day: 'Date',
    by: 'Prepared by',
    questions: 'Questions and answers',
    question: 'Question',
    answer: 'Answer',
    yes: 'Yes',
    no: 'No',
    none: 'Not answered',
    cover: 'Suggested cover',
    noCover: 'These answers suggest no cover.',
  },
} as const;

/** One answer as it is read. An option is said in the words of the question's own version. */
function answerText(
  question: NeedsAssessmentQuestion,
  answer: unknown,
  language: PaperLanguage,
): string {
  const words = WORDS[language];
  const option = (value: string) => {
    const chosen = question.options?.find((o) => o.value === value);
    return chosen ? (language === 'ar' ? chosen.labelAr : chosen.label) : value;
  };
  if (typeof answer === 'boolean') return answer ? words.yes : words.no;
  if (typeof answer === 'number') return String(answer);
  if (Array.isArray(answer)) {
    return answer
      .filter((a): a is string => typeof a === 'string')
      .map(option)
      .join(language === 'ar' ? '، ' : ', ');
  }
  if (typeof answer !== 'string') return words.none;
  if (question.type === 'money') return formatDocumentMoney(answer, language);
  if (question.type === 'date') {
    return formatDocumentDate(new Date(`${answer}T00:00:00.000Z`), language);
  }
  return option(answer);
}

export function buildNeedsAssessmentHtml(
  paper: NeedsAssessmentPaper,
  language: DocumentLanguage,
): string {
  return officePaper((lang) => section(paper, lang), language);
}

function section(paper: NeedsAssessmentPaper, language: PaperLanguage) {
  const w = WORDS[language];
  const head = [
    [w.customer, paper.customerName],
    [w.day, formatDocumentDate(paper.askedOn, language)],
    ...(paper.preparedBy ? [[w.by, paper.preparedBy]] : []),
  ];
  return `<section dir="${language === 'ar' ? 'rtl' : 'ltr'}" lang="${language}">
  <h1>${escapeHtml(w.title)}</h1>
  <p class="meta">${escapeHtml(paper.officeName[language])}</p>
  <table><tbody>${head.map(([k, v]) => `<tr><th scope="row">${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`).join('')}</tbody></table>
  <h2>${escapeHtml(w.questions)}</h2>
  <table><thead><tr><th scope="col">${escapeHtml(w.question)}</th><th scope="col">${escapeHtml(w.answer)}</th></tr></thead><tbody>${paper.questions
    .filter((q) => isAsked(q, paper.answers))
    .map(
      (q) =>
        `<tr><td>${escapeHtml(language === 'ar' ? q.promptAr : q.prompt)}</td><td>${escapeHtml(answerText(q, paper.answers[q.id], language))}</td></tr>`,
    )
    .join('')}</tbody></table>
  <h2>${escapeHtml(w.cover)}</h2>
  ${
    paper.cover.length === 0
      ? `<p>${escapeHtml(w.noCover)}</p>`
      : `<ul>${paper.cover.map((c) => `<li>${escapeHtml(c[language])}</li>`).join('')}</ul>`
  }
</section>`;
}
