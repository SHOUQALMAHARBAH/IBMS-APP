'use client';

import { useCallback, useState } from 'react';
import {
  ACCOUNT_KINDS,
  createAccount,
  deleteAccount,
  downloadChartTemplate,
  importChart,
  listAccounts,
  restoreAccount,
  retireAccount,
  updateAccount,
  type Account,
  type AccountInput,
  type AccountKind,
  type ChartImportResult,
  type ChartProblem,
} from '../../lib/ledger/ledger-api';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { ChoiceField, PanelSubmit, TextField } from '../employee/staff-form';
import { useMoneyAct } from '../finance/money-act';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import { StoredFileButton } from '../module12/Module12bShared';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../ui';
import { FileChoice } from '../ui/FileChoice';
import { Ltr } from '../ui/Ltr';
import {
  ACCOUNT_KIND_LABEL,
  accountName,
  AccountLink,
  accountText,
} from './shared';
import { accountStepStyle } from './ledger.styles';

const PROBLEM_LABEL: Record<ChartProblem, TranslationKey> = {
  CODE_MISSING: 'm14sImpCodeMissing',
  CODE_TOO_LONG: 'm14sImpCodeLong',
  CODE_TWICE_IN_THE_FILE: 'm14sImpCodeTwice',
  CODE_TAKEN: 'm14sImpCodeTaken',
  NAME_MISSING: 'm14sImpNameMissing',
  NAME_TOO_LONG: 'm14sImpNameLong',
  KIND_MISSING: 'm14sImpKindMissing',
  KIND_UNKNOWN: 'm14sImpKindUnknown',
  PARENT_UNKNOWN: 'm14sImpParentUnknown',
  PARENT_KIND_DIFFERS: 'm14sImpParentKind',
  PARENT_HAS_ENTRIES: 'm14sImpParentEntries',
  PARENT_RETIRED: 'm14sImpParentRetired',
  UNDER_ITSELF: 'm14sImpUnderItself',
};
type Open =
  { what: 'new' } | { what: 'edit'; account: Account } | { what: 'import' };

/**
 * MODULE 14 item 1 — the office's own chart of accounts. ⛔ None is planted: it begins empty, and the office
 * types it or brings it in from Excel. An account that was used is retired and never deleted.
 */
