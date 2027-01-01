'use client';

import { useState } from 'react';
import {
  answersOf,
  boxName,
  valuesOf,
  type FormTemplate,
} from '../../lib/operation-form/operation-form';
import {
  DATA_CLASSIFICATIONS,
  DATA_SHARING_CHANNELS,
  needsSecureChannel,
  SECURE_CHANNELS,
  type DataClassification,
  type DataSharingApprovalFile,
  type DataSharingChannel,
  type DataSharingRequest,
} from '../../lib/pdpl/data-sharing-approval-api';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import { cfFormStyle } from '../claim/claim-follow.styles';
import {
  CheckRow,
  ChoiceField,
  NoteField,
  PanelSubmit,
  TextField,
} from '../employee/staff-form';
import { OperationFormFields } from '../operation-form/OperationFormFields';
import { Form } from '../ui';
import { EntitySearch } from '../ui/EntitySearch';

const PORTAL: DataSharingChannel = 'CBJ_REGULATORY_PORTAL';

/** PRIV-FRM-09 as its requester fills it: a new one, or the one the officer asked more about. */
export function DataSharingRequestForm({
  template,
  before,
  busy,
  onSend,
}: {
  template: FormTemplate;
  before: DataSharingApprovalFile | null;
  busy: boolean;
  onSend: (body: DataSharingRequest) => void;
}) {
  const { t } = useLanguage();
  const [values, setValues] = useState(() => valuesOf(before?.answers ?? []));
  const [vendorId, setVendorId] = useState(before?.vendorId ?? '');
  const [grade, setGrade] = useState<DataClassification | ''>(
    before?.classification ?? '',
  );
  const [noSafeWay, setNoSafeWay] = useState(
    before !== null && before.noSecureChannelReason !== null,
  );
  const [why, setWhy] = useState(before?.noSecureChannelReason ?? '');
  const [channel, setChannel] = useState<DataSharingChannel | ''>(
    before && before.noSecureChannelReason === null ? before.channel : '',
  );
  const [regulator, setRegulator] = useState(
    before?.isRegulatoryChannel ?? false,
  );
  const [verified, setVerified] = useState(before?.regulatorVerifiedHow ?? '');
  const [adviser, setAdviser] = useState('');

  const boxes = {
    ...template,
    // A party of the register is named by the register.
    boxes: template.boxes.filter(
      (box) => vendorId === '' || box.meaning !== 'sharing.recipient',
    ),
  };
  const safeOnly = needsSecureChannel(grade);
  const channels = safeOnly ? SECURE_CHANNELS : DATA_SHARING_CHANNELS;
  const chosen = channel !== '' && channels.includes(channel) ? channel : '';
  // What was verified already is one text, the adviser in it: it is corrected as it stands.
  const alreadyVerified =
    before !== null && before.regulatorVerifiedHow !== null;
  const mustVerify = regulator && (noSafeWay || chosen !== PORTAL);

  function send() {
    if (grade === '') return;
    onSend({
      vendorId: vendorId || undefined,
      classification: grade,
      ...(noSafeWay
        ? { noSecureChannelReason: why.trim() }
        : { channel: chosen || undefined }),
      isRegulatoryChannel: regulator,
      regulatorVerifiedHow: !mustVerify
        ? undefined
        : alreadyVerified
          ? verified.trim()
          : t('c1vShVerifiedWith', {
              الطريقة: verified.trim(),
              الاسم: adviser.trim(),
            }),
      answers: answersOf(
        boxes,
        values,
        before?.answers.filter((a) => a.covered).map((a) => a.key),
      ),
    });
  }

  return (
    <Form
      labels={{
        ...Object.fromEntries(
          boxes.boxes.map((b) => [boxName(b.key), b.label]),
        ),
        vendorId: t('dsaVendorLabel'),
        classification: t('dsaClassificationLabel'),
        channel: t('dsaChannelLabel'),
        noSecureChannelReason: t('c1vShNoChannelWhy'),
        regulatorVerifiedHow: t('c1vShVerified'),
        adviser: t('c1vShAdviser'),
      }}
      onValidSubmit={send}
      style={cfFormStyle}
      data-testid="dsa-form"
    >
      <EntitySearch
        kind="vendor"
        name="vendorId"
        value={vendorId}
        onChange={setVendorId}
        label={t('dsaVendorLabel')}
      />
      <OperationFormFields
        template={boxes}
        values={values}
        onChange={(key, value) =>
          setValues((now) => ({ ...now, [key]: value }))
        }
      />
      <ChoiceField<DataClassification>
        label={t('dsaClassificationLabel')}
        hint={t('c1vShClassHint')}
        name="classification"
        required
        value={grade}
        onChange={setGrade}
        options={DATA_CLASSIFICATIONS.map((c) => ({
          value: c,
          label: t(ENUM_LABEL.DataClassification[c]),
        }))}
        emptyLabel={t('m10ChooseOne')}
        testId="dsa-classification"
      />
      {noSafeWay ? null : (
        <ChoiceField<DataSharingChannel>
          label={t('dsaChannelLabel')}
          hint={safeOnly ? t('c1vShChannelHint') : undefined}
          name="channel"
          required
          value={chosen}
          onChange={setChannel}
          options={channels.map((c) => ({
            value: c,
            label: t(ENUM_LABEL.DataSharingChannel[c]),
          }))}
          emptyLabel={t('m10ChooseOne')}
          testId="dsa-channel"
        />
      )}
      <CheckRow
        checked={noSafeWay}
        onChange={setNoSafeWay}
        testId="dsa-no-channel"
      >
        {t('c1vShNoChannel')}
      </CheckRow>
      {noSafeWay ? (
        <NoteField
          label={t('c1vShNoChannelWhy')}
          hint={t('c1vShNoChannelHint')}
          name="noSecureChannelReason"
          required
          minLength={10}
          value={why}
          onChange={setWhy}
          testId="dsa-no-channel-why"
        />
      ) : null}
      <CheckRow
        checked={regulator}
        onChange={setRegulator}
        testId="dsa-regulator"
      >
        {t('c1vShRegulator')}
      </CheckRow>
      {mustVerify ? (
        <>
          <NoteField
            label={t('c1vShVerified')}
            hint={t('c1vShVerifiedHint')}
            name="regulatorVerifiedHow"
            required
            minLength={10}
            value={verified}
            onChange={setVerified}
            testId="dsa-verified"
          />
          {alreadyVerified ? null : (
            <TextField
              label={t('c1vShAdviser')}
              name="adviser"
              required
              maxLength={200}
              value={adviser}
              onChange={setAdviser}
              testId="dsa-adviser"
            />
          )}
        </>
      ) : null}
      <PanelSubmit label={t('c1vShSend')} busy={busy} testId="dsa-send" />
    </Form>
  );
}
