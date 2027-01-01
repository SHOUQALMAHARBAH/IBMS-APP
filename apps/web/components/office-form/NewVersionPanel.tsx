'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLanguage } from '../../lib/i18n/language-context';
import { newFormVersion } from '../../lib/office-form/office-form-api';
import { brPanelStackStyle } from '../broker-relations/broker-relations.styles';
import { cfQuietStyle } from '../claim/claim-follow.styles';
import { PanelSubmit, useAct } from '../employee/staff-form';
import { StateButtons } from '../finance/money-list';
import { Form, SidePanel } from '../ui';
import { FormFileBox } from './FormFileBox';
import { versionPath } from './paths';

/** A change is a new version: of the one in use, or of another file. Both open the review. */
export function NewVersionPanel({
  formId,
  canCopy,
  onClose,
}: {
  formId: string;
  canCopy: boolean;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const act = useAct('c1fActError');
  const [from, setFrom] = useState<'IN_USE' | 'FILE'>(
    canCopy ? 'IN_USE' : 'FILE',
  );
  const [file, setFile] = useState<File | null>(null);
  return (
    <SidePanel
      open
      heading={t('c1fNewVersionHeading')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={act.error}
      testId="office-form-version-panel"
    >
      <Form
        labels={{ file: t('c1fFile') }}
        onValidSubmit={() =>
          void act.run(async () => {
            router.push(
              versionPath(
                await newFormVersion(formId, from === 'FILE' ? file : null),
              ),
            );
          })
        }
        style={brPanelStackStyle}
      >
        <p style={cfQuietStyle}>{t('c1fNewVersionNote')}</p>
        {canCopy ? (
          <StateButtons
            label={t('c1fNewVersionHeading')}
            value={from}
            onChange={setFrom}
            options={[
              { value: 'IN_USE', label: t('c1fFromInUse') },
              { value: 'FILE', label: t('c1fFromFile') },
            ]}
            testId="office-form-version-from"
          />
        ) : null}
        {from === 'FILE' ? (
          <FormFileBox file={file} onChoose={setFile} />
        ) : (
          <p style={cfQuietStyle}>{t('c1fFromInUseHint')}</p>
        )}
        <PanelSubmit
          label={t('c1fMakeVersion')}
          busy={act.busy}
          testId="office-form-version-submit"
        />
      </Form>
    </SidePanel>
  );
}
