'use client';

import { useState, type InputHTMLAttributes } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { saveBlob } from '../../lib/download-blob';
import type {
  BrokerInsurerName,
  BrokerLine,
  BrokerPaper,
} from '../../lib/broker-relations/broker-relations-api';
import { legalDisplayName } from '../../lib/i18n/names';
import { Button, Field, Select } from '../ui';
import { FileChoice } from '../ui/FileChoice';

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

/** One or more insurance lines, chosen by name from the office's own list. */
export function LinesField({
  label,
  hint,
  lines,
  value,
  onChange,
  testId,
}: {
  label: string;
  hint?: string;
  lines: readonly BrokerLine[];
  value: string[];
  onChange: (next: string[]) => void;
  testId: string;
}) {
  const { language } = useLanguage();
  return (
    <Field label={label} name="lineIds" hint={hint} required>
      {(props) => (
        <Select
          {...props}
          name="lineIds"
          multiple
          required
          size={6}
          value={value}
          onChange={(e) =>
            onChange(Array.from(e.target.selectedOptions).map((o) => o.value))
          }
          data-testid={testId}
        >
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
