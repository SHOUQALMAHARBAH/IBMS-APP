import type {
  DpiaAssessment,
  DpiaBox,
  DpiaLevel,
  DpiaLikelihood,
  DpiaMeasure,
  DpiaMeasureEffect,
  DpiaMissing,
  DpiaRisk,
  DpiaSection,
  DpiaSeverity,
} from './dpia-assessment-api';
import type { TranslationKey } from '../i18n/translations';

/**
 * MODULE 11 item 9 — what a reader typed and has not saved, kept apart from what is saved.
 *
 * The form is long and is saved section by section. A box shows the typed text where there is one and
 * the saved text otherwise, so a save, a refusal or a colleague's newer version never wipes what was
 * typed.
 */

export type DpiaSectionId =
  | 'intro'
  | 'parties'
  | 'need'
  | 'processing'
  | 'consultation'
  | 'compliance'
  | 'risks'
  | 'measures'
  | 'signatures';

export interface SectionShape {
  id: DpiaSectionId;
  labelKey: TranslationKey;
  boxes: readonly DpiaBox[];
  table?: 'risks' | 'measures';
}

/** The form's own order. */
export const DPIA_SECTIONS: readonly SectionShape[] = [
  { id: 'intro', labelKey: 'm11dTabIntro', boxes: [] },
  {
    id: 'parties',
    labelKey: 'm11dTabParties',
    boxes: [
      'controllerName',
      'subject',
      'controllerPhones',
      'controllerEmail',
      'officerName',
      'officerPhones',
      'officerEmail',
    ],
  },
  { id: 'need', labelKey: 'm11dTabNeed', boxes: ['need'] },
  {
    id: 'processing',
    labelKey: 'm11dTabProcessing',
    boxes: [
      'processingNature',
      'processingScope',
      'processingContext',
      'processingPurposes',
    ],
  },
  {
    id: 'consultation',
    labelKey: 'm11dTabConsultation',
    boxes: ['consultation'],
  },
  {
    id: 'compliance',
    labelKey: 'm11dTabCompliance',
    boxes: ['complianceProcedures'],
  },
  { id: 'risks', labelKey: 'm11dTabRisks', boxes: [], table: 'risks' },
  { id: 'measures', labelKey: 'm11dTabMeasures', boxes: [], table: 'measures' },
  { id: 'signatures', labelKey: 'm11dTabSignatures', boxes: [] },
];

/** A row while it is written: a closed list starts unanswered, never on its first value. */
export interface RiskDraft {
  description: string;
  likelihood: '' | DpiaLikelihood;
  severity: '' | DpiaSeverity;
  result: '' | DpiaLevel;
}
export interface MeasureDraft {
  riskNature: string;
  measures: string;
  effect: '' | DpiaMeasureEffect;
  residualRisk: '' | DpiaLevel;
  approved: '' | 'YES' | 'NO';
}
export const EMPTY_RISK: RiskDraft = {
  description: '',
  likelihood: '',
  severity: '',
  result: '',
};
export const EMPTY_MEASURE: MeasureDraft = {
  riskNature: '',
  measures: '',
  effect: '',
  residualRisk: '',
  approved: '',
};

export interface DpiaEdits {
  text: Partial<Record<DpiaBox, string>>;
  risks: RiskDraft[] | null;
  measures: MeasureDraft[] | null;
}
export const NO_EDITS: DpiaEdits = { text: {}, risks: null, measures: null };

export function shownText(
  record: DpiaAssessment,
  edits: DpiaEdits,
  box: DpiaBox,
): string {
  return edits.text[box] ?? record[box] ?? '';
}
export function shownRisks(
  record: DpiaAssessment,
  edits: DpiaEdits,
): RiskDraft[] {
  return edits.risks ?? record.risks;
}
export function shownMeasures(
  record: DpiaAssessment,
  edits: DpiaEdits,
): MeasureDraft[] {
  return (
    edits.measures ??
    record.measures.map((m) => ({ ...m, approved: m.approved ? 'YES' : 'NO' }))
  );
}

