'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  buildForm,
  uploadForm,
  type FormPurpose,
} from '../../lib/office-form/office-form-api';
import { brPanelStackStyle } from '../broker-relations/broker-relations.styles';
import { cfQuietStyle } from '../claim/claim-follow.styles';
import {
  ChoiceField,
  PanelSubmit,
  TextField,
  useAct,
} from '../employee/staff-form';
import { StateButtons } from '../finance/money-list';
import { Form, SidePanel } from '../ui';
import { FormFileBox, isScan } from './FormFileBox';
import { versionPath } from './paths';

/** A form of the office's own: from its paper, or written on the screen. Both open the review. */
export function NewFormPanel({
  open,
  purpose: firstPurpose,
  onClose,
}: {
  open: boolean;
  purpose: FormPurpose;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const act = useAct('c1fActError');
  const [name, setName] = useState('');
  const [purpose, setPurpose] = useState<FormPurpose | ''>(firstPurpose);
  const [how, setHow] = useState<'UPLOAD' | 'WRITE'>('UPLOAD');
  const [file, setFile] = useState<File | null>(null);

  const submit = () =>
    void act.run(async () => {
      if (purpose === '') return;
      if (how === 'WRITE') {
        const made = await buildForm({
          name,
          purpose,
          title: name,
          items: [
            {
              key: 'a001',
              kind: 'SECTION',
              label: t('c1fFirstSection'),
              hint: null,
              dataType: null,
              options: [],
              required: false,
              hidden: false,
              groupKey: null,
              grade: null,
              meaning: null,
              doubtAnswered: false,
            },
          ],
        });
        router.push(versionPath(made));
        return;
      }
      if (file === null) return;
      router.push(versionPath(await uploadForm({ name, purpose }, file)));
    });

  return (
    <SidePanel
      open={open}
      heading={t('c1fNewHeading')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={act.error}
      testId="office-form-new-panel"
    >
      <Form
        labels={{
          name: t('c1fName'),
          purpose: t('c1fPurpose'),
          file: t('c1fFile'),
        }}
        onValidSubmit={submit}
        style={brPanelStackStyle}
      >
        <TextField
          label={t('c1fName')}
          hint={t('c1fNameHint')}
          name="name"
          required
          maxLength={150}
          value={name}
          onChange={setName}
          testId="office-form-name"
        />
        <ChoiceField
          label={t('c1fPurpose')}
          hint={t(
            purpose === 'OPERATION'
              ? 'c1fPurposeOperationHint'
              : 'c1fPurposeApplicationHint',
          )}
          name="purpose"
          required
          value={purpose}
          onChange={setPurpose}
          options={[
            { value: 'APPLICATION', label: t('c1fPurposeApplication') },
            { value: 'OPERATION', label: t('c1fPurposeOperation') },
          ]}
          emptyLabel={t('m3Choose')}
          testId="office-form-purpose"
        />
        <StateButtons
          label={t('c1fHow')}
          value={how}
          onChange={setHow}
          options={[
            { value: 'UPLOAD', label: t('c1fHowUpload') },
            { value: 'WRITE', label: t('c1fHowWrite') },
          ]}
          testId="office-form-how"
        />
        {how === 'UPLOAD' ? (
          <FormFileBox
            file={file}
            onChoose={setFile}
            onWrite={() => setHow('WRITE')}
          />
        ) : (
          <p style={cfQuietStyle}>{t('c1fHowWriteHint')}</p>
        )}
        <PanelSubmit
          label={t(
            how === 'WRITE'
              ? 'c1fStartWriting'
              : isScan(file)
                ? 'c1fUploadPaper'
                : 'c1fUpload',
          )}
          busy={act.busy}
          testId="office-form-new-submit"
        />
      </Form>
    </SidePanel>
  );
}
