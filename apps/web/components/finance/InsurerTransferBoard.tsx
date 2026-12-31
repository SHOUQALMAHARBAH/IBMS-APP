'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  listInstalmentsToRemit,
  recordInsurerTransfer,
  type InstalmentToRemit,
} from '../../lib/finance/invoice-api';
import { fromFils, jordanDayOf, toFils } from '../../lib/finance/instalments';
import { invoiceOfRowText } from '../../lib/finance/invoice-number';
import { actionErrorText } from '../../lib/i18n/action-error';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { insurerDisplayName } from '../../lib/i18n/names';
import { useAct } from '../employee/staff-form';
import { sfCheckBoxStyle } from '../employee/staff-file.styles';
import { cfQuietStyle, cfStackStyle } from '../claim/claim-follow.styles';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Note,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../ui';
import { ActForm } from '../ui/ActForm';
import { Ltr } from '../ui/Ltr';
import { SidePanel } from '../ui/SidePanel';
import { Toast } from '../ui/Toast';
import { financeFormStyle, listActionsStyle } from './invoice.styles';
import {
  TransferFields,
  useTransferFields,
  useTransferLabels,
} from './TransferFields';

/**
 * MODULE 8 part 3 item 8 — one transfer may cover several instalments, and says which.
 *
 * The instalments that were collected and matched and still owe the insurer something, one card per
 * insurer. The employee ticks the ones a transfer covered and writes the transfer once: its real day,
 * the bank's reference and the means. The api writes ONE numbered payment paper that names each.
 */
interface InsurerGroup {
  insurerId: string;
  name: string;
  rows: InstalmentToRemit[];
}

/** Only what was matched with the bank can be sent; the rest is listed with its day all the same. */
const ready = (row: InstalmentToRemit): boolean => row.reconciled;

const sumOf = (rows: readonly InstalmentToRemit[]): string =>
  fromFils(
    rows.reduce((sum, row) => sum + (toFils(row.insurerShare.left) ?? 0), 0),
  );

/**
 * Item 7 — the last day for sending it: the law's working days from the day THIS instalment was
 * collected, the insurer's own agreement beside it, and the earlier of the two is the one that alerts.
 */
function RemittanceDay({ row }: { row: InstalmentToRemit }) {
  const { t, language } = useLanguage();
  const { dueOn, daysLeft, lawDueOn, agreementDueOn } = row.deadline;
  if (dueOn === null) {
    return <span style={cfQuietStyle}>{t('m8TrNoFigure')}</span>;
  }
  const late = daysLeft !== null && daysLeft < 0;
  const day = (iso: string | null) =>
    iso === null ? t('m8TrNoAgreement') : formatDate(iso, language);
  return (
    <span data-remit-by={dueOn} data-late={String(late)}>
      <strong>{formatDate(dueOn, language)}</strong>{' '}
      <Badge tone={late ? 'danger' : 'neutral'}>
        {daysLeft === 0
          ? t('m8TrDueToday')
          : t(late ? 'm8TrLateBy' : 'm8TrDaysLeft', {
              الأيام: String(Math.abs(daysLeft ?? 0)),
            })}
      </Badge>
      <br />
      <span style={cfQuietStyle}>
        {t('m8TrLawAndAgreement', {
          القانون: lawDueOn === null ? t('m8TrNoFigureShort') : day(lawDueOn),
          الاتفاقية: day(agreementDueOn),
        })}
      </span>
    </span>
  );
}

