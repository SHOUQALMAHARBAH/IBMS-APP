/** What an operation's form asks a person: `operation-form.config.ts` on the api is the authority. */
export interface FormBox {
  key: string;
  section: string | null;
  label: string;
  hint: string | null;
  dataType:
    | 'TEXT'
    | 'LONG_TEXT'
    | 'NUMBER'
    | 'DATE'
    | 'CHOICE'
    | 'CHOICES'
    | 'YES_NO'
    | 'TICK';
  options: string[];
  required: boolean;
  meaning: string | null;
}

export interface FormTemplate {
  name: string;
  boxes: FormBox[];
  /** What stays on the paper: a signature picture, a table of the office's own, an attachment. */
  byHand: string[];
}

export interface FormAnswer {
  key: string;
  section: string | null;
  label: string;
  meaning: string | null;
  value: string | null;
  /** Graded at the top: that it is filled is said, and not what it says. */
  covered: boolean;
}

export type FormValues = Readonly<Record<string, string>>;

export const boxName = (key: string) => `answer-${key}`;

/** What is typed already, for a paper that is opened again. */
export function valuesOf(answers: readonly FormAnswer[]): FormValues {
  return Object.fromEntries(answers.map((a) => [a.key, a.value ?? '']));
}

/** A covered answer that was left alone is not sent: sending it empty would take it away. */
export function answersOf(
  template: FormTemplate,
  values: FormValues,
  covered: readonly string[] = [],
): { key: string; value: string }[] {
  return template.boxes
    .map((box) => ({ key: box.key, value: (values[box.key] ?? '').trim() }))
    .filter((a) => a.value !== '' || !covered.includes(a.key));
}
