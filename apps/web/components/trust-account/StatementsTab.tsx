'use client';

import { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import {
  getTrustSummary,
  listStatements,
  previewStatement,
  uploadStatement,
  type StatementPreview,
} from '../../lib/finance/money-api';
import { accountText } from '../../lib/finance/money-words';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfFormStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { ChoiceField, PanelSubmit } from '../employee/staff-form';
import { useMoneyAct } from '../finance/money-act';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import { typedLineStyle } from '../finance/money.styles';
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
  TextInput,
  Th,
  Tr,
} from '../ui';
import { DateField } from '../ui/DateField';
import { FileChoice } from '../ui/FileChoice';

/** What the bank gives: an Excel or a CSV file is read, a PDF or a picture is kept and its lines typed. */
const STATEMENT_ACCEPT = '.xlsx,.csv,.txt,.pdf,.png,.jpg,.jpeg';

interface TypedLine {
  row: number;
  bookedOn: string;
  way: 'in' | 'out';
  amount: string;
  reference: string;
}

/** MODULE 8 item 14 — the bank's own statements, kept as they came and compared line by line. */
export function StatementsTab({ canManage }: { canManage: boolean }) {
  const { t, language } = useLanguage();
  const [uploading, setUploading] = useState(false);
  const act = useMoneyAct('m8StFailed');
  const fetcher = useCallback(
    async () => ({
      accounts: (await getTrustSummary()).accounts,
      statements: await listStatements(),
    }),
    [],
  );
  const { data, failed, reload } = useMoneyData(fetcher, 'm8StLoadError');
  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  }
  const upload =
    canManage && data.accounts.length > 0 ? (
      <Button
        variant="primary"
        onClick={() => {
          act.setError(null);
          setUploading(true);
        }}
        data-testid="statement-upload-open"
      >
        {t('m8StUpload')}
      </Button>
    ) : null;

  return (
    <div style={cfStackStyle} data-testid="trust-statements">
      {data.statements.length === 0 ? (
        <EmptyState
          title={t('m8StNone')}
          description={t(
            data.accounts.length === 0 ? 'm8StNeedsAccount' : 'm8StNoneNext',
          )}
          action={upload ?? undefined}
          data-testid="trust-statements-empty"
        />
      ) : (
        <>
          <div style={cfRowStyle}>{upload}</div>
          <Table data-pipeline-table="">
            <thead>
              <tr>
                <Th>{t('m8StPeriod')}</Th>
                <Th>{t('m8StAccount')}</Th>
                <Th numeric>{t('m8StClosing')}</Th>
                <Th>{t('m8StLines')}</Th>
                <Th>{t('m8StUploaded')}</Th>
              </tr>
            </thead>
            <tbody>
              {data.statements.map((s) => (
                <Tr key={s.id} data-statement={s.id}>
                  <Td data-cell-label={t('m8StPeriod')}>
                    <Link href={`/trust-account/statements/${s.id}`}>
                      {t('m8StFromTo', {
                        من: formatDate(s.periodFrom, language),
                        إلى: formatDate(s.periodTo, language),
                      })}
                    </Link>
                  </Td>
                  <Td data-cell-label={t('m8StAccount')}>
                    <bdi>{accountText(s)}</bdi>
                  </Td>
                  <Td numeric data-cell-label={t('m8StClosing')}>
                    {formatMoney(s.closingBalance, language)}
                  </Td>
                  <Td data-cell-label={t('m8StLines')}>
                    {t('m8StMatchedOf', {
                      العدد: formatNumber(s.matchedCount, language),
                      الكل: formatNumber(s.lineCount, language),
                    })}
                    {s.openDifferences > 0 ? (
                      <>
                        {' '}
                        <Badge tone="warning">
                          {t('m8StOpenDiffs', {
                            العدد: formatNumber(s.openDifferences, language),
                          })}
                        </Badge>
                      </>
                    ) : null}
                  </Td>
                  <Td data-cell-label={t('m8StUploaded')}>
                    {formatDate(s.uploadedAt, language)}
                    {s.uploadedByName ? (
                      <p style={cfQuietStyle}>
                        <bdi>{s.uploadedByName}</bdi>
                      </p>
                    ) : null}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </>
      )}

      <SidePanel
        open={uploading}
        heading={t('m8StUpload')}
        closeLabel={t('commonClose')}
        onClose={() => setUploading(false)}
        error={act.error}
        testId="statement-upload-panel"
      >
        <StatementForm
          accounts={data.accounts.map((a) => ({
            value: a.id,
            label: accountText(a),
          }))}
          busy={act.busy}
          onSend={(accountId, input, file) =>
            void act.run(async () => {
              await uploadStatement(accountId, input, file);
              setUploading(false);
              act.say(t('m8StDone'));
              await reload();
            })
          }
        />
      </SidePanel>
      {act.toast}
    </div>
  );
}

function StatementForm({
  accounts,
  busy,
  onSend,
}: {
  accounts: readonly { value: string; label: string }[];
  busy: boolean;
  onSend: (
    accountId: string,
    input: Parameters<typeof uploadStatement>[1],
    file: File,
  ) => void;
}) {
  const { t, language } = useLanguage();
  const [accountId, setAccountId] = useState(
    accounts.length === 1 ? accounts[0].value : '',
  );
  const [file, setFile] = useState<File | null>(null);
  const [read, setRead] = useState<StatementPreview | null>(null);
  const reading = useMoneyAct('m8StReadFailed');
  // Two quick choices: only the last one is the answer.
  const latest = useRef(0);
  const [periodFrom, setPeriodFrom] = useState('');
  const [periodTo, setPeriodTo] = useState('');
  const [openingBalance, setOpeningBalance] = useState('');
  const [closingBalance, setClosingBalance] = useState('');
  const [lines, setLines] = useState<TypedLine[]>([]);
  const typed = read !== null && !read.readable;
  const emptyLine = (row: number): TypedLine => ({
    row,
    bookedOn: '',
    way: 'in',
    amount: '',
    reference: '',
  });

  function choose(next: File | null) {
    setFile(next);
    setRead(null);
    const mine = ++latest.current;
    if (next === null) return;
    void reading.run(async () => {
      const answer = await previewStatement(next);
      if (mine !== latest.current) return;
      setRead(answer);
      if (answer.from) setPeriodFrom(answer.from);
      if (answer.to) setPeriodTo(answer.to);
      if (!answer.readable)
        setLines((now) => (now.length > 0 ? now : [emptyLine(0)]));
    });
  }
  const change = (row: number, part: Partial<TypedLine>) =>
    setLines((now) => now.map((l) => (l.row === row ? { ...l, ...part } : l)));

  const labels: Record<string, string> = {
    accountId: t('m8StAccount'),
    file: t('m8StFile'),
    periodFrom: t('m8StFrom'),
    periodTo: t('m8StTo'),
    openingBalance: t('m8StOpening'),
    closingBalance: t('m8StClosing'),
  };
  for (const line of lines) {
    labels[`bookedOn-${line.row}`] = t('m8StLineDay');
    labels[`amount-${line.row}`] = t('m7InsColAmount');
  }

  return (
    <Form
      labels={labels}
      style={cfFormStyle}
      onValidSubmit={() => {
        if (file === null || read === null) return;
        onSend(
          accountId,
          {
            periodFrom,
            periodTo,
            openingBalance: openingBalance.trim(),
            closingBalance: closingBalance.trim(),
            typedLines: typed
              ? lines.map((l) => ({
                  bookedOn: l.bookedOn,
                  amount: `${l.way === 'out' ? '-' : ''}${l.amount.trim()}`,
                  ...(l.reference.trim()
                    ? { reference: l.reference.trim() }
                    : {}),
                }))
              : undefined,
          },
          file,
        );
      }}
    >
      <ChoiceField
        label={t('m8StAccount')}
        name="accountId"
        required
        value={accountId}
        onChange={setAccountId}
        options={accounts}
        emptyLabel={t('m10ChooseOne')}
        testId="statement-account"
      />
      <Field
        label={t('m8StFile')}
        name="file"
        hint={t('m8StFileHint')}
        required
      >
        {(props) => (
          <FileChoice
            control={props}
            name="file"
            accept={STATEMENT_ACCEPT}
            required
            file={file}
            onChoose={choose}
            waiting={
              file !== null && read === null
                ? (reading.error ?? t('m8StReading'))
                : ''
            }
            testId="statement-file"
          />
        )}
      </Field>
      {reading.error ? (
        <Note tone="warning" role="alert" data-testid="statement-read-failed">
          {reading.error}
        </Note>
      ) : null}
      {read?.readable ? (
        <Note tone="info" role="status" data-testid="statement-read">
          {t('m8StRead', {
            العدد: formatNumber(read.lines, language),
            المبلغ: ltrIsolate(formatMoney(read.total ?? '0', language)),
          })}
        </Note>
      ) : null}
      <DateField
        label={t('m8StFrom')}
        name="periodFrom"
        value={periodFrom}
        onChange={setPeriodFrom}
        notFuture
        required
      />
      <DateField
        label={t('m8StTo')}
        name="periodTo"
        value={periodTo}
        onChange={setPeriodTo}
        min={periodFrom || undefined}
        notFuture
        required
      />
      {(
        [
          ['openingBalance', openingBalance, setOpeningBalance],
          ['closingBalance', closingBalance, setClosingBalance],
        ] as const
      ).map(([name, value, set]) => (
        <Field key={name} label={labels[name]} name={name} required>
          {(props) => (
            <TextInput
              {...props}
              name={name}
              required
              inputMode="decimal"
              dir="ltr"
              value={value}
              onChange={(e) => set(e.target.value)}
              data-testid={`statement-${name}`}
            />
          )}
        </Field>
      ))}
      {typed ? (
        <div style={cfStackStyle} data-testid="statement-typed-lines">
          <p style={cfQuietStyle}>{t('m8StTypedIntro')}</p>
          {lines.map((line) => (
            <div key={line.row} style={typedLineStyle} data-typed-line="">
              <DateField
                label={t('m8StLineDay')}
                name={`bookedOn-${line.row}`}
                value={line.bookedOn}
                onChange={(next) => change(line.row, { bookedOn: next })}
                notFuture
                required
              />
              <ChoiceField
                label={t('m8OtherWay')}
                name={`way-${line.row}`}
                value={line.way}
                onChange={(next) => change(line.row, { way: next || 'in' })}
                options={[
                  { value: 'in', label: t('m8OtherIn') },
                  { value: 'out', label: t('m8OtherOut') },
                ]}
                emptyLabel={t('m10ChooseOne')}
                testId={`typed-way-${line.row}`}
              />
              <Field
                label={t('m7InsColAmount')}
                name={`amount-${line.row}`}
                required
              >
                {(props) => (
                  <TextInput
                    {...props}
                    name={`amount-${line.row}`}
                    required
                    inputMode="decimal"
                    dir="ltr"
                    value={line.amount}
                    onChange={(e) =>
                      change(line.row, { amount: e.target.value })
                    }
                    data-testid={`typed-amount-${line.row}`}
                  />
                )}
              </Field>
              <Field
                label={t('m8MeansReference')}
                name={`reference-${line.row}`}
              >
                {(props) => (
                  <TextInput
                    {...props}
                    name={`reference-${line.row}`}
                    dir="auto"
                    maxLength={120}
                    value={line.reference}
                    onChange={(e) =>
                      change(line.row, { reference: e.target.value })
                    }
                    data-testid={`typed-reference-${line.row}`}
                  />
                )}
              </Field>
              {lines.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setLines((now) => now.filter((l) => l.row !== line.row))
                  }
                >
                  {t('m8StRemoveLine')}
                </Button>
              ) : null}
            </div>
          ))}
          <div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                setLines((now) => [
                  ...now,
                  emptyLine((now.at(-1)?.row ?? 0) + 1),
                ])
              }
              data-testid="typed-line-add"
            >
              {t('m8StAddLine')}
            </Button>
          </div>
        </div>
      ) : null}
      <PanelSubmit
        label={t('m8StSubmit')}
        busy={busy}
        testId="statement-submit"
      />
    </Form>
  );
}