export function ChartTab({ canManage }: { canManage: boolean }) {
  const { t, language } = useLanguage();
  const [open, setOpen] = useState<Open | null>(null);
  const [result, setResult] = useState<ChartImportResult | null>(null);
  const act = useMoneyAct('m14sFailed');
  const fetcher = useCallback(() => listAccounts(), []);
  const { data, failed, reload } = useMoneyData(fetcher, 'm14sLoadError');
  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={6} label={t('commonLoading')} />;
  }
  const accounts = data.items;
  const show = (next: Open | null) => {
    act.start();
    setResult(null);
    setOpen(next);
  };
  const done = async (said: TranslationKey) => {
    setOpen(null);
    act.say(t(said));
    await reload();
  };
  const buttons = canManage ? (
    <div style={cfRowStyle}>
      <Button
        variant="primary"
        onClick={() => show({ what: 'new' })}
        data-testid="chart-new"
      >
        {t('m14sNewAccount')}
      </Button>
      <Button
        variant="secondary"
        onClick={() => show({ what: 'import' })}
        data-testid="chart-import"
      >
        {t('m14sImportChart')}
      </Button>
    </div>
  ) : null;

  return (
    <div style={cfStackStyle} data-testid="ledger-chart">
      {accounts.length === 0 ? (
        <EmptyState
          title={t('m14sChartEmpty')}
          description={t(
            canManage ? 'm14sChartEmptyNext' : 'm14sChartEmptyReader',
          )}
          action={buttons}
          data-testid="ledger-chart-empty"
        />
      ) : (
        <>
          {buttons}
          <Table data-pipeline-table="">
            <thead>
              <tr>
                <Th>{t('m14sColAccount')}</Th>
                <Th>{t('m14sColKind')}</Th>
                <Th>{t('m14sColStanding')}</Th>
                {canManage ? <Th>{t('m14sColDo')}</Th> : null}
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => (
                <Tr key={a.id} data-chart-account={a.code}>
                  <Td data-cell-label={t('m14sColAccount')}>
                    <div style={accountStepStyle(a.depth)}>
                      <AccountLink account={a} />
                    </div>
                  </Td>
                  <Td data-cell-label={t('m14sColKind')}>
                    {t(ACCOUNT_KIND_LABEL[a.kind])}
                  </Td>
                  <Td data-cell-label={t('m14sColStanding')}>
                    {a.retiredOn ? (
                      <Badge tone="neutral">
                        {t('m14sRetiredOn', {
                          التاريخ: formatDate(a.retiredOn, language),
                        })}
                      </Badge>
                    ) : a.gathers ? (
                      t('m14sGathers')
                    ) : (
                      t(a.inUse ? 'm14sInUse' : 'm14sNotUsed')
                    )}
                  </Td>
                  {canManage ? (
                    <Td data-cell-label={t('m14sColDo')}>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => show({ what: 'edit', account: a })}
                        aria-label={t('m14sEditNamed', {
                          الحساب: accountText(a, language),
                        })}
                        data-edit-account={a.code}
                      >
                        {t('m14sEdit')}
                      </Button>
                    </Td>
                  ) : null}
                </Tr>
              ))}
            </tbody>
          </Table>
        </>
      )}
      <SidePanel
        open={open !== null}
        heading={t(
          open?.what === 'import'
            ? 'm14sImportChart'
            : open?.what === 'edit'
              ? 'm14sEditAccount'
              : 'm14sNewAccount',
        )}
        closeLabel={t('commonClose')}
        onClose={() => {
          if (!act.busy) show(null);
        }}
        error={act.error}
        testId="ledger-chart-panel"
      >
        {open === null ? null : open.what === 'import' ? (
          <ImportForm
            busy={act.busy}
            result={result}
            onSend={(file) =>
              void act.run(async () => {
                setResult(null);
                const answer = await importChart(file);
                if (answer.refused.length > 0) {
                  setResult(answer);
                  return;
                }
                setOpen(null);
                act.say(t('m14sImported', { العدد: String(answer.added) }));
                await reload();
              })
            }
          />
        ) : (
          <AccountForm
            key={open.what === 'edit' ? open.account.id : 'new'}
            accounts={accounts}
            account={open.what === 'edit' ? open.account : null}
            busy={act.busy}
            onSave={(input) =>
              void act.run(async () => {
                await (open.what === 'edit'
                  ? updateAccount(open.account.id, input)
                  : createAccount(input));
                await done('m14sAccountSaved');
              })
            }
            onStanding={(what, account) =>
              void act.run(async () => {
                await (what === 'retire'
                  ? retireAccount(account.id)
                  : what === 'restore'
                    ? restoreAccount(account.id)
                    : deleteAccount(account.id));
                await done(
                  what === 'retire'
                    ? 'm14sAccountRetired'
                    : what === 'restore'
                      ? 'm14sAccountRestored'
                      : 'm14sAccountDeleted',
                );
              })
            }
          />
        )}
      </SidePanel>
      {act.toast}
    </div>
  );
}