export function isUnsaved(
  record: DpiaAssessment,
  edits: DpiaEdits,
  { boxes, table }: SectionShape,
): boolean {
  return (
    boxes.some(
      (b) => edits.text[b] !== undefined && edits.text[b] !== (record[b] ?? ''),
    ) ||
    (table !== undefined && edits[table] !== null)
  );
}

/** What one section sends. The browser has already refused an unanswered list of a row. */
export function sectionBody(
  record: DpiaAssessment,
  edits: DpiaEdits,
  { boxes, table }: SectionShape,
): DpiaSection {
  if (table === 'risks')
    return { risks: shownRisks(record, edits) as DpiaRisk[] };
  if (table === 'measures')
    return {
      measures: shownMeasures(record, edits).map(
        (m) => ({ ...m, approved: m.approved === 'YES' }) as DpiaMeasure,
      ),
    };
  return Object.fromEntries(
    boxes.map((b) => [b, shownText(record, edits, b).trim()]),
  );
}

export function withoutSection(
  edits: DpiaEdits,
  { boxes, table }: SectionShape,
): DpiaEdits {
  const text = { ...edits.text };
  for (const b of boxes) delete text[b];
  return { ...edits, text, ...(table ? { [table]: null } : {}) };
}

/** What a colleague saved in the very boxes this reader is still typing in. */
export interface DpiaTheirs {
  text: Partial<Record<DpiaBox, string>>;
  risks: boolean;
  measures: boolean;
}
export const NOTHING_OF_THEIRS: DpiaTheirs = {
  text: {},
  risks: false,
  measures: false,
};

export function writtenByOthers(
  opened: DpiaAssessment,
  latest: DpiaAssessment,
  edits: DpiaEdits,
): DpiaTheirs {
  const text: DpiaTheirs['text'] = {};
  for (const box of Object.keys(edits.text) as DpiaBox[]) {
    const theirs = latest[box] ?? '';
    if (theirs !== (opened[box] ?? '') && theirs !== edits.text[box])
      text[box] = theirs;
  }
  const changed = (table: 'risks' | 'measures') =>
    edits[table] !== null &&
    JSON.stringify(opened[table]) !== JSON.stringify(latest[table]);
  return { text, risks: changed('risks'), measures: changed('measures') };
}

/** The sections that still have an empty box, in the form's order. */
export function sectionsMissing(
  missing: readonly DpiaMissing[],
): SectionShape[] {
  return DPIA_SECTIONS.filter(
    (s) =>
      s.boxes.some((b) => missing.some((m) => m === b)) ||
      (s.table !== undefined && missing.includes(s.table)),
  );
}

/**
 * Kept in memory only, for this person and this assessment, while he looks at another screen. ⛔ Not
 * in the browser's storage: the form is about people.
 */
const askBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault();
const UNSAVED = new Map<string, { opened: DpiaAssessment; edits: DpiaEdits }>();
const slot = (userId: string, id: string) => `${userId}:${id}`;

export function keepUnsaved(
  userId: string,
  opened: DpiaAssessment,
  edits: DpiaEdits,
): void {
  if (DPIA_SECTIONS.some((s) => isUnsaved(opened, edits, s)))
    UNSAVED.set(slot(userId, opened.id), { opened, edits });
  else UNSAVED.delete(slot(userId, opened.id));
  // Closing or reloading the tab is the one way out this memory does not survive, and it can happen
  // on any screen: so the browser asks for as long as something is unsaved, not only on the form.
  if (UNSAVED.size > 0)
    window.addEventListener('beforeunload', askBeforeLeaving);
  else window.removeEventListener('beforeunload', askBeforeLeaving);
}
export function keptUnsaved(userId: string, id: string) {
  return UNSAVED.get(slot(userId, id)) ?? null;
}
