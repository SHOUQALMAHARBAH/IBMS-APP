'use client';

/**
 * 🔴 WALK FINDING M19 — THE CUSTOMER FILE GAINS THE HALF THAT COMES AFTER THE SALE.
 *
 * Her sentence asks for policies, claims, invoices and complaints on the customer file. Every
 * pane that was there belongs to the chain BEFORE a policy exists, so a customer the office had
 * actually sold to — which is every customer it earns from — opened a file that stopped at the
 * comparison and said nothing about what they hold, have claimed, owe, or have complained about.
 *
 * ## ⛔ EACH PANE IS THE RECORDS THEMSELVES, NOT A BUTTON TO A LIST SOMEWHERE ELSE
 *
 * Decision 182 ruling 4, verbatim: a file is a head, a journey and counted tabs showing **the
 * records themselves** — *«not a card with a paragraph and a button to a filtered list somewhere
 * else»*. The `market` pane on this same screen is still that older shape and says so in its own
 * comment; these four are not built that way.
 *
 * ## ⛔ AND NOT ONE WORD OF NEW ARABIC EXCEPT ONE ERROR SENTENCE
 *
 * Every heading, column and empty state here is a key its own destination screen already ships,
 * which is `CustomerConsentsPane`'s rule and for its reason: a pane describing the same rows in
 * different words would be a second vocabulary for one register, which is how two screens start
 * disagreeing about what a row says. ⚠️ The single exception is the invoices pane's load failure
 * — `/invoices` ships no load-error sentence of its own — written under decision 180 ruling 1
 * and registered in `docs/arabic-written-by-engineer.md`.
 *
 * ## ⚠️ FOUR STATES EACH, AND THE EMPTY ONE IS NOT THE ERROR ONE
 *
 * `null` means still loading; `[]` WITH an error means nobody could look; `[]` with no error
 * means there is nothing — three different sentences. Telling an office a customer has no claims
 * when what is true is that the read failed is decision 170's own defect.
 */

import { policyStatusToday } from '../../lib/policy/policy-status';
import { LtrOr } from '../ui/Ltr';
import { claimName, claimStateKey } from '../../lib/claim/claim-name';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import type { TranslationKey } from '../../lib/i18n/translations';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { lineDisplayName } from '../../lib/i18n/names';
import { invoiceNameText } from '../../lib/finance/invoice-number';
import { INVOICE_STATUS_LABEL_KEY } from '../../lib/finance/invoice-status';
import {
  listPoliciesForCustomer,
  type Policy,
} from '../../lib/policy/policy-api';
import { listClaims, type Claim } from '../../lib/claim/claim-api';
import { nullableLegalDisplayName } from '../../lib/i18n/names';
import {
  listInvoicesForCustomer,
  type Invoice,
} from '../../lib/finance/invoice-api';
import {
  listComplaints,
  type Complaint,
} from '../../lib/customer-service/complaint-api';
import { EmptyState, ErrorState } from '../ui/EmptyState';
import { SkeletonList } from '../ui/Skeleton';
import { Table, Td, Th } from '../ui/Table';

/**
 * The load / empty / error machinery all four panes need, written once.
 *
 * ⚠️ IT TAKES THE LOADER AS A FUNCTION rather than the rows as a prop, because a pane that
 * received rows would make the PAGE fetch four lists for a reader looking at one tab — four round
 * trips on every file open, three of them for panes nobody pressed.
 */
function useRecords<T>(
  load: () => Promise<T[]>,
  fallbackKey: TranslationKey,
): { rows: T[] | null; error: string | null } {
  const { t } = useLanguage();
  const [rows, setRows] = useState<T[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async () => {
    try {
      setRows(await load());
      setError(null);
    } catch (err) {
      /*
       * ⚠️ THE LIST BECOMES `[]` AND THE ERROR IS KEPT, so the render can tell «nothing is
       * recorded» from «the read failed» — `CustomerConsentsPane`'s own rule.
       */
      setRows([]);
      setError(actionErrorText(err, t, fallbackKey));
    }
  }, [load, t, fallbackKey]);

  useEffect(() => {
    /* ⚠️ WRAPPED — `react-hooks/set-state-in-effect` refuses the bare call, and the async wrapper
       is what defers the write past the effect's own run. */
    void (async () => {
      await run();
    })();
  }, [run]);

  return { rows, error };
}

