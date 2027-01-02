'use client';

import { useId, useState } from 'react';
import {
  getApprovalChains,
  saveApprovalChain,
  type ApprovalChainKind,
  type ApprovalChainSettings,
} from '../../../../lib/approvals/approvals-api';
import { makerCheckerEntityLabel } from '../../../../lib/audit-trail/record-entity-types';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  hasAnyPermission,
  hasPermission,
} from '../../../../lib/auth/permissions';
import { formatDate, formatNumber } from '../../../../lib/i18n/format';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../../../lib/i18n/permission-refusal';
import { useRoleWord } from '../../../../components/approvals/ApprovalStages';
import {
  apStageFieldStyle,
  apStageRowStyle,
  apStagesStyle,
  apStageStyle,
} from '../../../../components/approvals/approvals.styles';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../../../../components/claim/claim-follow.styles';
import {
  ChoiceField,
  PanelSubmit,
} from '../../../../components/employee/staff-form';
import { useMoneyAct } from '../../../../components/finance/money-act';
import {
  MoneyLoadFailed,
  useMoneyData,
} from '../../../../components/finance/money-list';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { SettingsPage } from '../../../../components/templates';
import {
  Button,
  ErrorState,
  Field,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  TextInput,
} from '../../../../components/ui';

const MOST_STAGES = 4;
const READS = ['duty-segregation.mode.declare', 'internal-controls.view'];

/**
 * ط١٢١ (owner decision 253/3) — who approves what, and after whom: one to four stages by role, for each kind of act.
 * A chain gives nobody a permission, and what was asked before it keeps what it began with.
 */
export default function ApprovalChainsPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  if (!user) return null;
  return (
    <main style={pageStackStyle}>
      {hasAnyPermission(user, READS) ? (
        <SettingsPage
          title={t('navApprovalChains')}
          description={t('c2ChIntro')}
          createAction={null}
          tabs={[]}
          activeTab=""
          onSelectTab={() => undefined}
          tabStripLabel={t('navApprovalChains')}
          data-testid="approval-chains-page"
        >
          <Chains
            mayWrite={hasPermission(user, 'duty-segregation.mode.declare')}
          />
        </SettingsPage>
      ) : (
        <ErrorState
          title={permissionRefusalAnyOf(t, 'c2ChAct', [
            'duty-segregation.mode.declare',
            'internal-controls.view',
          ])}
          data-testid="approval-chains-refused"
        />
      )}
    </main>
  );
}

function Chains({ mayWrite }: { mayWrite: boolean }) {
  const { t } = useLanguage();
  const { data, failed, reload } = useMoneyData(
    getApprovalChains,
    'c2ChLoadError',
  );
  const [changing, setChanging] = useState<ApprovalChainKind | null>(null);
  const act = useMoneyAct('c2ApActionError');

  if (failed !== null) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={6} label={t('commonLoading')} />;
  }
  return (
    <>
      {data.combined ? (
        <Note tone="info" data-testid="approval-chains-combined">
          {t('c2ChCombined')}
        </Note>
      ) : null}
      <ul style={cfListStyle}>
        {data.kinds.map((kind) => (
          <KindCard
            key={kind.constraint}
            kind={kind}
            onChange={
              mayWrite && !data.combined
                ? () => {
                    act.start();
                    setChanging(kind);
                  }
                : null
            }
          />
        ))}
      </ul>
      <SidePanel
        open={changing !== null}
        heading={t('c2ChChange')}
        closeLabel={t('commonClose')}
        onClose={() => setChanging(null)}
        error={act.error}
        testId="approval-chain-panel"
      >
        {changing === null ? null : (
          <ChainForm
            key={changing.constraint}
            kind={changing}
            days={data.days}
            busy={act.busy}
            onSave={(roleIds, standInAfterDays) =>
              void act.run(async () => {
                await saveApprovalChain(changing.constraint, {
                  roleIds,
                  standInAfterDays,
                });
                setChanging(null);
                act.say(t('c2ChSaved'));
                await reload();
              })
            }
          />
        )}
      </SidePanel>
      {act.toast}
    </>
  );
}

function useKindWord() {
  const { t } = useLanguage();
  return (kind: ApprovalChainKind) => {
    const key = makerCheckerEntityLabel(kind.entityType);
    return key === null ? t('c2ApKindGone') : t(key);
  };
}

