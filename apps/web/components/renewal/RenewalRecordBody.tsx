'use client';

import { useState } from 'react';

import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  setRenewalFlags,
  transitionRenewalCase,
  type PolicyEndNoticeKind,
  type RenewalCaseRecord,
  type RenewalNextStep,
  type RenewalStatementKind,
  type RenewalStatus,
} from '../../lib/renewal/renewal-api';
import { EndNoticePanel } from './EndNoticePanel';
import { InsurerNoticePanel } from './InsurerNoticePanel';
import { insurerSaidItWishes, RenewalDatesTab } from './RenewalDatesTab';
import { RenewalOutcomePanel } from './RenewalOutcomePanel';
import { RenewalOutcomeTab } from './RenewalOutcomeTab';
import { RenewalRequestPanel } from './RenewalRequestPanel';
import { RenewalRequestSection } from './RenewalRequestSection';
import { RenewalTermsTab } from './RenewalTermsTab';
import { RenewalWithdrawPanel } from './RenewalWithdrawPanel';

export type RenewalRecordTab = 'dates' | 'request' | 'terms' | 'outcome';

/** The act a panel is open for. `null`: no panel. */
export type RenewalAct =
  | { kind: 'endNotice'; noticeKind: PolicyEndNoticeKind }
  | { kind: 'insurerNotice' }
  | { kind: 'request' }
  | { kind: 'withdraw'; statement: RenewalStatementKind }
  | { kind: 'outcome' };

/** What this reader may do and open — decided once, by the page, from his permissions. */
export interface RenewalAbilities {
  /** `renewal.notice.record` — the insurer's notice and what the customer was told. */
  canRecordNotices: boolean;
  /** `renewal.manage` — the request's days, the statements, the stages and the outcome. */
  canManage: boolean;
  canOpenOpportunity: boolean;
  canOpenPolicy: boolean;
  canOpenRetention: boolean;
  /** `insurer-violation.read` or `.manage` — the register of insurers' violations. */
  canOpenViolations: boolean;
}

/**
 * What the next step opens, and what it needs.
 *
 * `act`: a panel of this record. `opportunity`: the step is done on the renewal opportunity.
 * `code`: the permission the step's own act asks for — a reader without it is told the step in
 * words and is offered no button.
 */
export function nextStepTarget(
  step: RenewalNextStep,
):
  | { act: RenewalAct; tab: RenewalRecordTab; code: string }
  | { opportunity: true }
  | null {
  switch (step) {
    case 'TELL_END_DATE':
      return {
        act: { kind: 'endNotice', noticeKind: 'END_DATE' },
        tab: 'dates',
        code: 'renewal.notice.record',
      };
    case 'TELL_CUSTOMER_OF_INTENT':
      return {
        act: { kind: 'endNotice', noticeKind: 'INSURER_WISHES_TO_RENEW' },
        tab: 'dates',
        code: 'renewal.notice.record',
      };
    case 'RECORD_INSURER_NOTICE':
      return {
        act: { kind: 'insurerNotice' },
        tab: 'dates',
        code: 'renewal.notice.record',
      };
    case 'RECORD_OUTCOME':
      return {
        act: { kind: 'outcome' },
        tab: 'outcome',
        code: 'renewal.manage',
      };
    case 'REQUEST_NEW_QUOTATIONS':
    case 'FOLLOW_OPPORTUNITY':
      return { opportunity: true };
    case 'NONE':
      return null;
  }
}

/**
 * ONE RENEWAL'S RECORD, UNDER ITS HEADER — the tab the reader chose, and the panel of the act he
 * opened.
 *
 * After every save the record on the screen is REPLACED by what the api answered (`onRecord`), the
 * panel closes and the focus goes back where it came from (`SidePanel` does that). Recording what
 * the customer was told answers the policy's notices, not the renewal — so the record is read
 * again (`onReload`).
 *
 * ⛔ A closed renewal is offered no act: no button opens a panel, and the panels are not mounted.
 */