function PaneFrame({
  testId,
  rows,
  error,
  loadingLabel,
  emptyTitle,
  children,
}: {
  testId: string;
  rows: readonly unknown[] | null;
  error: string | null;
  loadingLabel: string;
  emptyTitle: string;
  children: ReactNode;
}) {
  if (rows === null) {
    return (
      <div data-testid={testId}>
        <SkeletonList rows={3} label={loadingLabel} />
      </div>
    );
  }
  return (
    <div data-testid={testId}>
      {error ? (
        <ErrorState data-testid={`${testId}-error`} title={error} />
      ) : rows.length === 0 ? (
        <EmptyState data-testid={`${testId}-empty`} title={emptyTitle} />
      ) : (
        children
      )}
    </div>
  );
}

/**
 * A complaint's status in words, or the token itself when the map does not carry it.
 *
 * ⚠️ `Complaint.status` is `string` on this client (the api's own union is not mirrored),
 * so a bare index is a type error and a cast would be a silent lie the first time a seventh
 * status ships.
 */
function complaintStatusWord(
  status: string,
  t: (key: TranslationKey) => string,
): string {
  const key = (
    ENUM_LABEL.ComplaintStatus as Record<string, TranslationKey | undefined>
  )[status];
  return key ? t(key) : status;
}

/* ---- the four panes -------------------------------------------------------------------- */

