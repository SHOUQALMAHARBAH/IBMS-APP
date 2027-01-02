'use client';

import { ApprovalStages } from '../approvals/ApprovalStages';
import { useCallback, useState } from 'react';
import {
  decideVoucherCancellation,
  listVoucherCancellations,
  type VoucherCancellation,
} from '../../lib/finance/money-api';
import {
  voucherPurposeLabel,
  voucherText,
} from '../../lib/finance/money-words';
import { useAuth } from '../../lib/auth/auth-context';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfCardStyle,
  cfFormStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { NoteField, PanelSubmit } from '../employee/staff-form';
import { useInsurerWord, useMoneyAct } from '../finance/money-act';
import {
  MoneyFacts,
  MoneyList,
  MONEY_PAGE_SIZE,
  StateButtons,
  useMoneyData,
} from '../finance/money-list';
import {
  moneyFigureStyle,
  moneyHeadStyle,
  moneyNameStyle,
} from '../finance/money.styles';
import { PrintVoucherButton } from '../finance/MoneyPaperButtons';
import { Badge, Button, Form, Note, SidePanel } from '../ui';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';

type Decision = 'APPROVED' | 'REFUSED';

/**
 * MODULE 14, LEFT FROM MODULE 9 (owner decision 250) — vouchers somebody asked to cancel, and what was
 * answered. A cancelled voucher keeps its number; an opposite movement takes its money back.
 */