export function InsurerTransferBoard({
  pressingOnly,
  onShowAll,
}: {
  /** Arrived from the bell: exactly the instalments it counted. */
  pressingOnly: boolean;
  onShowAll: () => void;
}) {
  const { t, language } = useLanguage();
  const [rows, setRows] = useState<InstalmentToRemit[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [openFor, setOpenFor] = useState<string | null>(null);
  const typedFor = useRef<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [toastToken, setToastToken] = useState(0);
  const { busy, error, setError, run } = useAct('m8TrFailed');
  const fields = useTransferFields();
  const labels = useTransferLabels();
  const money = useCallback(
    (amount: string) => formatMoney(amount, language),
    [language],
  );

  const load = useCallback(async () => {
    try {
      setRows(await listInstalmentsToRemit());
      setFailed(null);
    } catch (err) {
      setFailed(actionErrorText(err, t, 'm8TrLoadError'));
    }
  }, [t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  const groups = useMemo<InsurerGroup[]>(() => {
    const byInsurer = new Map<string, InsurerGroup>();
    for (const row of rows ?? []) {
      // An old debt that names no insurer is sent to nobody, and the api does not list it.
      if (row.insurerId === null) continue;
      if (pressingOnly && !row.deadline.pressing) continue;
      const group = byInsurer.get(row.insurerId) ?? {
        insurerId: row.insurerId,
        name: row.insurerName
          ? insurerDisplayName(
              { name: row.insurerName, nameAr: row.insurerNameAr },
              language,
            )
          : t('m8TrNoInsurerName'),
        rows: [],
      };
      group.rows.push(row);
      byInsurer.set(row.insurerId, group);
    }
    return [...byInsurer.values()];
  }, [rows, pressingOnly, language, t]);

  if (failed) {
    return <ErrorState title={failed} data-testid="insurer-transfers-failed" />;
  }
  if (rows === null) {
    return <SkeletonList rows={5} label={t('m8TrLoading')} />;
  }
  const showAll = pressingOnly ? (
    <Button
      variant="secondary"
      size="sm"
      onClick={onShowAll}
      data-testid="insurer-transfers-show-all"
    >
      {t('m8TrShowAll')}
    </Button>
  ) : null;
  if (groups.length === 0 && pressingOnly) {
    return (
      <EmptyState
        title={t('m8TrNonePressing')}
        action={showAll}
        data-testid="insurer-transfers-none-pressing"
      />
    );
  }
  if (groups.length === 0) {
    return (
      <EmptyState
        title={t('m8TrNone')}
        description={t('m8TrNoneNext')}
        action={<Link href="/invoices">{t('m8TrOpenInvoices')}</Link>}
        data-testid="insurer-transfers-none"
      />
    );
  }

  const open = groups.find((g) => g.insurerId === openFor) ?? null;
  const picked = open
    ? open.rows.filter((r) => chosen.has(r.instalmentId))
    : [];
  // The latest collection among what was chosen: the transfer cannot be dated before it.
  const notBefore = picked
    .map((r) => jordanDayOf(r.collectedAt))
    .sort()
    .at(-1);

  function toggle(ids: readonly string[], on: boolean) {
    setChosen((now) => {
      const next = new Set(now);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  return (
    <div style={cfStackStyle} data-testid="insurer-transfers">
      {pressingOnly ? (
        <Note tone="info">
          {t('m8TrOnlyPressing')} {showAll}
        </Note>
      ) : null}
      {groups.map((group) => {
        const ids = group.rows.filter(ready).map((r) => r.instalmentId);
        const mine = group.rows.filter((r) => chosen.has(r.instalmentId));
        return (
          <Card
            key={group.insurerId}
            title={group.name}
            description={t('m8TrWaiting', {
              العدد: String(group.rows.length),
              المبلغ: money(sumOf(group.rows)),
            })}
            data-transfer-insurer={group.insurerId}
          >
            <div style={cfStackStyle}>
              <Table data-pipeline-table="" data-testid="instalments-to-remit">
                <thead>
                  <tr>
                    <Th>{t('m8TrColChoose')}</Th>
                    <Th>{t('m8TrColCustomer')}</Th>
                    <Th>{t('m8TrColInvoice')}</Th>
                    <Th>{t('m8TrColInstalment')}</Th>
                    <Th>{t('m8TrColCollected')}</Th>
                    <Th>{t('m8TrColDue')}</Th>
                    <Th numeric>{t('m8TrColPremium')}</Th>
                    <Th numeric>{t('m8TrColTax')}</Th>
                    <Th numeric>{t('m8TrColFees')}</Th>
                    <Th numeric>{t('m8TrColGoes')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {group.rows.map((row) => (
                    <Tr
                      key={row.instalmentId}
                      data-instalment-to-remit={row.instalmentId}
                    >
                      <Td data-cell-label={t('m8TrColChoose')}>
                        <input
                          type="checkbox"
                          disabled={!ready(row)}
                          style={sfCheckBoxStyle}
                          checked={chosen.has(row.instalmentId)}
                          onChange={(e) =>
                            toggle([row.instalmentId], e.target.checked)
                          }
                          aria-label={t('m8TrChooseOne', {
                            العميل: row.customerLegalName,
                            المبلغ: money(row.insurerShare.left),
                          })}
                        />
                      </Td>
                      <Td data-cell-label={t('m8TrColCustomer')}>
                        <bdi>{row.customerLegalName}</bdi>
                      </Td>
                      <Td data-cell-label={t('m8TrColInvoice')}>
                        <Link href={`/invoices/${row.invoiceId}`}>
                          {invoiceOfRowText(row, t)}
                        </Link>
                        {row.policyNumber ? (
                          <>
                            <br />
                            <Ltr>{row.policyNumber}</Ltr>
                          </>
                        ) : null}
                      </Td>
                      <Td data-cell-label={t('m8TrColInstalment')}>
                        {t('m8TrInstalmentOf', {
                          الرقم: String(row.sequence),
                          العدد: String(row.instalmentCount),
                        })}
                      </Td>
                      <Td data-cell-label={t('m8TrColCollected')}>
                        {formatDate(row.collectedAt, language)}
                        {row.closedShort ? (
                          <p style={cfQuietStyle} data-closed-short="">
                            {t('m8TrClosedShort')}
                          </p>
                        ) : null}
                        {row.alreadyTaken ? (
                          <p
                            style={cfQuietStyle}
                            data-set-against-commission=""
                          >
                            {t('m9TransferSetOff')}
                          </p>
                        ) : null}
                        {ready(row) ? null : (
                          <>
                            <br />
                            <Link
                              href={`/invoices/${row.invoiceId}`}
                              data-testid="transfer-not-matched"
                            >
                              {t('m8TrNotMatched')}
                            </Link>
                          </>
                        )}
                      </Td>
                      <Td data-cell-label={t('m8TrColDue')}>
                        <RemittanceDay row={row} />
                      </Td>
                      <Td numeric data-cell-label={t('m8TrColPremium')}>
                        {money(row.insurerShare.leftPremium)}
                      </Td>
                      <Td numeric data-cell-label={t('m8TrColTax')}>
                        {money(row.insurerShare.leftTax)}
                      </Td>
                      <Td numeric data-cell-label={t('m8TrColFees')}>
                        {money(row.insurerShare.leftFees)}
                      </Td>
                      <Td numeric data-cell-label={t('m8TrColGoes')}>
                        <strong data-goes={row.insurerShare.left}>
                          {money(row.insurerShare.left)}
                        </strong>
                        {row.partlyRemitted ? (
                          <>
                            <br />
                            <span style={cfQuietStyle} data-left-for-insurer="">
                              {t('m8TrLeftMark')}
                            </span>
                          </>
                        ) : null}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
              {ids.length === 0 ? null : (
                <div style={listActionsStyle}>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={busy}
                    data-record-transfer={group.insurerId}
                    onClick={() => {
                      setError(null);
                      // With nothing ticked the whole card goes: the common transfer is «all of it».
                      if (mine.length === 0) toggle(ids, true);
                      // What was typed for one insurer's transfer never stands on another's.
                      if (typedFor.current !== group.insurerId) fields.clear();
                      typedFor.current = group.insurerId;
                      setOpenFor(group.insurerId);
                    }}
                  >
                    {t('m8TrRecord')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => toggle(ids, mine.length !== ids.length)}
                  >
                    {t(
                      mine.length === ids.length
                        ? 'm8TrChooseNone'
                        : 'm8TrChooseAll',
                    )}
                  </Button>
                </div>
              )}
            </div>
          </Card>
        );
      })}

      {open === null ? null : (
        <SidePanel
          open
          onClose={() => setOpenFor(null)}
          heading={t('m8TrPanelHeading', { الشركة: open.name })}
          closeLabel={t('commonClose')}
          error={error}
          testId="insurer-transfer-panel"
        >
          <ActForm
            labels={labels}
            blockedReason={picked.length === 0 ? t('m8TrNothingChosen') : null}
            onValidSubmit={() =>
              void run(async () => {
                const written = await recordInsurerTransfer({
                  instalmentIds: picked.map((r) => r.instalmentId),
                  ...fields.input(),
                });
                setToast(
                  written.repeated || !written.voucherNumber
                    ? t('m8TrRepeated')
                    : t('m8TrDone', {
                        الرقم: ltrIsolate(written.voucherNumber),
                        المبلغ: money(written.totalAmount ?? sumOf(picked)),
                      }),
                );
                setToastToken((n) => n + 1);
                toggle(
                  picked.map((r) => r.instalmentId),
                  false,
                );
                fields.clear();
                setOpenFor(null);
                await load();
              })
            }
            submitLabel={t('m8TrSubmit')}
            busy={busy}
            variant="primary"
            style={financeFormStyle}
            submitTestId="record-insurer-transfer"
          >
            <p
              style={cfQuietStyle}
              data-transfer-chosen={String(picked.length)}
            >
              {t('m8TrChosen', {
                العدد: String(picked.length),
                المبلغ: money(sumOf(picked)),
              })}
            </p>
            <TransferFields fields={fields} notBefore={notBefore} />
          </ActForm>
        </SidePanel>
      )}
      <Toast
        message={toast}
        token={toastToken}
        onDismiss={() => setToast(null)}
        testId="insurer-transfer-toast"
      />
    </div>
  );
}
