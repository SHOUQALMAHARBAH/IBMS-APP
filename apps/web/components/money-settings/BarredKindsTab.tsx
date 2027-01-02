'use client';

import { useState } from 'react';
import {
  addBarredKind,
  changeBarredKind,
  listBarredKinds,
  type BarredKind,
  type BarredKindInput,
  type BarredKindLine,
} from '../../lib/finance/money-api';
import { useLanguage } from '../../lib/i18n/language-context';
import { lineDisplayName } from '../../lib/i18n/names';
import {
  cfCardStyle,
  cfFormStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { CheckRow, PanelSubmit, TextField } from '../employee/staff-form';
import { useMoneyAct } from '../finance/money-act';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import { moneyHeadStyle, moneyNameStyle } from '../finance/money.styles';
import { Badge, Button, Form, Note, SidePanel, SkeletonList } from '../ui';
import { withHeld } from '../../lib/reference/stopped';

const lineWord = (line: BarredKindLine, language: 'AR' | 'EN') =>
  lineDisplayName(
    { insuranceLine: line.nameEn, insuranceLineAr: line.nameAr },
    language,
  );

/** The api reads this kind from the policy itself (`isGroupMedical`), so no line is ever tied to it. */
const GROUP_MEDICAL_LETTER = 'ي';

/**
 * MODULE 8 item 10 — the kinds of insurance whose premium the instrument says a broker does not collect.
 * The eleven are the instrument's own words; which of the office's lines each covers is the office's, and
 * a premium on one of them asks for the declaration.
 */
export function BarredKindsTab() {
  const { t, language } = useLanguage();
  const act = useMoneyAct('m8MsFailed');
  const [editing, setEditing] = useState<BarredKind | 'new' | null>(null);
  const { data, failed, reload } = useMoneyData(
    listBarredKinds,
    'm8BkLoadError',
  );
  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={6} label={t('commonLoading')} />;
  }
  const open = (next: BarredKind | 'new') => {
    act.setError(null);
    setEditing(next);
  };
  return (
    <div style={cfStackStyle} data-testid="barred-kinds">
      <p style={cfQuietStyle}>{t('m8BkIntro')}</p>
      <div style={cfRowStyle}>
        <Button
          variant="secondary"
          onClick={() => open('new')}
          data-testid="barred-kind-add"
        >
          {t('m8BkAdd')}
        </Button>
      </div>
      {data.kinds.map((kind) => (
        <article
          key={kind.id}
          style={cfCardStyle}
          data-barred-kind={kind.letter ?? 'own'}
        >
          <div style={moneyHeadStyle}>
            <h2 style={moneyNameStyle}>
              <bdi>{kind.nameAr}</bdi>
            </h2>
            {kind.inForce ? null : (
              <Badge tone="neutral">{t('m8BkNotInForce')}</Badge>
            )}
          </div>
          <p style={cfLineStyle}>
            {kind.lines.length === 0
              ? t(
                  kind.letter === GROUP_MEDICAL_LETTER
                    ? 'm9BkGroupMedical'
                    : 'm8BkNoLines',
                )
              : kind.lines
                  .map((line) => lineWord(line, language))
                  .join(language === 'AR' ? '، ' : ', ')}
          </p>
          <div style={cfRowStyle}>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => open(kind)}
              aria-label={t('m8BkEditNamed', { النوع: kind.nameAr })}
              data-barred-kind-edit={kind.letter ?? kind.id}
            >
              {t('m8BkEdit')}
            </Button>
          </div>
        </article>
      ))}
      <SidePanel
        open={editing !== null}
        heading={t(editing === 'new' ? 'm8BkAdd' : 'm8BkEdit')}
        closeLabel={t('commonClose')}
        onClose={() => setEditing(null)}
        error={act.error}
        testId="barred-kind-panel"
      >
        {editing === null ? null : (
          <KindForm
            key={editing === 'new' ? 'new' : editing.id}
            kind={editing === 'new' ? null : editing}
            choices={data.choices}
            busy={act.busy}
            onSend={(input) =>
              void act.run(async () => {
                if (editing === 'new') await addBarredKind(input);
                else await changeBarredKind(editing.id, input);
                setEditing(null);
                act.say(t('m8BkSaved'));
                await reload();
              })
            }
          />
        )}
      </SidePanel>
      {act.toast}
    </div>
  );
}

function KindForm({
  kind,
  choices,
  busy,
  onSend,
}: {
  kind: BarredKind | null;
  choices: readonly BarredKindLine[];
  busy: boolean;
  onSend: (input: BarredKindInput) => void;
}) {
  const { t, language } = useLanguage();
  const [nameAr, setNameAr] = useState(kind?.nameAr ?? '');
  const [inForce, setInForce] = useState(kind?.inForce ?? true);
  const [chosen, setChosen] = useState<readonly string[]>(
    () => kind?.lines.map((line) => line.id) ?? [],
  );
  // A line the kind already holds stays in the list after the provider stopped it.
  const listed = withHeld(choices, kind?.lines ?? []);
  const picked = listed.filter((line) => chosen.includes(line.id));
  const ids = (own: boolean) =>
    picked.filter((line) => line.own === own).map((line) => line.id);
  // The instrument's own eleven keep the instrument's words.
  const ownKind = kind === null || kind.letter === null;
  return (
    <Form
      labels={{ nameAr: t('m8BkName') }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSend({
          ...(ownKind ? { nameAr: nameAr.trim() } : {}),
          ...(kind === null ? {} : { inForce }),
          insuranceLineIds: ids(false),
          officeInsuranceLineIds: ids(true),
        })
      }
    >
      {ownKind ? (
        <TextField
          label={t('m8BkName')}
          name="nameAr"
          required
          maxLength={200}
          value={nameAr}
          onChange={setNameAr}
          testId="barred-kind-name"
        />
      ) : (
        <>
          <p style={cfLineStyle}>
            <bdi>{kind.nameAr}</bdi>
          </p>
          <Note tone="info">{t('m8BkLawWords')}</Note>
        </>
      )}
      {kind === null ? null : (
        <CheckRow
          name="inForce"
          checked={inForce}
          onChange={setInForce}
          testId="barred-kind-in-force"
        >
          {t('m8BkInForce')}
        </CheckRow>
      )}
      <div role="group" aria-label={t('m8BkLines')} style={cfStackStyle}>
        <p style={cfLineStyle}>{t('m8BkLines')}</p>
        {listed.map((line) => (
          <CheckRow
            key={line.id}
            name="lines"
            checked={chosen.includes(line.id)}
            onChange={(on) =>
              setChosen((now) =>
                on ? [...now, line.id] : now.filter((id) => id !== line.id),
              )
            }
            testId={`barred-line-${line.id}`}
          >
            {lineWord(line, language)}
          </CheckRow>
        ))}
      </div>
      <PanelSubmit
        label={t('m8BkSave')}
        busy={busy}
        testId="barred-kind-submit"
      />
    </Form>
  );
}
