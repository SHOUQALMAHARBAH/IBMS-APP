'use client';

import { useState } from 'react';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import type {
  DataSet,
  DataSetBody,
} from '../../lib/supporting-operations/data-inventory-api';
import {
  DATA_CLASSIFICATIONS,
  type DataClassification,
} from '../../lib/supporting-operations/information-asset-api';
import { cfFormStyle } from '../claim/claim-follow.styles';
import { ChoiceField, PanelSubmit, TextField } from '../employee/staff-form';
import { Form } from '../ui';
import { DepartmentField } from './OwnerDepartment';

/** PRIV-STD-02, annex B — what the standard asks of every set of data. */
export function DataSetForm({
  before,
  busy,
  onSave,
}: {
  before: DataSet | null;
  busy: boolean;
  onSave: (body: DataSetBody) => void;
}) {
  const { t } = useLanguage();
  const [name, setName] = useState(before?.name ?? '');
  const [department, setDepartment] = useState(
    before?.ownerDepartment?.id ?? '',
  );
  const [grade, setGrade] = useState<DataClassification | ''>(
    before?.classification ?? '',
  );
  const [place, setPlace] = useState(before?.storageLocation ?? '');
  const [size, setSize] = useState(before?.approximateSize ?? '');
  return (
    <Form
      labels={{
        name: t('c1vSetName'),
        ownerDepartmentId: t('c1vOwnerDepartment'),
        classification: t('c1vSetGrade'),
        storageLocation: t('c1vSetPlace'),
        approximateSize: t('c1vSetSize'),
      }}
      onValidSubmit={() => {
        if (grade === '') return;
        onSave({
          name: name.trim(),
          ownerDepartmentId: department || undefined,
          classification: grade,
          storageLocation: place.trim(),
          approximateSize: size.trim(),
        });
      }}
      style={cfFormStyle}
      data-testid="data-set-form"
    >
      <TextField
        label={t('c1vSetName')}
        hint={t('c1vSetNameHint')}
        name="name"
        required
        maxLength={200}
        value={name}
        onChange={setName}
        testId="data-set-name"
      />
      <DepartmentField value={department} onChange={setDepartment} />
      <ChoiceField
        label={t('c1vSetGrade')}
        name="classification"
        required
        value={grade}
        onChange={setGrade}
        options={DATA_CLASSIFICATIONS.map((value) => ({
          value,
          label: t(ENUM_LABEL.DataClassification[value]),
        }))}
        emptyLabel={t('m10ChooseOne')}
        testId="data-set-grade"
      />
      <TextField
        label={t('c1vSetPlace')}
        hint={t('c1vSetPlaceHint')}
        name="storageLocation"
        required
        maxLength={300}
        value={place}
        onChange={setPlace}
        testId="data-set-place"
      />
      <TextField
        label={t('c1vSetSize')}
        hint={t('c1vSetSizeHint')}
        name="approximateSize"
        required
        maxLength={100}
        value={size}
        onChange={setSize}
        testId="data-set-size"
      />
      <PanelSubmit
        label={t(before ? 'commonSave' : 'c1vSetAdd')}
        busy={busy}
        testId="data-set-save"
      />
    </Form>
  );
}
