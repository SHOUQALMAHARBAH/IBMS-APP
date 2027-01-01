'use client';

import { useLanguage } from '../../lib/i18n/language-context';
import { Button, Field, Note } from '../ui';
import { FileChoice } from '../ui/FileChoice';
import { cfTightStackStyle } from '../claim/claim-follow.styles';

const ACCEPT = '.docx,.docm,.doc,.pdf,.png,.jpg,.jpeg';
const MAX_BYTES = 2 * 1024 * 1024;

/** A page with no boxes in it that can be read: kept as it is, to be printed and attached. */
export const isScan = (file: File | null): boolean =>
  file !== null && /\.(pdf|png|jpe?g)$/i.test(file.name);

/** The paper of a form. What the system cannot do with it is said the moment it is chosen. */
export function FormFileBox({
  file,
  onChoose,
  onWrite,
}: {
  file: File | null;
  onChoose: (file: File | null) => void;
  /** The way on for a paper that cannot be read, where this form may be written instead. */
  onWrite?: () => void;
}) {
  const { t } = useLanguage();
  const waiting =
    file === null
      ? ''
      : /\.doc$/i.test(file.name)
        ? t('c1fOldWord')
        : file.size > MAX_BYTES
          ? t('drWordFormFileTooLarge')
          : '';
  return (
    <div style={cfTightStackStyle}>
      <Field
        label={t('c1fFile')}
        name="file"
        hint={t('c1fFileHint')}
        error={waiting || undefined}
        required
      >
        {(props) => (
          <FileChoice
            control={props}
            name="file"
            accept={ACCEPT}
            required
            file={file}
            onChoose={onChoose}
            waiting={waiting}
            testId="office-form-file"
          />
        )}
      </Field>
      {isScan(file) ? (
        <Note tone="warning" role="status" data-testid="office-form-scan">
          <strong>{t('c1fScanHeading')}</strong> {t('c1fScanBody')}
          {onWrite ? (
            <span>
              {' '}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onWrite}
                data-testid="office-form-write-instead"
              >
                {t('c1fScanWrite')}
              </Button>
            </span>
          ) : null}
        </Note>
      ) : null}
    </div>
  );
}
