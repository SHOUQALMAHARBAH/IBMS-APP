'use client';

import { useCallback, useState } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { textIsolate } from '../../lib/i18n/bidi';
import { formatList, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  getHandOverOptions,
  HANDED_KINDS,
  type HandedKind,
  type NewHandOver,
} from '../../lib/staff/work-hand-over-api';
import {
  cfFormStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { ChoiceField, NoteField, PanelSubmit } from '../employee/staff-form';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import { DateField, Field, Form, Note, PickList, SkeletonList } from '../ui';
import { todayForDateInput } from '../ui/Field';
import { HANDED_WORD, useHandedName } from './handed-words';

/** Whose work, to whom, from which day to which, and all of it or what he chose. */
export function HandOverForm({
  busy,
  onSave,
}: {
  busy: boolean;
  onSave: (body: NewHandOver) => void;
}) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const nameOf = useHandedName();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [startsOn, setStartsOn] = useState(todayForDateInput());
  const [endsOn, setEndsOn] = useState('');
  const [which, setWhich] = useState<'ALL' | 'SOME' | ''>('');
  const [chosen, setChosen] = useState<Partial<Record<HandedKind, string[]>>>(
    {},
  );
  const [note, setNote] = useState('');
  const [pressed, setPressed] = useState(false);
  const whose = from === '' || from === user?.id ? undefined : from;
  const read = useCallback(() => getHandOverOptions(whose), [whose]);
  const { data, failed, reload } = useMoneyData(read, 'c2HoLoadError');

  if (failed !== null) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  }
  const records = HANDED_KINDS.flatMap((kind) =>
    (chosen[kind] ?? []).map((recordId) => ({ kind, recordId })),
  );
  const offered = HANDED_KINDS.filter((kind) => data.work[kind].length > 0);
  const missing = which === 'SOME' && records.length === 0;
  const colleague = data.colleagues.find((p) => p.id === to);
  // Said before it is saved: otherwise he finds a name he cannot press.
  const closed = offered.filter(
    (kind) =>
      colleague?.cannotOpen.includes(kind) &&
      (which === 'ALL' || (chosen[kind] ?? []).length > 0),
  );
  const labels = {
    fromUserId: t('c2HoWhose'),
    toUserId: t('c2HoColleague'),
    startsOn: t('c2HoStart'),
    endsOn: t('c2HoEndDay'),
    which: t('c2HoWhich'),
    note: t('c2HoNote'),
  };

  return (
    <Form
      labels={labels}
      style={cfFormStyle}
      onValidSubmit={() => {
        setPressed(true);
        if (missing) return;
        onSave({
          ...(whose === undefined ? {} : { fromUserId: whose }),
          toUserId: to,
          startsOn,
          endsOn,
          everything: which === 'ALL',
          ...(which === 'SOME' ? { records } : {}),
          ...(note.trim() === '' ? {} : { note: note.trim() }),
        });
      }}
    >
      {data.people.length > 0 ? (
        <ChoiceField
          label={labels.fromUserId}
          name="fromUserId"
          value={from}
          onChange={(next) => {
            setFrom(next);
            setTo('');
            setChosen({});
          }}
          options={data.people.map((p) => ({ value: p.id, label: p.name }))}
          emptyLabel={t('c2HoMine')}
          testId="hand-over-whose"
        />
      ) : null}
      {data.colleagues.length === 0 ? (
        <Note tone="warning">{t('c2HoNoColleague')}</Note>
      ) : (
        <ChoiceField
          label={labels.toUserId}
          name="toUserId"
          required
          value={to}
          onChange={setTo}
          options={data.colleagues.map((p) => ({ value: p.id, label: p.name }))}
          emptyLabel={t('c2HoChooseColleague')}
          testId="hand-over-to"
        />
      )}
      <DateField
        label={labels.startsOn}
        name="startsOn"
        value={startsOn}
        onChange={setStartsOn}
        required
        testId="hand-over-start"
      />
      <DateField
        label={labels.endsOn}
        name="endsOn"
        value={endsOn}
        onChange={setEndsOn}
        min={startsOn === '' ? undefined : startsOn}
        required
        hint={t('c2HoEndHint')}
        testId="hand-over-last-day"
      />
      <ChoiceField
        label={labels.which}
        name="which"
        required
        value={which}
        onChange={setWhich}
        options={[
          { value: 'ALL', label: t('c2HoAll') },
          { value: 'SOME', label: t('c2HoSome') },
        ]}
        emptyLabel={t('m16oChoose')}
        testId="hand-over-which"
      />
      {which !== 'SOME' ? null : offered.length === 0 ? (
        <Note tone="warning">{t('c2HoNothingOpen')}</Note>
      ) : (
        <div style={cfStackStyle}>
          <p style={cfQuietStyle}>{t('c2HoCustomerComes')}</p>
          {offered.map((kind) => (
            <Field
              key={kind}
              label={t('m16eLvKindCount', {
                النوع: t(HANDED_WORD[kind]),
                العدد: formatNumber(data.work[kind].length, language),
              })}
            >
              {() => (
                <PickList
                  label={t(HANDED_WORD[kind])}
                  multiple
                  options={data.work[kind].map((item) => ({
                    value: item.id,
                    label: nameOf(item),
                  }))}
                  selected={chosen[kind] ?? []}
                  onChange={(next) =>
                    setChosen((now) => ({ ...now, [kind]: next }))
                  }
                  testId={`hand-over-pick-${kind}`}
                />
              )}
            </Field>
          ))}
          {pressed && missing ? (
            <Note
              tone="warning"
              role="alert"
              data-testid="hand-over-none-chosen"
            >
              {t('c2HoChooseOne')}
            </Note>
          ) : null}
        </div>
      )}
      <NoteField
        label={labels.note}
        hint={t('c2HoNoteHint')}
        name="note"
        maxLength={500}
        value={note}
        onChange={setNote}
        testId="hand-over-note"
      />
      {colleague && closed.length > 0 ? (
        <Note tone="warning" role="status" data-testid="hand-over-cannot-open">
          {t('c2HoCannotOpen', {
            الاسم: textIsolate(colleague.name),
            السجلات: formatList(
              closed.map((kind) => t(HANDED_WORD[kind])),
              language,
            ),
          })}
        </Note>
      ) : null}
      <p style={cfQuietStyle}>{t('c2HoNoPermission')}</p>
      <PanelSubmit label={t('c2HoSave')} busy={busy} testId="hand-over-save" />
    </Form>
  );
}
