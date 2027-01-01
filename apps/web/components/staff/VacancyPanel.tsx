'use client';

import { useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  fillVacancy,
  openVacancy,
  recordCentralBankNotice,
  recordVacancyExtension,
  setVacancySubstitute,
  withdrawVacancy,
  type OfficeStaffView,
  type OfficeVacancy,
  type VacantPost,
} from '../../lib/staff/office-staff-api';
import {
  DateField,
  Field,
  Form,
  Note,
  Select,
  SidePanel,
  TextArea,
  TextInput,
} from '../ui';
import { cfFormStyle, cfLineStyle } from '../claim/claim-follow.styles';
import { LinesField, PaperField } from '../broker-relations/shared';
import { PersonField, SaveButton } from './form-pieces';
import { POST_LABEL } from './office-staff-words';

/*
 * MODULE 16 items 8 and 9 — the six acts on a vacant post, one form each, in one side panel.
 *
 * ⛔ THE SYSTEM TELLS THE CENTRAL BANK NOTHING. The office records the day it told it and the
 * paper it told it with; the days of the terms and the longest extension are the api's.
 */

export type VacancyPanelKind =
  | { act: 'open' }
  | {
      act: 'substitute' | 'notice' | 'extension' | 'fill' | 'withdraw';
      row: OfficeVacancy;
    };

const HEADING: Record<VacancyPanelKind['act'], TranslationKey> = {
  open: 'm16oNewVacancy',
  substitute: 'm16oActSubstitute',
  notice: 'm16oActNotice',
  extension: 'm16oActExtension',
  fill: 'm16oActFill',
  withdraw: 'm16oActWithdraw',
};

const POSTS: readonly VacantPost[] = [
  'BUSINESS_MANAGER',
  'PRACTITIONER',
  'STAFF_MEMBER',
];
const REASON_MIN = 10;