export function CancellationsTab({ canDecide }: { canDecide: boolean }) {
  const { t, language } = useLanguage();
  const insurerWord = useInsurerWord();
  const [state, setState] = useState<'waiting' | 'answered'>('waiting');
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<{
    row: VoucherCancellation;
    decision: Decision;
  } | null>(null);
  const act = useMoneyAct('m14vFailed');
  const fetcher = useCallback(
    () => listVoucherCancellations({ state, page, pageSize: MONEY_PAGE_SIZE }),
    [state, page],
  );
  const { data, failed, busy, reload } = useMoneyData(fetcher, 'm14vLoadError');
  const person = (name: string | null) => name ?? t('m7InvUnknownPerson');

  return (
    <div style={cfStackStyle}>
      <StateButtons
        label={t('m14vShow')}
        value={state}
        onChange={(next) => {
          setPage(0);
          setState(next);
        }}
        options={[
          {
            value: 'waiting',
            label: t('m14vStateWaiting'),
            count: data?.counts.waiting,
          },
          {
            value: 'answered',
            label: t('m14vStateAnswered'),
            count: data?.counts.answered,
          },
        ]}
        testId="cancellations-state"
      />
      <MoneyList
        page={data}
        failed={failed}
        busy={busy}
        onRetry={() => void reload()}
        onPage={setPage}
        empty={
          state === 'waiting'
            ? { title: t('m14vNone'), next: t('m14vNoneNext') }
            : { title: t('m14vNoneAnswered') }
        }
        testId="voucher-cancellations"
      >
        {(items) =>
          items.map((row) => (
            <article
              key={row.id}
              style={cfCardStyle}
              data-cancellation={row.voucher.number}
              data-decision={row.decision ?? 'WAITING'}
            >
              <div style={moneyHeadStyle}>
                <h2 style={moneyNameStyle}>{voucherText(t, row.voucher)}</h2>
                <Badge
                  tone={
                    row.decision === null
                      ? 'warning'
                      : row.decision === 'APPROVED'
                        ? 'danger'
                        : 'neutral'
                  }
                >
                  {t(
                    row.decision === null
                      ? 'm14vStateWaiting'
                      : row.decision === 'APPROVED'
                        ? 'm14vApproved'
                        : 'm14vRefused',
                  )}
                </Badge>
              </div>
              <p style={cfLineStyle}>
                {t(voucherPurposeLabel(row.voucher))}{' '}
                <strong style={moneyFigureStyle}>
                  {formatMoney(row.voucher.totalAmount, language)}
                </strong>
              </p>
              <MoneyFacts
                facts={[
                  {
                    term: t('m8ColParty'),
                    value: (
                      <bdi>
                        {row.voucher.customerName ??
                          row.voucher.partnerName ??
                          (row.voucher.insurerName === null
                            ? '—'
                            : insurerWord(row.voucher))}
                      </bdi>
                    ),
                  },
                  {
                    term: t('m8ColDay'),
                    value: formatDate(row.voucher.occurredOn, language),
                  },
                ]}
              />
              <p style={cfLineStyle} data-cancellation-reason="">
                {t('m14vReason')}: <bdi>{row.reason}</bdi>
              </p>
              {row.insurerConfirmedOn === null ? null : (
                <Note tone="warning">
                  {t('m14vInsurerConfirmed', {
                    اليوم: formatDate(row.insurerConfirmedOn, language),
                  })}
                </Note>
              )}
              <p style={cfQuietStyle}>
                {t('m14vAskedBy', {
                  الاسم: person(row.requestedByName),
                  التاريخ: formatDate(row.requestedAt, language),
                })}
              </p>
              {row.decidedAt === null ? null : (
                <p style={cfQuietStyle}>
                  {t('m14vAnsweredBy', {
                    الاسم: person(row.decidedByName),
                    التاريخ: formatDate(row.decidedAt, language),
                  })}{' '}
                  <bdi>{row.decisionReason}</bdi>
                </p>
              )}
              <CombinedDutyOnRecord
                act={row.combinedDutyAct}
                testId={`cancellation-combined-${row.id}`}
              />
              <ApprovalStages entityId={row.id} />
              <div style={cfRowStyle}>
                {canDecide && row.decision === null
                  ? (['APPROVED', 'REFUSED'] as const).map((decision) => (
                      <Button
                        key={decision}
                        variant={
                          decision === 'APPROVED' ? 'primary' : 'secondary'
                        }
                        size="sm"
                        onClick={() => {
                          act.start();
                          setOpen({ row, decision });
                        }}
                        data-decide={decision}
                      >
                        {t(
                          decision === 'APPROVED'
                            ? 'm14vApprove'
                            : 'm14vRefuse',
                        )}
                      </Button>
                    ))
                  : null}
                <PrintVoucherButton
                  voucherId={row.voucher.id}
                  number={row.voucher.number}
                />
              </div>
            </article>
          ))
        }
      </MoneyList>
      <SidePanel
        open={open !== null}
        heading={t(open?.decision === 'REFUSED' ? 'm14vRefuse' : 'm14vApprove')}
        closeLabel={t('commonClose')}
        onClose={() => setOpen(null)}
        error={act.error}
        testId="cancellation-decision-panel"
      >
        {open === null ? null : (
          <DecideForm
            key={`${open.row.id}-${open.decision}`}
            row={open.row}
            decision={open.decision}
            busy={act.busy}
            onSend={(input) =>
              void act.run(async () => {
                await decideVoucherCancellation(open.row.id, {
                  decision: open.decision,
                  ...input,
                });
                setOpen(null);
                act.say(
                  t(
                    open.decision === 'APPROVED'
                      ? 'm14vApprovedDone'
                      : 'm14vRefusedDone',
                  ),
                );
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

function DecideForm({
  row,
  decision,
  busy,
  onSend,
}: {
  row: VoucherCancellation;
  decision: Decision;
  busy: boolean;
  onSend: (input: {
    decisionReason?: string;
    combinedDutyReason?: string;
  }) => void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [reason, setReason] = useState('');
  const [declared, setDeclared] = useState('');
  const refused = decision === 'REFUSED';
  const mine = row.requestedByUserId === user?.id;
  const declares = needsCombinedDutyDeclaration({
    mode: user?.dutySegregationMode,
    makerUserId: row.requestedByUserId,
    currentUserId: user?.id ?? '',
    alreadyDecided: row.decision !== null,
  });
  return (
    <Form
      labels={{ decisionReason: t('m8Reason') }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSend({
          ...(reason.trim() ? { decisionReason: reason.trim() } : {}),
          ...(declares ? { combinedDutyReason: declared.trim() } : {}),
        })
      }
    >
      <p style={cfLineStyle}>
        <strong>{voucherText(t, row.voucher)}</strong>
        {' · '}
        {formatMoney(row.voucher.totalAmount, language)}
      </p>
      <p style={cfLineStyle}>
        {t('m14vReason')}: <bdi>{row.reason}</bdi>
      </p>
      <p style={cfQuietStyle}>
        {t(refused ? 'm14vRefuseNote' : 'm14vApproveNote')}
      </p>
      {mine && !declares ? (
        <Note tone="warning" data-testid="cancellation-second-person">
          {t('m14vSecond')}
        </Note>
      ) : (
        <>
          <NoteField
            label={t('m8Reason')}
            hint={t('c1ReasonNoNames')}
            name="decisionReason"
            required={refused}
            minLength={refused ? 10 : undefined}
            value={reason}
            onChange={setReason}
            testId="cancellation-decision-reason"
          />
          {declares ? (
            <CombinedDutyReasonField
              id={row.id}
              value={declared}
              onChange={setDeclared}
            />
          ) : null}
          {declares && combinedDutyTooShort(declared) ? null : (
            <PanelSubmit
              label={t(refused ? 'm14vRefuse' : 'm14vApprove')}
              busy={busy}
              testId="cancellation-decide-submit"
            />
          )}
        </>
      )}
    </Form>
  );
}
