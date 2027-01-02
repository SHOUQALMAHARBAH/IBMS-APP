'use client';

import { useEffect, useState } from 'react';
import {
  getTemporaryCodes,
  giveTemporaryPermissions,
  type TemporaryChoices,
} from '../../lib/access-request/access-request-api';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import { cfFormStyle } from '../claim/claim-follow.styles';
import {
  ChoiceField,
  NoteField,
  PanelSubmit,
  useAct,
} from '../employee/staff-form';
import { Form, Note, SidePanel, SkeletonList } from '../ui';
import { PermissionsPick } from './PermissionsPick';
import { REASON_MIN, personWord } from './access-words';

/** Permissions given to one person until a day, after which they end by themselves. */
export function GivePanel({
  choices,
  lastDay,
  onClose,
  onSaved,
}: {
  choices: TemporaryChoices;
  lastDay: string;
  onClose: () => void;
  onSaved: (untilDay: string) => void;
}) {
  const { t, language } = useLanguage();
  const { busy, error, setError, run } = useAct('c1rGiveError');
  const [userId, setUserId] = useState('');
  const [offered, setOffered] = useState<{
    of: string;
    codes: string[];
  } | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [untilDay, setUntilDay] = useState('');
  const [reason, setReason] = useState('');
  // What he may be given is what he does not hold, so it is asked again for each person.
  const mayHave = offered?.of === userId ? offered.codes : null;

  useEffect(() => {
    if (userId === '') return;
    let gone = false;
    getTemporaryCodes(userId)
      .then((answer) => {
        if (!gone) setOffered({ of: userId, codes: answer.codes });
      })
      .catch((err: unknown) => {
        if (!gone) setError(actionErrorText(err, t, 'm12cLoadError'));
      });
    return () => {
      gone = true;
    };
  }, [userId, setError, t]);

  const save = () =>
    run(async () => {
      await giveTemporaryPermissions({
        userId,
        permissionCodes: codes,
        untilDay,
        reason: reason.trim(),
      });
      onSaved(untilDay);
    });

  return (
    <SidePanel
      open
      heading={t('c1rGiveTitle')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={error}
      testId="temporary-give-panel"
    >
      <Form
        style={cfFormStyle}
        labels={{
          userId: t('c1rFieldPerson'),
          permissionCodes: t('c1rFieldPermissions'),
          untilDay: t('c1rFieldUntil'),
          reason: t('c1rFieldWhy'),
        }}
        onValidSubmit={() => void save()}
      >
        <ChoiceField
          label={t('c1rFieldPerson')}
          name="userId"
          required
          value={userId}
          onChange={(next) => {
            setUserId(next);
            setCodes([]);
            setError(null);
          }}
          options={choices.people.map((person) => ({
            value: person.id,
            label: personWord(
              person.name,
              [person.position, person.department],
              language,
            ),
          }))}
          emptyLabel={t('c1rChoose')}
          testId="temporary-person"
        />
        {userId === '' ? null : mayHave === null ? (
          error ? null : (
            <SkeletonList rows={1} label={t('commonLoading')} />
          )
        ) : mayHave.length === 0 ? (
          <Note tone="neutral">{t('c1rHoldsAll')}</Note>
        ) : (
          <PermissionsPick
            codes={mayHave}
            selected={codes}
            onSelect={setCodes}
            untilDay={untilDay}
            onUntilDay={setUntilDay}
            lastDay={lastDay}
            hint={t('c1rFieldPermissionsHint')}
          />
        )}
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
        {mayHave?.length === 0 ? null : (
          <PanelSubmit
            label={t('c1rGiveSave')}
            busy={busy}
            testId="temporary-give-save"
          />
        )}
      </Form>
    </SidePanel>
  );
}
