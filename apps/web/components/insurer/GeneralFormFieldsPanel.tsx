'use client';

import { useLanguage } from '../../lib/i18n/language-context';
import { formatDate, formatNumber } from '../../lib/i18n/format';
import type { GeneralFormOfLine } from '../../lib/insurer/general-form-api';
import {
  cfHeadingStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { SidePanel } from '../ui';
import { FormFieldsTable } from './FormFieldsBuilder';

/** What a line's form asks, and what every version before it asked. */
export function GeneralFormFieldsPanel({
  form,
  lineName,
  onClose,
}: {
  form: GeneralFormOfLine;
  lineName: string;
  onClose: () => void;
}) {
  const { t, language } = useLanguage();
  return (
    <SidePanel
      open
      onClose={onClose}
      heading={t('c2GfFieldsHeading', { الفرع: lineName })}
      closeLabel={t('commonClose')}
      testId="general-form-fields"
    >
      <div style={cfStackStyle}>
        {form.versions.map((version) => (
          <section
            key={version.id}
            style={cfStackStyle}
            data-form-version={version.version}
          >
            <h3 style={cfHeadingStyle}>
              {t(
                version.id === form.current?.id
                  ? 'c2GfVersionInUse'
                  : 'c2GfVersionBefore',
                { النسخة: formatNumber(version.version, language) },
              )}
            </h3>
            <p style={cfQuietStyle}>
              {t('c2GfVersionSource', {
                التاريخ: formatDate(version.createdAt, language),
                المرجع: version.sourceDocumentRef ?? t('c2GfNoSource'),
              })}
            </p>
            <FormFieldsTable fields={version.fields} />
          </section>
        ))}
      </div>
    </SidePanel>
  );
}