export function VacancyPanel({
  panel,
  view,
  onClose,
  onSaved,
}: {
  panel: VacancyPanelKind;
  view: OfficeStaffView;
  onClose: () => void;
  onSaved: (view: OfficeStaffView) => void;
}) {
  const { t, language } = useLanguage();
  const [post, setPost] = useState<VacantPost | ''>('');
  const [on, setOn] = useState('');
  const [personId, setPersonId] = useState('');
  const [lineKeys, setLineKeys] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [days, setDays] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const row = panel.act === 'open' ? null : panel.row;
  const people = view.people ?? [];
  const asksLines = post !== '' && post !== 'STAFF_MEMBER';

  function send(): Promise<OfficeStaffView> | null {
    if (panel.act === 'open') {
      if (post === '') return null;
      // The lines are a list of check boxes: their own refusal is drawn under them.
      if (asksLines && lineKeys.length === 0) return null;
      return openVacancy({
        post,
        vacantSince: on,
        formerEmployeeId: personId || undefined,
        lineKeys: asksLines ? lineKeys : [],
        reason: reason.trim(),
      });
    }
    const id = panel.row.id;
    switch (panel.act) {
      case 'substitute':
        return setVacancySubstitute(
          id,
          personId === '' ? {} : { employeeId: personId, since: on },
          personId === '' ? null : file,
        );
      case 'notice':
        return recordCentralBankNotice(id, on, file);
      case 'extension':
        return recordVacancyExtension(id, { on, days: Number(days) }, file);
      case 'fill':
        return fillVacancy(id, { on, employeeId: personId || undefined }, file);
      case 'withdraw':
        return withdrawVacancy(id, reason.trim());
    }
  }

  async function save() {
    setAttempted(true);
    const request = send();
    if (request === null) return;
    setBusy(true);
    setError(null);
    try {
      onSaved(await request);
    } catch (err) {
      setError(actionErrorText(err, t, 'm16oActionError'));
    } finally {
      setBusy(false);
    }
  }

  const labels: Record<string, string> = {
    post: t('m16oFieldPost'),
    vacantSince: t('m16oFieldVacantSince'),
    reason: t(
      panel.act === 'withdraw' ? 'm16oFieldWithdrawReason' : 'm16oFieldReason',
    ),
    since: t('m16oFieldSubstituteSince'),
    noticeOn: t('m16oFieldNoticeOn'),
    extensionOn: t('m16oFieldExtensionOn'),
    days: t('m16oFieldExtensionDays'),
    filledOn: t('m16oFieldFilledOn'),
    noticePaper: t('m16oFieldNoticePaper'),
    extensionPaper: t('m16oFieldExtensionPaper'),
  };

  const reasonField = (
    <Field
      label={labels.reason}
      name="reason"
      required
      hint={t('m16oFieldReasonHint')}
    >
      {(props) => (
        <TextArea
          {...props}
          name="reason"
          dir="auto"
          rows={3}
          required
          minLength={REASON_MIN}
          maxLength={1000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          data-testid="os-field-reason"
        />
      )}
    </Field>
  );

  /** Every day of a vacancy is on or after the day it began, and none is in the future. */
  const day = (name: string, label: string, hint?: string) => (
    <DateField
      label={label}
      name={name}
      value={on}
      onChange={setOn}
      notFuture
      min={row?.vacantSince}
      required
      hint={hint}
      testId={`os-field-${name}`}
    />
  );

  function fields() {
    switch (panel.act) {
      case 'open':
        return (
          <>
            <Field label={labels.post} name="post" required>
              {(props) => (
                <Select
                  {...props}
                  name="post"
                  required
                  value={post}
                  onChange={(e) => setPost(e.target.value as VacantPost | '')}
                  data-testid="os-field-post"
                >
                  <option value="">{t('m16oChoose')}</option>
                  {POSTS.map((key) => (
                    <option key={key} value={key}>
                      {t(POST_LABEL[key])}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {day(
              'vacantSince',
              labels.vacantSince,
              t('m16oFieldVacantSinceHint'),
            )}
            <PersonField
              label={t('m16oFieldFormer')}
              hint={t('m16oFieldFormerHint')}
              name="formerEmployeeId"
              emptyLabel={t('m16oChoose')}
              people={[...people, ...(view.leavers ?? [])]}
              value={personId}
              onChange={setPersonId}
              testId="os-field-former"
            />
            {asksLines ? (
              <LinesField
                label={t('m16oFieldLines')}
                hint={t('m16oFieldLinesHint')}
                lines={(view.lines ?? []).map((line) => ({
                  id: line.key,
                  nameAr: line.nameAr,
                  nameEn: line.nameEn,
                }))}
                value={lineKeys}
                onChange={setLineKeys}
                showRequired={attempted}
                testId="os-field-lines"
              />
            ) : null}
            {reasonField}
          </>
        );
      case 'substitute':
        return (
          <>
            <PersonField
              label={t('m16oFieldSubstitute')}
              name="employeeId"
              emptyLabel={t('m16oFieldNobody')}
              people={people.filter((p) => p.id !== row?.former?.id)}
              value={personId}
              onChange={setPersonId}
              testId="os-field-substitute"
            />
            {personId === '' ? null : (
              <>
                {day('since', labels.since)}
                <PaperField
                  label={t('m16oFieldSubstitutePaper')}
                  hint={t('m16oFieldSubstitutePaperHint')}
                  name="substitutePaper"
                  file={file}
                  onChoose={setFile}
                  testId="os-field-paper"
                />
              </>
            )}
          </>
        );
      case 'notice':
        return (
          <>
            <Note tone="info">{t('m16oNoticeOnce')}</Note>
            {day('noticeOn', labels.noticeOn)}
            <PaperField
              label={labels.noticePaper}
              name="noticePaper"
              required
              file={file}
              onChoose={setFile}
              testId="os-field-paper"
            />
          </>
        );
      case 'extension':
        return (
          <>
            {day('extensionOn', labels.extensionOn)}
            <Field
              label={labels.days}
              name="days"
              required
              hint={t('m16oFieldExtensionDaysHint', {
                الأقصى: view.figures.extensionDays,
              })}
            >
              {(props) => (
                <TextInput
                  {...props}
                  name="days"
                  type="number"
                  inputMode="numeric"
                  required
                  min={1}
                  max={view.figures.extensionDays}
                  step={1}
                  value={days}
                  onChange={(e) => setDays(e.target.value)}
                  data-testid="os-field-days"
                />
              )}
            </Field>
            <PaperField
              label={labels.extensionPaper}
              name="extensionPaper"
              required
              file={file}
              onChoose={setFile}
              testId="os-field-paper"
            />
          </>
        );
      case 'fill':
        return (
          <>
            {day('filledOn', labels.filledOn)}
            <PersonField
              label={t('m16oFieldFilledBy')}
              hint={t('m16oFieldFilledByHint')}
              name="employeeId"
              emptyLabel={t('m16oChoose')}
              people={people}
              value={personId}
              onChange={setPersonId}
              testId="os-field-filled-by"
            />
            <PaperField
              label={t('m16oFieldFillingPaper')}
              hint={t('m16oFieldOptional')}
              name="fillingPaper"
              file={file}
              onChoose={setFile}
              testId="os-field-paper"
            />
          </>
        );
      case 'withdraw':
        return (
          <>
            <Note tone="info">{t('m16oWithdrawNote')}</Note>
            {reasonField}
          </>
        );
    }
  }

  return (
    <SidePanel
      open
      heading={t(HEADING[panel.act]).replace(/^\+\s*/u, '')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      testId="os-vacancy-panel"
      error={error}
    >
      <Form
        labels={labels}
        style={cfFormStyle}
        onValidSubmit={() => void save()}
      >
        {row === null ? null : (
          <p style={cfLineStyle}>
            {t(POST_LABEL[row.post])}
            {' — '}
            {t('m16oVacantSince', {
              التاريخ: formatDate(row.vacantSince, language),
            })}
          </p>
        )}
        {fields()}
        <SaveButton
          label={t(panel.act === 'withdraw' ? 'm16oWithdrawAct' : 'commonSave')}
          busy={busy}
          testId="os-vacancy-save"
        />
      </Form>
    </SidePanel>
  );
}