function KindCard({
  kind,
  onChange,
}: {
  kind: ApprovalChainKind;
  onChange: (() => void) | null;
}) {
  const { t, language } = useLanguage();
  const word = useRoleWord();
  const kindWord = useKindWord();
  return (
    <li style={cfCardStyle} data-chain={kind.constraint}>
      <h3 style={cfHeadingStyle}>{kindWord(kind)}</h3>
      {kind.stages.length === 0 ? (
        <p style={cfLineStyle}>{t('c2ChOneSecond')}</p>
      ) : (
        <>
          <ol style={apStagesStyle}>
            {kind.stages.map((stage) => (
              <li key={stage.position} style={apStageStyle}>
                <span style={cfQuietStyle}>
                  {t('c2ApStageOf', {
                    المرحلة: formatNumber(stage.position, language),
                    المراحل: formatNumber(kind.stages.length, language),
                  })}
                </span>
                <strong>
                  <bdi>{word(stage.role)}</bdi>
                </strong>
              </li>
            ))}
          </ol>
          <p style={cfQuietStyle}>
            {t('c2ChPlaceAfter', {
              الأيام: formatNumber(kind.standInAfterDays, language),
            })}
          </p>
        </>
      )}
      {kind.changedAt === null ? null : (
        <p style={cfQuietStyle}>
          {t('c2ChChangedBy', {
            الموظف: kind.changedByName ?? t('commonNameNotResolved'),
            التاريخ: formatDate(kind.changedAt, language),
          })}
        </p>
      )}
      {onChange === null ? null : (
        <div style={cfRowStyle}>
          <Button
            variant="secondary"
            size="sm"
            onClick={onChange}
            data-testid={`chain-change-${kind.constraint}`}
          >
            {t('c2ChChange')}
          </Button>
        </div>
      )}
    </li>
  );
}

function ChainForm({
  kind,
  days,
  busy,
  onSave,
}: {
  kind: ApprovalChainKind;
  days: ApprovalChainSettings['days'];
  busy: boolean;
  onSave: (roleIds: string[], standInAfterDays: number) => void;
}) {
  const { t, language } = useLanguage();
  const word = useRoleWord();
  const kindWord = useKindWord();
  const daysId = useId();
  const [stages, setStages] = useState<string[]>(
    kind.stages.map((s) => s.roleId),
  );
  const [after, setAfter] = useState(String(kind.standInAfterDays));
  const nobody = kind.roles.length === 0;
  const labels = Object.fromEntries(
    stages.map((_, i) => [`stage${i}`, t('c2ChStage', { المرحلة: i + 1 })]),
  );
  return (
    <Form
      labels={{ ...labels, standInAfterDays: t('c2ChDays') }}
      style={cfFormStyle}
      onValidSubmit={() => onSave(stages, Number(after))}
    >
      <p style={cfLineStyle}>{kindWord(kind)}</p>
      <p style={cfQuietStyle}>{t('c2ChRule')}</p>
      {nobody ? <Note tone="warning">{t('c2ChNoRole')}</Note> : null}
      {stages.length === 0 ? (
        <p style={cfLineStyle} data-testid="chain-none">
          {t('c2ChOneSecond')}
        </p>
      ) : (
        stages.map((roleId, i) => (
          // The stage is its place in the chain, and nothing else names it.
          <div key={i} style={apStageRowStyle}>
            <div style={apStageFieldStyle}>
              <ChoiceField
                label={labels[`stage${i}`]}
                name={`stage${i}`}
                required
                value={roleId}
                onChange={(next) =>
                  setStages(stages.map((s, at) => (at === i ? next : s)))
                }
                options={kind.roles.map((r) => ({
                  value: r.id,
                  label: t('c2ChRoleWithPeople', {
                    الدور: word(r.role),
                    العدد: formatNumber(r.people, language),
                  }),
                }))}
                emptyLabel={t('c2ChChooseRole')}
                testId={`chain-stage-${i + 1}`}
              />
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setStages(stages.filter((_, at) => at !== i))}
              data-testid={`chain-remove-${i + 1}`}
            >
              {t('c2ChRemove')}
            </Button>
          </div>
        ))
      )}
      {stages.length < MOST_STAGES && !nobody ? (
        <div style={cfRowStyle}>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setStages([...stages, ''])}
            data-testid="chain-add"
          >
            {t('c2ChAdd')}
          </Button>
        </div>
      ) : null}
      {stages.length === 0 ? null : (
        <Field
          label={t('c2ChDays')}
          name="standInAfterDays"
          hint={t('c2ChDaysHint')}
          required
        >
          {(props) => (
            <TextInput
              {...props}
              id={props.id ?? daysId}
              name="standInAfterDays"
              type="number"
              inputMode="numeric"
              required
              min={days.least}
              max={days.most}
              step={1}
              value={after}
              onChange={(e) => setAfter(e.target.value)}
              data-testid="chain-days"
            />
          )}
        </Field>
      )}
      <p style={cfQuietStyle}>{t('c2ChFromNow')}</p>
      <PanelSubmit label={t('commonSave')} busy={busy} testId="chain-save" />
    </Form>
  );
}
