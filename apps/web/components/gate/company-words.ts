import type { TranslationKey } from '../../lib/i18n/translations';
import type { useLanguage } from '../../lib/i18n/language-context';
import type { Language } from '../../lib/i18n/translations';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import type {
  CompanyGateDetail,
  CoverageTermOption,
} from '../../lib/gate/gate-api';
import type {
  GateChange,
  GateDocument,
} from '../../lib/gate/gate-policy-company-api';

/** The codes that open `GET /company-gate/documents/:id/file` for a paper that is not medical. */
export const OPENS_A_PAPER = [
  'gate.request.read',
  'gate.request.handle',
  'gate.policy.issue',
] as const;

type Translate = ReturnType<typeof useLanguage>['t'];
export type CoverageLists = CompanyGateDetail['coverage'];

const HAS_ARABIC = /[\u0600-\u06FF]/;

export function optionWord(
  option: CoverageTermOption,
  language: Language,
): string {
  return language === 'AR'
    ? option.nameAr || option.nameEn
    : option.nameEn || option.nameAr;
}

/**
 * A sum, peril or extension in words. A code that is on none of the line's lists is never printed: a
 * reader is told it is a term of the cover, and a term already written in words is printed as it is.
 */
export function coverWord(
  code: string,
  lists: CoverageLists | null | undefined,
  language: Language,
  t: Translate,
): string {
  const found = [
    ...(lists?.sumInsuredKinds ?? []),
    ...(lists?.namedPerils ?? []),
    ...(lists?.extensions ?? []),
  ].find((option) => option.code === code);
  if (found) return optionWord(found, language);
  return HAS_ARABIC.test(code) || /\s/.test(code)
    ? code
    : t('m19CiUnnamedTerm');
}

/** Sums and limits arrive as a list of code and amount, or as an object of the same: one shape here. */
export function coverFigures(
  stored: unknown,
): { code: string; amount: string }[] {
  if (Array.isArray(stored)) {
    return stored
      .filter(
        (row): row is { code: string; amount: string | number } =>
          typeof row === 'object' && row !== null && 'code' in row,
      )
      .map((row) => ({ code: String(row.code), amount: String(row.amount) }));
  }
  if (stored === null || typeof stored !== 'object') return [];
  return Object.entries(stored)
    .filter(([, v]) => typeof v === 'string' || typeof v === 'number')
    .map(([code, v]) => ({ code, amount: String(v) }));
}

/** The same, as a quotation stores its limits: each under its own name. None typed is none stated. */
export function limitsByName(
  limits: readonly { code: string; amount: string }[],
): Record<string, string> | undefined {
  const named = limits
    .map((l) => [l.code.trim(), l.amount.trim()] as const)
    .filter(([name, amount]) => name !== '' && amount !== '');
  return named.length === 0 ? undefined : Object.fromEntries(named);
}

/** Fils, as an integer: a sum of typed amounts is never a float's guess. */
export function fils(value: string | null | undefined): number {
  const n = Number((value ?? '').trim() === '' ? '0' : value);
  return Number.isFinite(n) ? Math.round(n * 1000) : 0;
}

export function changeWord(
  change: Pick<GateChange, 'isCancellation' | 'changeType'>,
  t: Translate,
): string {
  if (change.isCancellation) return t('m19CiChangeCancel');
  const key = (
    ENUM_LABEL.EndorsementChangeType as Record<string, TranslationKey>
  )[change.changeType];
  return key ? t(key) : t('m19CiChangeOther');
}

export function paperWord(doc: GateDocument, t: Translate): string {
  if (doc.purpose === 'POLICY_FILE') return t('m19CiPaperPolicy');
  if (doc.purpose === 'COMPANY_NOTICE') return t('m17CnPaper');
  if (doc.purpose === 'CHANGE_FILE') {
    return t(
      doc.uploadedBySide === 'OFFICE' ? 'm19CiPaperNotice' : 'm19CiPaperChange',
    );
  }
  return doc.label;
}

/** What the request's history says of a move that has no words of its own. */
export const EVENT_REASON: Record<string, TranslationKey> = {
  INFORMATION_ASKED: 'm19CiEvAsked',
  INFORMATION_ANSWERED: 'm19CiEvAnswered',
  APPLICATION_SENT: 'm19CiEvApplication',
  CHANGE_ASKED: 'm19CiEvChangeAsked',
  CHANGE_CONFIRMED: 'm19CiEvChangeConfirmed',
  CHANGE_REFUSED: 'm19CiEvChangeRefused',
  AMENDMENT_AGREED: 'm19CiEvAgreed',
  COMPANY_NOTICE_SENT: 'm17CnEvSent',
  COMPANY_NOTICE_RECORDED: 'm17CnEvRecorded',
  COMPANY_NOTICE_DECLINED: 'm17CnEvDeclined',
};