export function RenewalRecordBody({
  record,
  tab,
  abilities,
  act,
  onAct,
  onRecord,
  onReload,
}: {
  record: RenewalCaseRecord;
  tab: RenewalRecordTab;
  abilities: RenewalAbilities;
  act: RenewalAct | null;
  onAct: (act: RenewalAct | null) => void;
  onRecord: (record: RenewalCaseRecord) => void;
  onReload: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<{
    where: 'flags' | 'stage';
    sentence: string;
  } | null>(null);

  /** A statement or a stage: one request, then the record as the api now holds it. */
  async function run(
    where: 'flags' | 'stage',
    send: () => Promise<RenewalCaseRecord>,
  ) {
    setBusy(true);
    setRefused(null);
    try {
      onRecord(await send());
    } catch (err) {
      setRefused({
        where,
        sentence: actionErrorText(err, t, 'm18kActionError'),
      });
    } finally {
      setBusy(false);
    }
  }

  const saved = (next: RenewalCaseRecord) => {
    onRecord(next);
    onAct(null);
  };

  const wishes = insurerSaidItWishes(record);
  const open = record.open;

  return (
    <>
      {tab === 'dates' ? (
        <RenewalDatesTab
          record={record}
          canRecordNotices={abilities.canRecordNotices}
          canOpenViolations={abilities.canOpenViolations}
          onInsurerNotice={() => onAct({ kind: 'insurerNotice' })}
          onEndNotice={(noticeKind) => onAct({ kind: 'endNotice', noticeKind })}
        />
      ) : null}
      {tab === 'request' ? (
        <RenewalRequestSection
          record={record}
          canManage={abilities.canManage}
          onRecord={() => onAct({ kind: 'request' })}
        />
      ) : null}
      {tab === 'terms' ? (
        <RenewalTermsTab
          record={record}
          canManage={abilities.canManage}
          canOpenOpportunity={abilities.canOpenOpportunity}
          busy={busy}
          error={refused?.where === 'flags' ? refused.sentence : null}
          onFlag={(flag) =>
            run('flags', () => setRenewalFlags(record.id, { [flag]: true }))
          }
          onWithdraw={(statement) => onAct({ kind: 'withdraw', statement })}
        />
      ) : null}
      {tab === 'outcome' ? (
        <RenewalOutcomeTab
          record={record}
          canManage={abilities.canManage}
          canOpenPolicy={abilities.canOpenPolicy}
          canOpenRetention={abilities.canOpenRetention}
          busy={busy}
          error={refused?.where === 'stage' ? refused.sentence : null}
          onMove={(to: RenewalStatus) =>
            void run('stage', () => transitionRenewalCase(record.id, to))
          }
          onOutcome={() => onAct({ kind: 'outcome' })}
        />
      ) : null}

      {open && act?.kind === 'endNotice' && abilities.canRecordNotices ? (
        <EndNoticePanel
          policyId={record.policyId}
          kinds={
            wishes ? ['END_DATE', 'INSURER_WISHES_TO_RENEW'] : ['END_DATE']
          }
          initialKind={act.noticeKind}
          note={wishes ? null : t('m18kTellIntentAfterNotice')}
          onClose={() => onAct(null)}
          onSaved={async () => {
            await onReload();
            onAct(null);
          }}
        />
      ) : null}
      {open && act?.kind === 'insurerNotice' && abilities.canRecordNotices ? (
        <InsurerNoticePanel
          record={record}
          onClose={() => onAct(null)}
          onSaved={saved}
        />
      ) : null}
      {open && act?.kind === 'request' && abilities.canManage ? (
        <RenewalRequestPanel
          record={record}
          onClose={() => onAct(null)}
          onSaved={saved}
        />
      ) : null}
      {open && act?.kind === 'withdraw' && abilities.canManage ? (
        <RenewalWithdrawPanel
          record={record}
          statement={act.statement}
          onClose={() => onAct(null)}
          onSaved={saved}
        />
      ) : null}
      {open && act?.kind === 'outcome' && abilities.canManage ? (
        <RenewalOutcomePanel
          record={record}
          onClose={() => onAct(null)}
          onSaved={saved}
        />
      ) : null}
    </>
  );
}
