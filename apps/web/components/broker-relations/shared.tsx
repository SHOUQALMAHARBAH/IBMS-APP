'use client';

import { useId, useState, type InputHTMLAttributes } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { saveBlob } from '../../lib/download-blob';
import type { TranslationKey } from '../../lib/i18n/translations';
import type {
  BrokerInsurerName,
  BrokerLine,
  BrokerPaper,
} from '../../lib/broker-relations/broker-relations-api';
import { legalDisplayName } from '../../lib/i18n/names';
import {
  Button,
  Field,
  FilterBar,
  Form,
  Hint,
  PickList,
  Select,
  TextInput,
} from '../ui';
import { FieldError } from '../ui/Field';
import { FileChoice } from '../ui/FileChoice';
import {
  brLabelStyle,
  brPickFieldStyle,
  brRequiredMarkStyle,
} from './broker-relations.styles';

/** The upload ceiling is the store's own (2 MiB); the accepted kinds are the api's. */
export const PAPER_ACCEPT = 'application/pdf,image/png,image/jpeg';

/** A company's name in the reader's language — the Arabic one wherever it exists. */
export function insurerName(
  insurer: BrokerInsurerName,
  language: 'AR' | 'EN',
): string {
  // The one function every screen names a company through.
  return legalDisplayName(insurer, language);
}

export function lineName(line: BrokerLine, language: 'AR' | 'EN'): string {
  return language === 'AR' ? line.nameAr : line.nameEn;
}

export function linesText(
  lines: readonly BrokerLine[],
  language: 'AR' | 'EN',
): string {
  return lines
    .map((line) => lineName(line, language))
    .join(language === 'AR' ? '، ' : ', ');
}

/**
 * A create button says «+ …»; the panel it opens is headed by the same words WITHOUT the sign.
 * One sentence, drawn twice — never a second key that could drift from the first.
 */
export function withoutPlusSign(label: string): string {
  return label.replace(/^\+\s*/u, '');
}

/**
 * One or more insurance lines, ticked by name from the office's own list.
 *
 * MODULE 13 LEFTOVER 2 — this was a native multiple select, which asks for Ctrl to choose a
 * second line, and a phone has no Ctrl. It is the shared searchable list of check boxes: a tap
 * ticks a line and a second tap unticks it.
 *
 * ⚠️ A list of check boxes has no `required` the browser can enforce, so the caller says when
 * the reader has asked to save (`showRequired`) and an empty choice is refused in a sentence
 * under the list — marked on the list itself and described to it, as a refused box is.
 */
export function LinesField({
  label,
  hint,
  lines,
  value,
  onChange,
  showRequired,
  testId,
}: {
  label: string;
  hint?: string;
  lines: readonly BrokerLine[];
  value: string[];
  onChange: (next: string[]) => void;
  /** True once the reader pressed save: an empty choice then says so. */
  showRequired: boolean;
  testId: string;
}) {
  const { t, language } = useLanguage();
  const id = useId();
  const refused = showRequired && value.length === 0;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = refused ? `${id}-error` : undefined;
  return (
    <div style={brPickFieldStyle} data-lines-field={testId}>
      {/* A drawn label: `PickList`'s own `label` names the list for a screen reader only. */}
      <span style={brLabelStyle}>
        {label}
        <span aria-hidden="true" style={brRequiredMarkStyle}>
          *
        </span>
      </span>
      <PickList
        multiple
        label={label}
        searchLabel={t('m13LinesSearch')}
        searchPlaceholder={t('m13LinesSearch')}
        noMatchesLabel={t('commonNoMatches')}
        options={lines.map((line) => ({
          value: line.id,
          label: lineName(line, language),
        }))}
        selected={value}
        onChange={onChange}
        selectionSummary={t('roleMatrixSelectedCount', {
          count: value.length,
          total: lines.length,
        })}
        testId={testId}
        invalid={refused}
        describedBy={
          [hintId, errorId].filter(Boolean).join(' ') || undefined
        }
      />
      {hint && hintId ? <Hint id={hintId}>{hint}</Hint> : null}
      {refused && errorId ? (
        <FieldError id={errorId}>{t('m13LinesRequired')}</FieldError>
      ) : null}
    </div>
  );
}

