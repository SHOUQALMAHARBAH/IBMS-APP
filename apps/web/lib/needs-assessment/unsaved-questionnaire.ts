import type { EditableQuestion, QuestionnaireKind } from './questionnaire-api';

/**
 * What was changed in a questionnaire and not saved waits here while another screen is looked at.
 *
 * ⛔ In this page's memory, which outlives a sign-out. So it is given back only to whoever changed it: the next
 * person on this browser would save somebody else's questions under his own name.
 */
const unsaved = new Map<
  QuestionnaireKind,
  { userId: string; basedOn: number; questions: EditableQuestion[] }
>();

export function keepUnsaved(
  kind: QuestionnaireKind,
  draft: { userId: string; basedOn: number; questions: EditableQuestion[] },
): void {
  unsaved.set(kind, draft);
}

export function dropUnsaved(kind: QuestionnaireKind): void {
  unsaved.delete(kind);
}

/** His own, where no colleague published a newer version since: saving it over that one would be refused. */
export function takeUnsaved(
  kind: QuestionnaireKind,
  now: { userId: string; current: number },
): { questions: EditableQuestion[] | null; newerVersion: boolean } {
  const kept = unsaved.get(kind);
  if (!kept) return { questions: null, newerVersion: false };
  const his = kept.userId === now.userId;
  if (his && kept.basedOn === now.current) {
    return { questions: kept.questions, newerVersion: false };
  }
  unsaved.delete(kind);
  return { questions: null, newerVersion: his };
}
