'use client';

import { ApprovalStages } from '../approvals/ApprovalStages';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import { textIsolate } from '../../lib/i18n/bidi';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  decideBackupDeletion,
  listBackupDeletions,
  requestBackupDeletion,
  type BackupDeletionRequest,
} from '../../lib/record-life/office-records-api';
import {
  Badge,
  Button,
  DateField,
  EmptyState,
  ErrorState,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  type BadgeTone,
} from '../ui';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import {
  CombinedDutyReasonField,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';
import { Pagination } from '../ui/Pagination';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import {
  ChoiceField,
  NoteField,
  PanelSubmit,
  TextField,
  useAct,
} from '../employee/staff-form';
import { sfSectionHeadStyle } from '../employee/staff-file.styles';

/* MODULE 11 item 8 — a backup is deleted only on a written request the office manager answers. */

const PAGE_SIZE = 10;
const REASON_MIN = 10;

type State = 'WAITING' | 'APPROVED' | 'REFUSED';
const STATE_WORD: Record<State, TranslationKey> = {
  WAITING: 'm11rBackupWaiting',
  APPROVED: 'm11rBackupApproved',
  REFUSED: 'm11rBackupRefused',
};
const STATE_TONE: Record<State, BadgeTone> = {
  WAITING: 'warning',
  APPROVED: 'success',
  REFUSED: 'neutral',
};

export function BackupDeletionsPanel() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const mayAsk = hasPermission(user, 'backup-deletion.request');
  const mayAnswer = hasPermission(user, 'backup-deletion.approve');
  const [rows, setRows] = useState<BackupDeletionRequest[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [answering, setAnswering] = useState<BackupDeletionRequest | null>(
    null,
  );
  const [page, setPage] = useState(0);
  const { busy, error, setError, run } = useAct('m11rBackupActError');

  const load = useCallback(async () => {
    try {
      setRows(await listBackupDeletions());
      setFailed(null);
    } catch (err) {
      setFailed(actionErrorText(err, t, 'm11rBackupLoadError'));
    }
  }, [t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  const shown = (rows ?? []).slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  return (
    <div style={cfStackStyle} data-testid="backup-deletions">
      <p style={cfQuietStyle}>{t('m11rBackupIntro')}</p>
      {mayAsk ? (
        <div style={cfRowStyle}>
          <Button
            variant="primary"
            onClick={() => {
              setError(null);
              setDone(null);
              setAsking(true);
            }}
            data-testid="backup-new"
          >
            {t('m11rBackupNew')}
          </Button>
        </div>
      ) : null}
      {done ? (
        <Note role="status" data-testid="backup-done">
          {done}
        </Note>
      ) : null}
      {failed ? (
        <ErrorState title={failed} />
      ) : rows === null ? (
        <SkeletonList rows={4} label={t('rdLoading')} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={t('m11rBackupNone')}
          description={t('m11rBackupNoneNext')}
          data-testid="backup-none"
        />
      ) : (
        <>
          <ul style={cfListStyle} data-testid="backup-list">
            {shown.map((row) => (
              <RequestCard
                key={row.id}
                row={row}
                onAnswer={
                  mayAnswer && row.decision === null
                    ? () => {
                        setError(null);
                        setDone(null);
                        setAnswering(row);
                      }
                    : null
                }
              />
            ))}
          </ul>
          {rows.length > PAGE_SIZE ? (
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={rows.length}
              onPageChange={setPage}
            />
          ) : null}
        </>
      )}
      <SidePanel
        open={asking}
        heading={t('m11rTabBackups')}
        closeLabel={t('commonClose')}
        onClose={() => setAsking(false)}
        error={error}
        testId="backup-request-panel"
      >
        <RequestForm
          busy={busy}
          onSubmit={(body) =>
            run(async () => {
              await requestBackupDeletion(body);
              setAsking(false);
              setPage(0);
              setDone(t('m11rBackupSent'));
              await load();
            })
          }
        />
      </SidePanel>
      <SidePanel
        open={answering !== null}
        heading={t('m11rBackupAnswer')}
        closeLabel={t('commonClose')}
        onClose={() => setAnswering(null)}
        error={error}
        testId="backup-answer-panel"
      >
        {answering === null ? null : (
          <AnswerForm
            key={answering.id}
            row={answering}
            busy={busy}
            onSubmit={(body) =>
              run(async () => {
                await decideBackupDeletion(answering.id, body);
                setAnswering(null);
                await load();
              })
            }
          />
        )}
      </SidePanel>
    </div>
  );
}

function RequestCard({
  row,
  onAnswer,
}: {
  row: BackupDeletionRequest;
  onAnswer: (() => void) | null;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const state: State = row.decision ?? 'WAITING';
  // The same person cannot answer his own request unless the office declared combined duties.
  const own =
    user !== null &&
    row.requestedByUserId === user.id &&
    user.dutySegregationMode !== 'COMBINED';
  return (
    <li style={cfCardStyle} data-backup-request={row.id} data-state={state}>
      <div style={sfSectionHeadStyle}>
        <h3 style={cfHeadingStyle} dir="auto">
          {t('m11rBackupTitle', {
            التاريخ: formatDate(row.backupTakenOn, language),
            النسخة: textIsolate(row.backupReference),
          })}
        </h3>
        <Badge tone={STATE_TONE[state]}>{t(STATE_WORD[state])}</Badge>
      </div>
      <p style={cfLineStyle} dir="auto">
        {row.reason}
      </p>
      <p style={cfQuietStyle}>
        {t('m11rBackupAskedBy', {
          الاسم: row.requestedByName ?? '—',
          التاريخ: formatDate(row.requestedAt, language),
        })}
        {row.decidedAt
          ? ` · ${t('m11rBackupAnsweredBy', {
              الاسم: row.decidedByName ?? '—',
              التاريخ: formatDate(row.decidedAt, language),
            })}`
          : ''}
      </p>
      {row.decisionReason ? (
        <p style={cfLineStyle} dir="auto">
          {row.decisionReason}
        </p>
      ) : null}
      <CombinedDutyOnRecord
        act={row.combinedDutyAct}
        testId={`combined-duty-backup-${row.id}`}
      />
      <ApprovalStages entityId={row.id} />
      {onAnswer === null ? null : own ? (
        <p style={cfQuietStyle}>{t('m11rBackupOwnRequest')}</p>
      ) : (
        <div style={cfRowStyle}>
          <Button
            variant="primary"
            onClick={onAnswer}
            data-testid={`backup-answer-${row.id}`}
          >
            {t('m11rBackupAnswer')}
          </Button>
        </div>
      )}
    </li>
  );
}

function RequestForm({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (body: {
    backupReference: string;
    backupTakenOn: string;
    reason: string;
  }) => Promise<void>;
}) {
  const { t } = useLanguage();
  const [reference, setReference] = useState('');
  const [takenOn, setTakenOn] = useState('');
  const [reason, setReason] = useState('');
  return (
    <Form
      style={cfFormStyle}
      labels={{
        backupReference: t('m11rBackupWhich'),
        backupTakenOn: t('m11rBackupTakenOn'),
        reason: t('m11rBackupWhy'),
      }}
      onValidSubmit={() => {
        void onSubmit({
          backupReference: reference.trim(),
          backupTakenOn: takenOn,
          reason: reason.trim(),
        });
      }}
    >
      <TextField
        label={t('m11rBackupWhich')}
        hint={t('m11rBackupWhichHint')}
        name="backupReference"
        required
        maxLength={200}
        value={reference}
        onChange={setReference}
        testId="backup-reference"
      />
      <DateField
        label={t('m11rBackupTakenOn')}
        name="backupTakenOn"
        required
        notFuture
        value={takenOn}
        onChange={setTakenOn}
        testId="backup-taken-on"
      />
      <NoteField
        label={t('m11rBackupWhy')}
        name="reason"
        required
        minLength={REASON_MIN}
        value={reason}
        onChange={setReason}
        testId="backup-reason"
      />
      <PanelSubmit
        label={t('m11rBackupSend')}
        busy={busy}
        testId="backup-send"
      />
    </Form>
  );
}

function AnswerForm({
  row,
  busy,
  onSubmit,
}: {
  row: BackupDeletionRequest;
  busy: boolean;
  onSubmit: (body: {
    decision: 'APPROVED' | 'REFUSED';
    reason?: string;
    combinedDutyReason?: string;
  }) => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [decision, setDecision] = useState<'APPROVED' | 'REFUSED' | ''>('');
  const [reason, setReason] = useState('');
  const [declaration, setDeclaration] = useState('');
  const refusing = decision === 'REFUSED';
  const declares =
    user !== null &&
    needsCombinedDutyDeclaration({
      mode: user.dutySegregationMode,
      makerUserId: row.requestedByUserId,
      currentUserId: user.id,
      alreadyDecided: false,
    });
  return (
    <Form
      style={cfFormStyle}
      labels={{
        decision: t('m11rBackupDecision'),
        decisionReason: t('m11rBackupDecisionWhy'),
      }}
      onValidSubmit={() => {
        if (decision === '') return;
        void onSubmit({
          decision,
          ...(reason.trim() === '' ? {} : { reason: reason.trim() }),
          ...(declares ? { combinedDutyReason: declaration.trim() } : {}),
        });
      }}
    >
      <p style={cfLineStyle} dir="auto">
        {t('m11rBackupTitle', {
          التاريخ: formatDate(row.backupTakenOn, language),
          النسخة: textIsolate(row.backupReference),
        })}
      </p>
      <ChoiceField
        label={t('m11rBackupDecision')}
        name="decision"
        required
        value={decision}
        onChange={setDecision}
        options={[
          { value: 'APPROVED', label: t('m11rBackupApprove') },
          { value: 'REFUSED', label: t('m11rBackupRefuse') },
        ]}
        emptyLabel={t('m11Choose')}
        testId="backup-decision"
      />
      <NoteField
        label={t(refusing ? 'm11rBackupDecisionWhy' : 'm11rBackupDecisionNote')}
        name="decisionReason"
        required={refusing}
        minLength={refusing ? REASON_MIN : undefined}
        value={reason}
        onChange={setReason}
        testId="backup-decision-reason"
      />
      {declares ? (
        <CombinedDutyReasonField
          id={row.id}
          value={declaration}
          onChange={setDeclaration}
        />
      ) : null}
      <PanelSubmit
        label={t('m11rBackupSaveAnswer')}
        busy={busy}
        testId="backup-save-answer"
      />
    </Form>
  );
}