/** One insurance line. */
export function LineField({
  label,
  lines,
  value,
  onChange,
  testId,
}: {
  label: string;
  lines: readonly BrokerLine[];
  value: string;
  onChange: (next: string) => void;
  testId: string;
}) {
  const { t, language } = useLanguage();
  return (
    <Field label={label} name="lineId" required>
      {(props) => (
        <Select
          {...props}
          name="lineId"
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={testId}
        >
          <option value="">{t('m10ChooseOne')}</option>
          {lines.map((line) => (
            <option key={line.id} value={line.id}>
              {lineName(line, language)}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

export function InsurerField({
  label,
  insurers,
  value,
  onChange,
  testId,
}: {
  label: string;
  insurers: readonly BrokerInsurerName[];
  value: string;
  onChange: (next: string) => void;
  testId: string;
}) {
  const { t, language } = useLanguage();
  return (
    <Field label={label} name="insurerId" required>
      {(props) => (
        <Select
          {...props}
          name="insurerId"
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={testId}
        >
          <option value="">{t('m10ChooseOne')}</option>
          {insurers.map((insurer) => (
            <option key={insurer.id} value={insurer.id}>
              {insurerName(insurer, language)}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

/** A file box: the shared chooser, under a label, claiming its own name for a refusal. */
export function PaperField({
  label,
  hint,
  name,
  required = false,
  file,
  onChoose,
  testId,
}: {
  label: string;
  hint?: string;
  name: string;
  required?: boolean;
  file: File | null;
  onChoose: (file: File | null) => void;
  testId: string;
}) {
  return (
    <Field label={label} name={name} hint={hint} required={required}>
      {(props) => (
        <FileChoice
          control={props as InputHTMLAttributes<HTMLInputElement>}
          name={name}
          required={required}
          accept={PAPER_ACCEPT}
          file={file}
          onChoose={onChoose}
          testId={testId}
        />
      )}
    </Field>
  );
}

/**
 * Opens a stored paper. The download is asked for only on the press, and a refusal is said
 * beside the button — never as a page that stops working.
 */
export function PaperButton({
  paper,
  label,
  fetchPaper,
  testId,
}: {
  paper: BrokerPaper;
  label: string;
  fetchPaper: (documentId: string) => Promise<Blob>;
  testId: string;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span>
      <Button
        variant="secondary"
        size="sm"
        loading={busy}
        onClick={() => {
          setBusy(true);
          setError(null);
          fetchPaper(paper.documentId)
            .then((blob) => saveBlob(blob, paper.fileName))
            .catch((err: unknown) =>
              setError(actionErrorText(err, t, 'm13PaperOpenError')),
            )
            .finally(() => setBusy(false));
        }}
        data-testid={testId}
      >
        {label}
      </Button>
      {error ? <span role="alert"> {error}</span> : null}
    </span>
  );
}

/**
 * The search above a list of this module: the customer's name, SUBMITTED — the server searches
 * and pages, so nothing is filtered on a keystroke and nothing is filtered in the browser.
 *
 * It keeps its own draft; the page learns the word only when the reader asks for the search.
 * An emptied box, searched, is the whole list again.
 */
export function CustomerNameSearch({
  onSearch,
  testId,
  labelKey = 'm13SearchByCustomer',
}: {
  onSearch: (term: string) => void;
  testId: string;
  /** What the box searches, where that is not a customer's name. */
  labelKey?: TranslationKey;
}) {
  const { t } = useLanguage();
  const [draft, setDraft] = useState('');
  return (
    <Form
      labels={{ search: t(labelKey) }}
      onValidSubmit={() => onSearch(draft.trim())}
      data-testid={testId}
    >
      <FilterBar
        actions={
          <Button
            type="submit"
            variant="secondary"
            data-testid={`${testId}-submit`}
          >
            {t('commonSearch')}
          </Button>
        }
      >
        <Field label={t(labelKey)} name="search">
          {(props) => (
            <TextInput
              {...props}
              name="search"
              type="search"
              dir="auto"
              maxLength={120}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              data-testid={`${testId}-box`}
            />
          )}
        </Field>
      </FilterBar>
    </Form>
  );
}
