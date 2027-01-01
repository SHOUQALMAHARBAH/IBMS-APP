'use client';

import type { ReactNode } from 'react';
import type { RefusedLine } from '../../lib/ledger/ledger-api';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { Field, Note } from '../ui';
import { FileChoice } from '../ui/FileChoice';
import { Ltr } from '../ui/Ltr';
import { StoredFileButton } from '../module12/Module12bShared';

/** Nothing of the file was taken: each line that stopped it, with all that is wrong with it. */
export function RefusedLines<Problem extends string>({
  result,
  words,
  testId,
}: {
  result: { read: number; refused: RefusedLine<Problem>[] };
  words: Record<Problem, TranslationKey>;
  testId: string;
}) {
  const { t } = useLanguage();
  return (
    <section style={cfStackStyle} data-testid={testId}>
      <Note tone="warning" role="alert">
        {t('m14sImportRefused', {
          العدد: String(result.refused.length),
          الكل: String(result.read),
        })}
      </Note>
      {result.refused.map((row) => (
        <div key={row.line} style={cfCardStyle} data-refused={row.line}>
          <h3 style={cfHeadingStyle}>
            {t('m14sImportLine', { السطر: String(row.line) })}{' '}
            {row.code ? (
              <>
                <Ltr>{row.code}</Ltr>{' '}
              </>
            ) : null}
            <bdi>{row.name}</bdi>
          </h3>
          {row.reasons.map((reason) => (
            <p key={reason} style={cfLineStyle} data-problem={reason}>
              {t(words[reason])}
            </p>
          ))}
        </div>
      ))}
    </section>
  );
}

/** The template to download, and the box the written file goes in. */
export function TemplateAndFile({
  template,
  fileName,
  fetchFile,
  file,
  onChoose,
  testId,
}: {
  template: string;
  fileName: string;
  fetchFile: () => Promise<Blob>;
  file: File | null;
  onChoose: (file: File | null) => void;
  testId: string;
}): ReactNode {
  const { t } = useLanguage();
  return (
    <>
      <div>
        <StoredFileButton
          label={template}
          fileName={fileName}
          fetchFile={fetchFile}
          testId={`${testId}-template`}
        />
      </div>
      <Field
        label={t('m14sImportFile')}
        hint={t('m14sImportHint')}
        name="file"
        required
      >
        {(props) => (
          <FileChoice
            control={props}
            name="file"
            accept=".xlsx"
            required
            file={file}
            onChoose={onChoose}
            testId={`${testId}-file`}
          />
        )}
      </Field>
    </>
  );
}
