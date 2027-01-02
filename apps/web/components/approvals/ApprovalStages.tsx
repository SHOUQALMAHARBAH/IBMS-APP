'use client';

import { useState } from 'react';
import { roleDisplayName } from '../../lib/admin/role-display-name';
import {
  approveStage,
  type Approval,
  type ApprovalStage,
  type RoleWord,
} from '../../lib/approvals/approvals-api';
import { formatDate, formatList, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfFormStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import { NoteField, PanelSubmit } from '../employee/staff-form';
import { useMoneyAct } from '../finance/money-act';
import { Badge, Button, Form, Note, SidePanel } from '../ui';
import {
  apStagesStyle,
  apStageStyle,
  apWaitingStageStyle,
} from './approvals.styles';
import { approvalsChanged, useApprovals } from './use-approvals';

/** The role of a stage in the reader's words. */
export function useRoleWord() {
  const { t, language } = useLanguage();
  return (role: RoleWord) =>
    roleDisplayName(
      { name: role.name, nameAr: role.ar, nameEn: role.en },
      t,
      language,
    ) ?? t('c2ApRoleGone');
}

function Stage({ stage, of }: { stage: ApprovalStage; of: number }) {
  const { t, language } = useLanguage();
  const word = useRoleWord();
  return (
    <li
      style={stage.state === 'WAITING' ? apWaitingStageStyle : apStageStyle}
      data-stage={stage.position}
      data-stage-state={stage.state}
    >
      <span style={cfQuietStyle}>
        {t('c2ApStageOf', {
          المرحلة: formatNumber(stage.position, language),
          المراحل: formatNumber(of, language),
        })}
      </span>
      <strong>
        <bdi>{word(stage.role)}</bdi>
      </strong>
      <span>
        <Badge
          tone={
            stage.state === 'APPROVED'
              ? 'success'
              : stage.state === 'WAITING'
                ? 'warning'
                : 'neutral'
          }
        >
          {t(
            stage.state === 'APPROVED'
              ? 'c2ApApproved'
              : stage.state === 'WAITING'
                ? 'c2ApWaitingNow'
                : 'c2ApNotYet',
          )}
        </Badge>
      </span>
      {stage.byName === null || stage.at === null ? null : (
        <span style={cfQuietStyle}>
          {t('c2ApBy', {
            الموظف: stage.byName,
            التاريخ: formatDate(stage.at, language),
          })}
        </span>
      )}
      {stage.standInReason === null ? null : (
        <span style={cfQuietStyle}>
          {t('c2ApInPlace')} <bdi>{stage.standInReason}</bdi>
        </span>
      )}
    </li>
  );
}

/** Whom it waits for, since when, and when another may take his place. */
export function WaitsFor({ row }: { row: Approval }) {
  const { t, language } = useLanguage();
  const word = useRoleWord();
  const w = row.waitsFor;
  if (w === null) return null;
  const names = formatList(w.names, language);
  const sentence =
    w.role === null
      ? w.names.length === 0
        ? t('c2ApNobody')
        : t('c2ApWaitsAny', { الأسماء: names })
      : w.names.length === 0
        ? t('c2ApNobodyInRole', { الدور: word(w.role) })
        : t('c2ApWaitsRole', { الدور: word(w.role), الأسماء: names });
  return (
    <div style={cfTightStackStyle} data-testid="approval-waits-for">
      <p style={cfLineStyle}>
        {row.nobodyLeft ? t('c2ApNobodyLeft') : sentence}
      </p>
      {w.since === null ? null : (
        <p style={cfQuietStyle}>
          {t('c2ApSince', { التاريخ: formatDate(w.since, language) })}
          {row.stages.length === 0 || w.standInFrom === null
            ? ''
            : ` ${t('c2ApPlaceFrom', { التاريخ: formatDate(w.standInFrom, language) })}`}
        </p>
      )}
    </div>
  );
}

/** Where one request stands on its chain, and the reader's own act on it. */
export function StagesOf({
  row,
  compact = false,
  onChanged,
}: {
  row: Approval;
  /** In a cell of a table: the sentence and the act, without the whole path. */
  compact?: boolean;
  onChanged?: () => void;
}) {
  const { t, language } = useLanguage();
  const word = useRoleWord();
  const now =
    row.stages.find((stage) => stage.state === 'WAITING')?.position ??
    row.stages.length;
  const act = useMoneyAct('c2ApActionError');
  const [taking, setTaking] = useState(false);
  const [reason, setReason] = useState('');

  const send = (standInReason?: string) =>
    act.run(async () => {
      const after = await approveStage(row, standInReason);
      setTaking(false);
      act.say(
        t(after.act === 'DECIDE' ? 'c2ApTakenDecide' : 'c2ApStageApproved'),
      );
      approvalsChanged();
      onChanged?.();
    });

  return (
    <div
      style={cfTightStackStyle}
      data-testid={`approval-stages-${row.entityId}`}
    >
      {compact ? (
        <p style={cfQuietStyle}>
          {t('c2ApStandsAt', {
            المرحلة: formatNumber(now, language),
            المراحل: formatNumber(row.stages.length, language),
          })}
        </p>
      ) : (
        <ol style={apStagesStyle}>
          {row.stages.map((stage) => (
            <Stage key={stage.position} stage={stage} of={row.stages.length} />
          ))}
        </ol>
      )}
      <WaitsFor row={row} />
      {row.act === 'APPROVE_STAGE' ? (
        <div style={cfRowStyle}>
          <Button
            variant="primary"
            size="sm"
            loading={act.busy}
            onClick={() => void send()}
            data-testid={`approval-approve-${row.entityId}`}
          >
            {t('c2ApApproveStage')}
          </Button>
        </div>
      ) : null}
      {row.act === 'STAND_IN' ? (
        <div style={cfRowStyle}>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              act.start();
              setReason('');
              setTaking(true);
            }}
            data-testid={`approval-stand-in-${row.entityId}`}
          >
            {t('c2ApStandIn')}
          </Button>
        </div>
      ) : null}
      {act.error !== null && !taking ? (
        <Note tone="warning" role="alert" data-testid="approval-error">
          {act.error}
        </Note>
      ) : null}
      {row.waitsFor?.role ? (
        <SidePanel
          open={taking}
          heading={t('c2ApStandIn')}
          closeLabel={t('commonClose')}
          onClose={() => setTaking(false)}
          error={act.error}
          testId="approval-stand-in-panel"
        >
          <Form
            labels={{ standInReason: t('c2ApStandInWhy') }}
            style={cfFormStyle}
            onValidSubmit={() => void send(reason.trim())}
          >
            <p style={cfLineStyle}>
              {t('c2ApStandInNote', { الدور: word(row.waitsFor.role) })}
            </p>
            <NoteField
              label={t('c2ApStandInWhy')}
              hint={t('c2ApStandInHint')}
              name="standInReason"
              required
              minLength={10}
              value={reason}
              onChange={setReason}
              testId="approval-stand-in-reason"
            />
            <PanelSubmit
              label={t('c2ApStandIn')}
              busy={act.busy}
              testId="approval-stand-in-submit"
            />
          </Form>
        </SidePanel>
      ) : null}
      {act.toast}
    </div>
  );
}

/** Beside the place where a request is decided: nothing where the office put no chain on its kind. */
export function ApprovalStages({
  entityId,
  compact = false,
}: {
  entityId: string;
  compact?: boolean;
}) {
  const row = useApprovals()?.items.find((i) => i.entityId === entityId);
  return row === undefined || row.stages.length === 0 ? null : (
    <StagesOf row={row} compact={compact} />
  );
}
