'use client';

import { useState } from 'react';
import {
  askForAccess,
  getRequestChoices,
} from '../../lib/access-request/access-request-api';
import { roleDisplayName } from '../../lib/admin/role-display-name';
import { useLanguage } from '../../lib/i18n/language-context';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import { cfFormStyle } from '../claim/claim-follow.styles';
import {
  ChoiceField,
  NoteField,
  PanelSubmit,
  useAct,
} from '../employee/staff-form';
import {
  LoadFailed,
  useTabData,
  type TabRefusal,
} from '../regulatory-returns/shared';
import { Field, Form, Note, PickList, SidePanel, SkeletonList } from '../ui';
import { PermissionsPick } from './PermissionsPick';
import { REASON_MIN, personWord } from './access-words';

const refusal: TabRefusal = (t) =>
  permissionRefusal(t, 'c1rAccessRefusal', 'access.request');

/** A manager asks for an employee of his own department: a lasting role, or permissions until a day. */
export function AskPanel({
  employeeId: asked,
  onClose,
  onSaved,
}: {
  /** From the employee's own page. */
  employeeId: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, language } = useLanguage();
  const {
    data,
    error: loadError,
    reload,
  } = useTabData(getRequestChoices, refusal);
  const { busy, error, run } = useAct('c1rAskError');
  const [employeeId, setEmployeeId] = useState(asked ?? '');
  const [what, setWhat] = useState<'ROLES' | 'PERMISSIONS' | ''>('');
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [codes, setCodes] = useState<string[]>([]);
  const [untilDay, setUntilDay] = useState('');
  const [reason, setReason] = useState('');

  const employees = data?.employees ?? [];
  const notHis =
    asked !== null && data !== null && !employees.some((e) => e.id === asked);
  const chosen = employees.some((e) => e.id === employeeId) ? employeeId : '';

  const save = () =>
    run(async () => {
      await askForAccess({
        employeeId: chosen,
        reason: reason.trim(),
        ...(what === 'ROLES'
          ? { roleIds }
          : { permissionCodes: codes, untilDay }),
      });
      onSaved();
    });

  return (
    <SidePanel
      open
      heading={t('c1rAskTitle')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={error}
      testId="access-ask-panel"
    >
      {loadError ? (
        <LoadFailed
          message={loadError}
          onRetry={() => void reload()}
          testId="access-ask-error"
        />
      ) : data === null ? (
        <SkeletonList rows={4} label={t('commonLoading')} />
      ) : data.department === null ? (
        <Note tone="warning" data-testid="access-ask-no-department">
          {t('c1rNoDepartment')}
        </Note>
      ) : employees.length === 0 ? (
        <Note tone="neutral" data-testid="access-ask-nobody">
          {t('c1rNobodyInDepartment')}
        </Note>
      ) : (
        <Form
          style={cfFormStyle}
          labels={{
            employeeId: t('c1rFieldEmployee'),
            what: t('c1rFieldWhat'),
            roleIds: t('c1rFieldRoles'),
            permissionCodes: t('c1rFieldPermissions'),
            untilDay: t('c1rFieldUntil'),
            reason: t('c1rFieldWhy'),
          }}
          onValidSubmit={() => void save()}
        >
          {notHis ? (
            <Note tone="warning" data-testid="access-ask-not-his">
              {t('c1rDrAskOther')}
            </Note>
          ) : null}
          <ChoiceField
            label={t('c1rFieldEmployee')}
            hint={t('c1rFieldEmployeeHint', { القسم: data.department })}
            name="employeeId"
            required
            value={chosen}
            onChange={setEmployeeId}
            options={employees.map((e) => ({
              value: e.id,
              label: personWord(
                e.name,
                [e.position, e.hasAccount ? null : t('c1rNoAccountYet')],
                language,
              ),
            }))}
            emptyLabel={t('c1rChoose')}
            testId="access-employee"
          />
          <ChoiceField
            label={t('c1rFieldWhat')}
            name="what"
            required
            value={what}
            onChange={setWhat}
            options={[
              { value: 'ROLES' as const, label: t('c1rWhatRoles') },
              ...(data.lastDay === null
                ? []
                : [
                    {
                      value: 'PERMISSIONS' as const,
                      label: t('c1rWhatPermissions'),
                    },
                  ]),
            ]}
            emptyLabel={t('c1rChoose')}
            testId="access-what"
          />
          {what === 'ROLES' ? (
            <Field label={t('c1rFieldRoles')} name="roleIds" required>
              {(props) => (
                <PickList
                  label={t('c1rFieldRoles')}
                  name="roleIds"
                  required
                  multiple
                  options={data.roles.map((role) => ({
                    value: role.id,
                    label: roleDisplayName(role, t, language) ?? role.name,
                  }))}
                  selected={roleIds}
                  onChange={setRoleIds}
                  invalid={props['aria-invalid']}
                  describedBy={props['aria-describedby']}
                  testId="access-roles"
                />
              )}
            </Field>
          ) : null}
          {what === 'PERMISSIONS' && data.lastDay !== null ? (
            <PermissionsPick
              codes={data.codes}
              selected={codes}
              onSelect={setCodes}
              untilDay={untilDay}
              onUntilDay={setUntilDay}
              lastDay={data.lastDay}
            />
          ) : null}
          <NoteField
            label={t('c1rFieldWhy')}
            hint={t('c1rFieldWhyHint')}
            name="reason"
            required
            minLength={REASON_MIN}
            value={reason}
            onChange={setReason}
            testId="access-reason"
          />
          <PanelSubmit
            label={t('c1rSendRequest')}
            busy={busy}
            testId="access-ask-save"
          />
        </Form>
      )}
    </SidePanel>
  );
}