export function CustomerPoliciesPane({ customerId }: { customerId: string }) {
  const { t, language } = useLanguage();
  const load = useCallback(
    () => listPoliciesForCustomer(customerId),
    [customerId],
  );
  const { rows, error } = useRecords<Policy>(load, 'policiesLoadError');

  return (
    <PaneFrame
      testId="customer-pane-policies"
      rows={rows}
      error={error}
      loadingLabel={t('policyCommonLoading')}
      emptyTitle={t('policiesNoneYet')}
    >
      <Table>
        <thead>
          <tr>
            <Th>{t('invColPolicy')}</Th>
            <Th>{t('policiesLineLabel')}</Th>
            <Th>{t('policyStatusLabel')}</Th>
            {/* Walk finding P6 — the end date, in the owner's own shipped column word. */}
            <Th>{t('providerOfficesColExpiry')}</Th>
          </tr>
        </thead>
        <tbody>
          {(rows ?? []).map((r) => (
            <tr key={r.id}>
              <Td>
                <a href={`/policies/${r.id}`}>
                  <LtrOr
                    value={r.policyNumber}
                    fallback={t('policiesNoNumberYet')}
                  />
                </a>
              </Td>
              {/*
                ⚠️ THE ARABIC LINE NAME WHEN THERE IS ONE — walk finding ن٦'s own shape, which
                this message has now paid for four times: the Arabic was already stored and was
                being dropped on the floor by the reader.
              */}
              {/*
                🔴 AND THROUGH `lineDisplayName`, BECAUSE A GATE REFUSED THE HAND-ROLLED VERSION
                BY NAME: «renders an insurance line as STORED — call lineDisplayName». It was
                right twice over — the shared resolver also TRIMS, so a whitespace-only Arabic
                name rendered blank in my version, which is ن٦ again one layer down.
              */}
              <Td>{lineDisplayName(r, language)}</Td>
              <Td>{t(ENUM_LABEL.PolicyStatus[policyStatusToday(r)])}</Td>
              <Td>
                {r.expiryDate
                  ? formatDate(r.expiryDate, language)
                  : t('commonEmptyField')}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </PaneFrame>
  );
}

export function CustomerClaimsPane({ customerId }: { customerId: string }) {
  const { t, language } = useLanguage();
  const load = useCallback(
    async () => (await listClaims({ customerId })).items,
    [customerId],
  );
  const { rows, error } = useRecords<Claim>(load, 'claimsQueueLoadError');

  return (
    <PaneFrame
      testId="customer-pane-claims"
      rows={rows}
      error={error}
      loadingLabel={t('commonLoading')}
      emptyTitle={t('claimsQueueNoneYet')}
    >
      <Table>
        <thead>
          <tr>
            <Th>{t('claimsQueueColNumber')}</Th>
            <Th>{t('m10ColCompany')}</Th>
            <Th>{t('claimsQueuePolicyLabel')}</Th>
            <Th>{t('claimsQueueColStage')}</Th>
            <Th>{t('m10ColResponsible')}</Th>
            <Th>{t('claimsQueueLossDateLabel')}</Th>
          </tr>
        </thead>
        <tbody>
          {(rows ?? []).map((r) => (
            <tr key={r.id}>
              <Td>
                <a href={`/claims/${r.id}`}>{claimName(r, t)}</a>
              </Td>
              {/* MODULE 10 Part 3 — the customer's claims say WHICH company holds each one, who in
                  the office is responsible for it, and whether the company is late answering. */}
              <Td>
                {(r.follow
                  ? nullableLegalDisplayName(
                      {
                        legalName: r.follow.insurerLegalName,
                        legalNameAr: r.follow.insurerLegalNameAr,
                      },
                      language,
                    )
                  : null) ?? t('commonNameNotResolved')}
              </Td>
              <Td>
                <LtrOr
                  value={r.policyNumber}
                  fallback={t('policiesNoNumberYet')}
                />
              </Td>
              <Td data-customer-claim-state={r.status}>
                {t(claimStateKey(r))}
                {r.follow?.late ? ` · ${t('m10LateBadge')}` : ''}
              </Td>
              <Td>{r.follow?.responsible?.name ?? t('m10NoResponsible')}</Td>
              <Td>{formatDate(r.lossDate, language)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </PaneFrame>
  );
}

export function CustomerInvoicesPane({ customerId }: { customerId: string }) {
  const { t, language } = useLanguage();
  const load = useCallback(
    () => listInvoicesForCustomer(customerId),
    [customerId],
  );
  /* ⚠️ THE ONE ENGINEER SENTENCE IN THIS FILE — `/invoices` ships no load-error of its own, so
     this is written under decision 180 ruling 1 and registered. */
  const { rows, error } = useRecords<Invoice>(load, 'invLoadError');

  return (
    <PaneFrame
      testId="customer-pane-invoices"
      rows={rows}
      error={error}
      loadingLabel={t('commonLoading')}
      emptyTitle={t('smNoRecords')}
    >
      <Table>
        <thead>
          <tr>
            <Th>{t('m7InvColNumber')}</Th>
            <Th>{t('invColTotal')}</Th>
            <Th>{t('invColDue')}</Th>
            <Th>{t('invColStatus')}</Th>
            <Th>{t('invColCollected')}</Th>
          </tr>
        </thead>
        <tbody>
          {(rows ?? []).map((r) => (
            <tr key={r.id}>
              <Td>{invoiceNameText(r, t)}</Td>
              <Td>{formatMoney(r.totalAmount, language, r.currency)}</Td>
              <Td>{formatDate(r.dueDate, language)}</Td>
              <Td>{t(INVOICE_STATUS_LABEL_KEY[r.status])}</Td>
              <Td>{formatMoney(r.collectedAmount, language, r.currency)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </PaneFrame>
  );
}

export function CustomerComplaintsPane({ customerId }: { customerId: string }) {
  const { t } = useLanguage();
  const load = useCallback(() => listComplaints({ customerId }), [customerId]);
  const { rows, error } = useRecords<Complaint>(load, 'complaintsLoadError');

  return (
    <PaneFrame
      testId="customer-pane-complaints"
      rows={rows}
      error={error}
      loadingLabel={t('complaintsLoading')}
      emptyTitle={t('complaintsNone')}
    >
      <Table>
        <thead>
          <tr>
            <Th>{t('complaintsColIssue')}</Th>
            <Th>{t('complaintsColStatus')}</Th>
            <Th>{t('complaintsColAssignee')}</Th>
          </tr>
        </thead>
        <tbody>
          {(rows ?? []).map((r) => (
            <tr key={r.id}>
              <Td>{r.issue}</Td>
              {/*
                ⚠️ GUARDED, because `Complaint.status` is typed `string` on this client while
                `ENUM_LABEL.ComplaintStatus` is a narrow six-member map. An unknown token falls
                back to ITSELF rather than crashing the pane — the `vendorTypeWord` precedent,
                where the raw value was the correct answer to a value the enum does not carry.
              */}
              <Td>{complaintStatusWord(r.status, t)}</Td>
              <Td>{r.responsibleEmployeeName ?? t('commonEmptyField')}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </PaneFrame>
  );
}
