'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import {
  createDsr,
  DSR_INTAKE_CHANNELS,
  DSR_OTHER_SUBJECT_KINDS,
  DSR_REQUEST_TEXT_MAX_LENGTH,
  DSR_REQUEST_TEXT_MIN_LENGTH,
  DSR_REQUESTER_CAPACITIES,
  DSR_TYPES,
  type DsrOtherSubjectKind,
  type DsrRequesterCapacity,
} from '../../lib/pdpl/dsr-api';
import { cfStackStyle } from '../claim/claim-follow.styles';
import {
  CheckRow,
  ChoiceField,
  PanelSubmit,
  TextField,
  useAct,
} from '../employee/staff-form';
import { PaperUpload } from '../paper/PaperUpload';
import { ErrorState, Field, Form, Select, TextArea } from '../ui';
import { EntitySearch } from '../ui/EntitySearch';

const NAME_MAX = 200;

/** A request as it arrives: whose data, who asks and by what paper, what he asked and how it came. */
export function DsrNewRequestForm({
  onSaved,
}: {
  onSaved: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const act = useAct('dsrActionError');
  const [whose, setWhose] = useState<'CUSTOMER' | DsrOtherSubjectKind>(
    'CUSTOMER',
  );
  const [customerId, setCustomerId] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [capacity, setCapacity] =
    // Opened again by the bell for the paper that somebody left in it.
    useState<DsrRequesterCapacity | ''>(
      useSearchParams().get('log') === 'by-another' ? '' : 'SELF',
    );
  const [askerName, setAskerName] = useState('');
  const [paper, setPaper] = useState<UploadedPaper | null>(null);
  const [type, setType] = useState<string>(DSR_TYPES[0]!);
  const [requestText, setRequestText] = useState('');
  // The channel a request most often arrives through here. A blank first option in a required list is
  // a box somebody submits without reading.
  const [intakeChannel, setIntakeChannel] = useState<string>('WEBSITE_FORM');
  const [referNow, setReferNow] = useState(true);

  const choice = <V extends string>(
    name: string,
    label: string,
    value: V,
    onChange: (next: V) => void,
    options: readonly { value: V; label: string }[],
  ) => (
    <Field label={label} name={name}>
      {(props) => (
        <Select
          {...props}
          name={name}
          value={value}
          onChange={(e) => onChange(e.target.value as V)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );

  async function save() {
    await createDsr({
      ...(whose === 'CUSTOMER'
        ? { customerId: customerId.trim() }
        : { otherSubjectKind: whose, otherSubjectName: subjectName.trim() }),
      ...(capacity === 'SELF' || capacity === '' || paper === null
        ? {}
        : {
            requesterCapacity: capacity,
            requesterName: askerName.trim(),
            authorityPaperId: paper.id,
          }),
      type,
      requestText: requestText.trim(),
      intakeChannel,
      referToOfficer: referNow,
    });
    await onSaved();
  }

  return (
    <Form
      labels={{
        customerId: t('dsrCustomerIdLabel'),
        otherSubjectName: t('c1pDsrSubjectName'),
        requesterCapacity: t('c1pDsrWhoAsks'),
        requesterName: t('c1pDsrAskerName'),
        authorityPaperId: t('c1pDsrAuthorityPaper'),
        type: t('dsrTypeLabel'),
        requestText: t('dsrRequestTextLabel'),
        intakeChannel: t('dsrChannelLabel'),
      }}
      onValidSubmit={() => void act.run(save)}
      style={cfStackStyle}
      data-testid="dsr-form"
    >
      {act.error ? <ErrorState title={act.error} /> : null}
      {choice('subjectIs', t('c1pDsrWhose'), whose, setWhose, [
        { value: 'CUSTOMER', label: t('c1pDsrOfCustomer') },
        ...DSR_OTHER_SUBJECT_KINDS.map((value) => ({
          value,
          label: t(ENUM_LABEL.DsrOtherSubjectKind[value]),
        })),
      ])}
      {whose === 'CUSTOMER' ? (
        <EntitySearch
          kind="dataSubject"
          name="customerId"
          value={customerId}
          onChange={setCustomerId}
          label={t('dsrCustomerIdLabel')}
          required
        />
      ) : (
        <TextField
          label={t('c1pDsrSubjectName')}
          name="otherSubjectName"
          required
          maxLength={NAME_MAX}
          value={subjectName}
          onChange={setSubjectName}
          testId="dsr-subject-name"
        />
      )}
      <ChoiceField
        label={t('c1pDsrWhoAsks')}
        name="requesterCapacity"
        required
        value={capacity}
        onChange={setCapacity}
        options={DSR_REQUESTER_CAPACITIES.map((value) => ({
          value,
          label: t(ENUM_LABEL.DsrRequesterCapacity[value]),
        }))}
        emptyLabel={t('c1pChoose')}
        testId="dsr-who-asks"
      />
      {capacity === 'SELF' ? null : (
        <>
          <TextField
            label={t('c1pDsrAskerName')}
            name="requesterName"
            required
            maxLength={NAME_MAX}
            value={askerName}
            onChange={setAskerName}
            testId="dsr-asker-name"
          />
          <PaperUpload
            label={`${t('c1pDsrAuthorityPaper')} — ${t('c1pDsrAuthorityHint')}`}
            name="authorityPaperId"
            required
            value={paper}
            onChange={setPaper}
            formAddress="/dsr?log=by-another"
            testId="dsr-authority"
          />
        </>
      )}
      {choice(
        'type',
        t('dsrTypeLabel'),
        type,
        setType,
        DSR_TYPES.map((value) => ({
          value,
          label: t(ENUM_LABEL.DsrType[value]),
        })),
      )}
      <Field label={t('dsrRequestTextLabel')} name="requestText" required>
        {(props) => (
          <TextArea
            {...props}
            name="requestText"
            value={requestText}
            onChange={(e) => setRequestText(e.target.value)}
            rows={3}
            required
            minLength={DSR_REQUEST_TEXT_MIN_LENGTH}
            maxLength={DSR_REQUEST_TEXT_MAX_LENGTH}
          />
        )}
      </Field>
      {choice(
        'intakeChannel',
        t('dsrChannelLabel'),
        intakeChannel,
        setIntakeChannel,
        DSR_INTAKE_CHANNELS.map((value) => ({
          value,
          label: t(ENUM_LABEL.DsrIntakeChannel[value]),
        })),
      )}
      <CheckRow
        checked={referNow}
        onChange={setReferNow}
        testId="dsr-refer-now"
      >
        {t('c1pDsrReferNow')}
      </CheckRow>
      <PanelSubmit
        label={t('dsrLogButton')}
        busy={act.busy}
        testId="dsr-save"
      />
    </Form>
  );
}
