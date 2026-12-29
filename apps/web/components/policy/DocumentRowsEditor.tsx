'use client';

import type { Dispatch, SetStateAction } from 'react';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import {
  DATA_CLASSIFICATION_OPTIONS,
  DOCUMENT_CATEGORY_OPTIONS,
  type DataClassification,
  type DocumentCategory,
  type PolicyDocumentInput,
} from '../../lib/policy/policy-api';
import { PaperUpload } from '../paper/PaperUpload';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { documentRowStyle } from './contract.styles';

/** One row of the editor: what the paper is, and the file once it is uploaded. */
export interface DocumentRow {
  /** The row itself, whatever its place: an upload that ends writes to the row it began in. */
  id: string;
  category: DocumentCategory;
  classification: DataClassification;
  paper: UploadedPaper | null;
}

let rowsMade = 0;

export function emptyDocRow(): DocumentRow {
  return {
    id: `doc-row-${++rowsMade}`,
    category: 'POLICY',
    classification: 'CONFIDENTIAL',
    paper: null,
  };
}

/** The rows whose file is uploaded, as the api takes them. */
export function filedPapers(
  rows: readonly DocumentRow[],
): PolicyDocumentInput[] {
  return rows.flatMap(({ paper, category, classification }) =>
    paper === null ? [] : [{ category, classification, paperId: paper.id }],
  );
}

/**
 * Field name → the reader's own label, for every row this editor is drawing.
 *
 * The label numbers the row, so the sentence under the box names the box the reader looks at.
 */
export function documentRowLabels(
  rows: readonly DocumentRow[],
  t: ReturnType<typeof useLanguage>['t'],
): Record<string, string> {
  return Object.fromEntries(
    rows.map((_, i) => [`docPaper${i}`, t('m7PaperOfRow', { n: i + 1 })]),
  );
}

export function DocumentRowsEditor({
  rows,
  setRows,
  required = false,
  formAddress,
}: {
  rows: DocumentRow[];
  setRows: Dispatch<SetStateAction<DocumentRow[]>>;
  /** Where the form these rows stand in is opened: see `PaperUpload`. Ids and fixed words only. */
  formAddress?: string;
  /**
   * Whether every row drawn must be filled in.
   *
   * ⛔ FALSE BY DEFAULT, AND THAT IS NOT TIMIDITY — the issuance form mounts this editor for
   * documents that are genuinely optional at issuance, and a blanket `required` would refuse to
   * issue a policy with no file attached. The ATTACH act is the one whose whole purpose is a
   * document, so it is the one that asks.
   */
  required?: boolean;
}) {
  const { t } = useLanguage();
  function update(id: string, patch: Partial<DocumentRow>) {
    setRows((now) => now.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }
  return (
    <div>
      {rows.map((row, i) => (
        <div key={row.id} style={documentRowStyle}>
          <Select
            aria-label={t('policyDocCategoryAria', { n: i + 1 })}
            value={row.category}
            onChange={(e) =>
              update(row.id, { category: e.target.value as DocumentCategory })
            }
          >
            {DOCUMENT_CATEGORY_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {t(ENUM_LABEL.DocumentCategory[c])}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t('policyDocClassificationAria', { n: i + 1 })}
            value={row.classification}
            onChange={(e) =>
              update(row.id, {
                classification: e.target.value as DataClassification,
              })
            }
          >
            {DATA_CLASSIFICATION_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {t(ENUM_LABEL.DataClassification[c])}
              </option>
            ))}
          </Select>
          <PaperUpload
            label={t('m7PaperOfRow', { n: i + 1 })}
            name={`docPaper${i}`}
            required={required}
            value={row.paper}
            onChange={(paper) => update(row.id, { paper })}
            formAddress={formAddress}
            testId={`policy-doc-paper-${i}`}
          />
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setRows((now) => now.filter((r) => r.id !== row.id))}
          >
            {t('policyRemoveDocRowButton')}
          </Button>
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={() => setRows((now) => [...now, emptyDocRow()])}
      >
        {t('policyAddDocumentButton')}
      </Button>
    </div>
  );
}