function AccountForm({
  accounts,
  account,
  busy,
  onSave,
  onStanding,
}: {
  accounts: readonly Account[];
  account: Account | null;
  busy: boolean;
  onSave: (input: AccountInput) => void;
  onStanding: (what: 'retire' | 'restore' | 'delete', account: Account) => void;
}) {
  const { t, language } = useLanguage();
  const [code, setCode] = useState(account?.code ?? '');
  const [nameAr, setNameAr] = useState(account?.nameAr ?? '');
  const [nameEn, setNameEn] = useState(account?.nameEn ?? '');
  const [kind, setKind] = useState<AccountKind | ''>(account?.kind ?? '');
  const [parentId, setParentId] = useState(account?.parentId ?? '');
  const fixed = account !== null && (account.inUse || account.gathers);
  // Only an account that takes no entry can gather others, and all of them are of one kind.
  const above = accounts.filter(
    (a) =>
      a.id !== account?.id &&
      a.retiredOn === null &&
      (a.gathers || !a.inUse) &&
      (kind === '' || a.kind === kind),
  );
  return (
    <Form
      labels={{
        code: t('m14sCode'),
        nameAr: t('m14sNameAr'),
        nameEn: t('m14sNameEn'),
        kind: t('m14sColKind'),
      }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSave({
          code: code.trim(),
          nameAr: nameAr.trim(),
          ...(nameEn.trim() ? { nameEn: nameEn.trim() } : {}),
          kind: kind as AccountKind,
          ...(parentId ? { parentId } : {}),
        })
      }
    >
      {account && account.inUse ? (
        <p style={cfQuietStyle} data-testid="chart-only-names">
          {t('m14sOnlyNames')}
        </p>
      ) : null}
      {account && account.inUse ? (
        <p style={cfLineStyle}>
          <Ltr>{account.code}</Ltr> · {t(ACCOUNT_KIND_LABEL[account.kind])}
        </p>
      ) : (
        <>
          <TextField
            label={t('m14sCode')}
            hint={t('m14sCodeHint')}
            name="code"
            required
            maxLength={20}
            value={code}
            onChange={setCode}
            dir="ltr"
            testId="chart-code"
          />
          {fixed ? null : (
            <ChoiceField
              label={t('m14sColKind')}
              name="kind"
              required
              value={kind}
              onChange={(next) => {
                setKind(next);
                // An account of another kind is not under the one that was chosen.
                setParentId('');
              }}
              options={ACCOUNT_KINDS.map((value) => ({
                value,
                label: t(ACCOUNT_KIND_LABEL[value]),
              }))}
              emptyLabel={t('m10ChooseOne')}
              testId="chart-kind"
            />
          )}
          <ChoiceField
            label={t('m14sUnder')}
            hint={t('m14sUnderHint')}
            name="parentId"
            value={parentId}
            onChange={setParentId}
            options={above.map((a) => ({
              value: a.id,
              label: accountText(a, language),
            }))}
            emptyLabel={t('m14sUnderNone')}
            testId="chart-parent"
          />
        </>
      )}
      <TextField
        label={t('m14sNameAr')}
        name="nameAr"
        required
        maxLength={200}
        value={nameAr}
        onChange={setNameAr}
        testId="chart-name-ar"
      />
      <TextField
        label={t('m14sNameEn')}
        name="nameEn"
        maxLength={200}
        value={nameEn}
        onChange={setNameEn}
        dir="ltr"
        testId="chart-name-en"
      />
      <PanelSubmit label={t('m14sSave')} busy={busy} testId="chart-save" />
      {account ? (
        <section style={cfCardStyle} data-testid="chart-standing">
          <p style={cfQuietStyle}>
            {t(
              account.retiredOn
                ? 'm14sRestoreNote'
                : account.inUse
                  ? 'm14sRetireNote'
                  : 'm14sDeleteNote',
              { الحساب: accountName(account, language) },
            )}
          </p>
          <div style={cfRowStyle}>
            {account.retiredOn ? (
              <Button
                type="button"
                variant="secondary"
                loading={busy}
                onClick={() => onStanding('restore', account)}
                data-testid="chart-restore"
              >
                {t('m14sRestore')}
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                loading={busy}
                onClick={() => onStanding('retire', account)}
                data-testid="chart-retire"
              >
                {t('m14sRetire')}
              </Button>
            )}
            {account.inUse || account.gathers ? null : (
              <Button
                type="button"
                variant="danger"
                loading={busy}
                onClick={() => onStanding('delete', account)}
                data-testid="chart-delete"
              >
                {t('m14sDelete')}
              </Button>
            )}
          </div>
        </section>
      ) : null}
    </Form>
  );
}

function ImportForm({
  busy,
  result,
  onSend,
}: {
  busy: boolean;
  result: ChartImportResult | null;
  onSend: (file: File) => void;
}) {
  const { t } = useLanguage();
  const [file, setFile] = useState<File | null>(null);
  return (
    <Form
      labels={{ file: t('m14sImportFile') }}
      style={cfFormStyle}
      onValidSubmit={() => {
        if (file) onSend(file);
      }}
    >
      <p style={cfLineStyle}>{t('m14sImportIntro')}</p>
      <div>
        <StoredFileButton
          label={t('m14sTemplate')}
          fileName={t('m14sTabChart')}
          fetchFile={downloadChartTemplate}
          testId="chart-template"
        />
      </div>
      <Field
        label={t('m14sImportFile')}
        hint={t('m14sImportHint')}
        name="file"
        required
      >
        {(props) => (
          <FileChoice
            control={props}
            name="file"
            accept=".xlsx"
            required
            file={file}
            onChoose={setFile}
            testId="chart-file"
          />
        )}
      </Field>
      <PanelSubmit
        label={t('m14sImportSend')}
        busy={busy}
        testId="chart-import-send"
      />
      {result ? (
        <section style={cfStackStyle} data-testid="chart-refused">
          <Note tone="warning" role="alert">
            {t('m14sImportRefused', {
              العدد: String(result.refused.length),
              الكل: String(result.read),
            })}
          </Note>
          {result.refused.map((row) => (
            <div key={row.line} style={cfCardStyle} data-refused={row.line}>
              <h3 style={cfHeadingStyle}>
                {t('m14sImportLine', { السطر: String(row.line) })}{' '}
                {row.code ? (
                  <>
                    <Ltr>{row.code}</Ltr>{' '}
                  </>
                ) : null}
                <bdi>{row.name}</bdi>
              </h3>
              {row.reasons.map((reason) => (
                <p key={reason} style={cfLineStyle} data-problem={reason}>
                  {t(PROBLEM_LABEL[reason])}
                </p>
              ))}
            </div>
          ))}
        </section>
      ) : null}
    </Form>
  );
}
