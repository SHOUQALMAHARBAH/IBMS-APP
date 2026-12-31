'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '../../lib/auth/auth-context';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  listAccounts,
  listRules,
  saveRule,
  type Account,
  type RuleKind,
  type RulePart,
} from '../../lib/ledger/ledger-api';
import { usePickedSinceArrival } from '../../lib/navigation/arrival';
import {
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { NoteField, PanelSubmit } from '../employee/staff-form';
import { useMoneyAct } from '../finance/money-act';
import {
  MoneyLoadFailed,
  StateButtons,
  useMoneyData,
} from '../finance/money-list';
import {
  Badge,
  Button,
  EmptyState,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../ui';
import {
  AccountField,
  AccountLink,
  eventLabel,
  partLabel,
  takesEntries,
} from './shared';

type Show = 'waiting' | 'unset' | 'all';
type Shown = Show | 'kind';

/** MODULE 14 item 2 — each kind of movement mapped once to the account that is debited and the one credited. */
export function RulesTab({ canManage }: { canManage: boolean }) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const askedKind = useSearchParams().get('kind');
  const [picked, setPicked] = usePickedSinceArrival<Show>();
  const [open, setOpen] = useState<{ kind: RuleKind; part: RulePart } | null>(
    null,
  );
  const act = useMoneyAct('m14sFailed');
  const fetcher = useCallback(
    async () => ({
      rules: await listRules(),
      accounts: (await listAccounts()).items,
    }),
    [],
  );
  const { data, failed, reload } = useMoneyData(fetcher, 'm14sLoadError');
  if (!user) return null;
  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={8} label={t('commonLoading')} />;
  }
  const { rules, accounts } = data;
  const rows = rules.items.flatMap((kind) =>
    kind.parts.map((part) => ({ kind, part })),
  );
  const kindAsked =
    picked === null && rules.items.some((k) => k.eventKind === askedKind)
      ? askedKind
      : null;
  const askedOption: { value: Shown; label: string }[] = [];
  if (kindAsked !== null) {
    askedOption.push({ value: 'kind', label: t(eventLabel(kindAsked)) });
  }
  const waits = rows.filter((r) => r.part.waiting > 0);
  const unset = rows.filter((r) => r.part.rule === null);
  const show: Show = picked ?? (waits.length > 0 ? 'waiting' : 'all');
  const pressed: Shown = kindAsked === null ? show : 'kind';
  const shown =
    kindAsked !== null
      ? rows.filter((r) => r.kind.eventKind === kindAsked)
      : show === 'waiting'
        ? waits
        : show === 'unset'
          ? unset
          : rows;

  return (
    <div style={cfStackStyle} data-testid="ledger-rules">
      <p style={cfQuietStyle}>{t('m14sRulesIntro')}</p>
      {accounts.some(takesEntries) ? null : (
        <Note tone="info" data-testid="rules-need-accounts">
          {t('m14sNeedsAccounts')}{' '}
          <Link href="/ledger/setup?tab=accounts">{t('m14sOpenChart')}</Link>
        </Note>
      )}
      <StateButtons
        label={t('m14vShow')}
        value={pressed}
        onChange={(next) => {
          if (next !== 'kind') setPicked(next);
        }}
        options={[
          ...askedOption,
          {
            value: 'waiting' as const,
            label: t('m14sRulesWaited'),
            count: waits.length,
          },
          {
            value: 'unset' as const,
            label: t('m14sRulesUnset'),
            count: unset.length,
          },
          {
            value: 'all' as const,
            label: t('m9cFilterAll'),
            count: rows.length,
          },
        ]}
        testId="ledger-rules-show"
      />
      {shown.length === 0 ? (
        <EmptyState
          title={t(show === 'waiting' ? 'm14sNothingWaits' : 'm14sRulesAllSet')}
        />
      ) : (
        <Table data-pipeline-table="">
          <thead>
            <tr>
              <Th>{t('m14sMovement')}</Th>
              <Th>{t('m14sDebit')}</Th>
              <Th>{t('m14sCredit')}</Th>
              <Th>{t('m14sColStanding')}</Th>
              {canManage ? <Th>{t('m14sColDo')}</Th> : null}
            </tr>
          </thead>
          <tbody>
            {shown.map(({ kind, part }) => (
              <Tr
                key={`${kind.eventKind}.${part.part}`}
                data-rule={`${kind.eventKind}.${part.part}`}
                data-set={part.rule === null ? 'no' : 'yes'}
              >
                <Td data-cell-label={t('m14sMovement')}>
                  {t(eventLabel(kind.eventKind))}
                  <p style={cfQuietStyle}>{t(partLabel(part.part))}</p>
                </Td>
                {part.rule && part.rule.debit && part.rule.credit ? (
                  <>
                    <Td data-cell-label={t('m14sDebit')}>
                      <AccountLink account={part.rule.debit} />
                    </Td>
                    <Td data-cell-label={t('m14sCredit')}>
                      <AccountLink account={part.rule.credit} />
                    </Td>
                  </>
                ) : (
                  <>
                    <Td data-cell-label={t('m14sDebit')}>—</Td>
                    <Td data-cell-label={t('m14sCredit')}>—</Td>
                  </>
                )}
                <Td data-cell-label={t('m14sColStanding')}>
                  {part.rule === null ? (
                    <Badge tone={part.waiting > 0 ? 'warning' : 'neutral'}>
                      {t('m14sNoRuleYet')}
                    </Badge>
                  ) : part.rule.noEntryReason ? (
                    <>
                      <Badge tone="neutral">{t('m14sNotPosted')}</Badge>
                      <p style={cfLineStyle}>
                        <bdi>{part.rule.noEntryReason}</bdi>
                      </p>
                    </>
                  ) : null}
                  {part.waiting > 0 ? (
                    <p style={cfLineStyle}>
                      {t('m14sWaitsFor', { العدد: String(part.waiting) })}
                    </p>
                  ) : null}
                  {part.rule ? (
                    <p style={cfQuietStyle}>
                      {t('m14sSetBy', {
                        الاسم: part.rule.setByName ?? t('m7InvUnknownPerson'),
                        التاريخ: formatDate(part.rule.setAt, language),
                      })}
                    </p>
                  ) : null}
                </Td>
                {canManage ? (
                  <Td data-cell-label={t('m14sColDo')}>
                    <Button
                      variant={part.rule === null ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={() => {
                        act.start();
                        setOpen({ kind, part });
                      }}
                      data-edit-rule={`${kind.eventKind}.${part.part}`}
                    >
                      {t(part.rule === null ? 'm14sSetRule' : 'm14sChangeRule')}
                    </Button>
                  </Td>
                ) : null}
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      <SidePanel
        open={open !== null}
        heading={t('m14sRuleTitle')}
        closeLabel={t('commonClose')}
        onClose={() => setOpen(null)}
        error={act.error}
        testId="ledger-rule-panel"
      >
        {open === null ? null : (
          <RuleForm
            key={`${open.kind.eventKind}.${open.part.part}`}
            kind={open.kind}
            part={open.part}
            accounts={accounts.filter(takesEntries)}
            busy={act.busy}
            onSave={(input) =>
              void act.run(async () => {
                const { posted } = await saveRule(
                  open.kind.eventKind,
                  open.part.part,
                  input,
                );
                setOpen(null);
                act.say(
                  posted > 0
                    ? t('m14sRuleSavedPosted', { العدد: String(posted) })
                    : t('m14sRuleSaved'),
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

function RuleForm({
  kind,
  part,
  accounts,
  busy,
  onSave,
}: {
  kind: RuleKind;
  part: RulePart;
  accounts: readonly Account[];
  busy: boolean;
  onSave: (input: Parameters<typeof saveRule>[2]) => void;
}) {
  const { t } = useLanguage();
  const [way, setWay] = useState<'post' | 'none'>(
    part.rule?.noEntryReason ? 'none' : 'post',
  );
  const [debit, setDebit] = useState(part.rule?.debit?.id ?? '');
  const [credit, setCredit] = useState(part.rule?.credit?.id ?? '');
  const [reason, setReason] = useState(part.rule?.noEntryReason ?? '');
  return (
    <Form
      labels={{
        debitAccountId: t('m14sDebit'),
        creditAccountId: t('m14sCredit'),
        noEntryReason: t('m14sNotPostedWhy'),
      }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSave(
          way === 'post'
            ? { debitAccountId: debit, creditAccountId: credit }
            : { noEntryReason: reason.trim() },
        )
      }
    >
      <h3 style={cfHeadingStyle}>{t(eventLabel(kind.eventKind))}</h3>
      <p style={cfLineStyle}>{t(partLabel(part.part))}</p>
      <StateButtons
        label={t('m14sRuleWay')}
        value={way}
        onChange={setWay}
        options={[
          { value: 'post', label: t('m14sRulePost') },
          { value: 'none', label: t('m14sRuleNone') },
        ]}
        testId="ledger-rule-way"
      />
      {way === 'post' ? (
        <>
          <AccountField
            accounts={accounts}
            label={t('m14sDebit')}
            name="debitAccountId"
            value={debit}
            onChange={setDebit}
            testId="rule-debit"
          />
          <AccountField
            accounts={accounts}
            label={t('m14sCredit')}
            name="creditAccountId"
            value={credit}
            onChange={setCredit}
            testId="rule-credit"
          />
        </>
      ) : (
        <NoteField
          label={t('m14sNotPostedWhy')}
          name="noEntryReason"
          required
          minLength={10}
          value={reason}
          onChange={setReason}
          testId="rule-none-reason"
        />
      )}
      {kind.posted > 0 ? (
        <p style={cfQuietStyle} data-testid="rule-from-now">
          {t('m14sRuleFromNow')}
        </p>
      ) : null}
      <PanelSubmit label={t('m14sSave')} busy={busy} testId="rule-save" />
    </Form>
  );
}
