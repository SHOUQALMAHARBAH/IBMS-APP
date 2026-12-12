'use client';

import { useCallback, useEffect, useState } from 'react';
import { errorStyle } from '../../../../components/auth/auth-form.styles';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  listKycRecords,
  type KycQueueRecord,
  type KycRecord,
} from '../../../../lib/kyc/kyc-api';
import { KYC_NEEDS_WORK } from '../../../../lib/kyc/kyc-status-labels';
import { kycNeedsWorkFilterStyle } from '../../../../components/customer/customer.styles';
import { ApiError } from '../../../../lib/auth/api-client';
import { ErrorState } from '../../../../components/ui';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { KycQueue } from '../../../../components/customer/KycQueue';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { hasPermission } from '../../../../lib/auth/permissions';
import {
  permissionRefusalAnyOf,
  reducedCapability,
} from '../../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../../lib/i18n/action-error';

// Roles the seeded permission grid grants `kyc.approve` to — the queue is
// COMPLIANCE_OFFICER-only; the backend independently enforces this
// regardless of what this page renders.

export default function KycQueuePage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t } = useLanguage();

  const [items, setItems] = useState<KycQueueRecord[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  /*
   * 🔴 CLOSURE B ITEM 20 (decision 191) — «قائمة «اعرف عميلك» بفلتر «بدها شغل»».
   *
   * ⚠️ FILTERED ON THE CLIENT, DELIBERATELY. `GET /kyc-records` takes ONE `status`
   * (`ListKycRecordsQueryDto`), and «بدها شغل» is SIX of the eight stages — so the query string
   * cannot express it, and this list is unpaginated (a bare `KycQueueRecord[]`, no envelope), so
   * every row is already here. Filtering what is already loaded needs no api change and no second
   * request.
   *
   * ⛔ AND THE DEFAULT IS «الكل», NOT «بدها شغل». Arriving at a filtered list would silently hide
   * approved and rejected files from a reader who did not choose that — 67-B item 19's lesson
   * about a default that makes a claim nobody made.
   */
  const [onlyNeedsWork, setOnlyNeedsWork] = useState(false);

  const loadQueue = useCallback(async () => {
    try {
      const result = await listKycRecords();
      setItems(result);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusalAnyOf(t, 'kycQueueRefusalAct', [
              'kyc.capture',
              'kyc.approve',
            ])
          : actionErrorText(err, t, 'commonTryAgain'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await loadQueue();
    })();
  }, [user, loadQueue, t]);

  if (isLoading || !user) return null;

  const canApprove = hasPermission(user, 'kyc.approve');

  function handleItemChanged(updated: KycRecord) {
    // The decision/screening endpoints return the generic KYCRecord shape,
    // not the queue's Customer-enriched row — merge onto the existing row
    // (same lesson as leads/page.tsx's handleLeadTransitioned) rather than
    // replacing it and losing customer.legalName/customerType.
    setItems((prev) =>
      prev
        ? prev.map((item) =>
            item.id === updated.id ? { ...item, ...updated } : item,
          )
        : prev,
    );
  }

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1, DRAWN BY `KycQueue` RATHER THAN BY THIS PAGE.
        *
        * ⚠️ AND THAT IS WHERE THE WORK IS. The queue carries 260 lines of per-row logic — the
        * screening hold with its three levels, the hold-acceptance reason, the combined-duty
        * declaration, four acts each gated on the file's own status — all of it stateful and all of
        * it that component's. Moving it into a page to satisfy a layout would be the larger change
        * and the riskier one; the component renders the template instead, which is the
        * `AccessAdministration` precedent from earlier in this message.
        *
        * ⛔ THE PAGE STILL OWNS WHAT THE PAGE KNOWS: the reduced-capability alert reads a
        * permission, the load refusal reads an error, and the «only what needs work» filter also
        * decides which items are passed. All three are handed down rather than reimplemented.
        */}
      <KycQueue
        items={
          /* 🔴 `null`, NOT `[]` — `null` is the LOADING state and `[]` is «nothing needs
             work». Passing an empty array for a queue that has not arrived told the reader
             there was nothing to do, which is a false claim about the office and the loading
             state the directive requires, gone. */
          items === null
            ? null
            : onlyNeedsWork
              ? items.filter((item) => KYC_NEEDS_WORK.includes(item.status))
              : items
        }
        onItemChanged={handleItemChanged}
        above={
          <>
            {/* TWO alerts on this screen contain the phrase "work the KYC queue" — this
                reduced-capability note and the load refusal below — because the act is named in
                both by design. Each carries its own hook so a test can address the one it means:
                scoping the assertion is the fix, never loosening it to whichever happens to render
                first. */}
            {!canApprove ? (
              <p role="alert" style={errorStyle} data-kyc-reduced-capability="">
                {reducedCapability(
                  t,
                  'kycQueueApproveCanAct',
                  'kycQueueApproveCannotAct',
                  'kyc.approve',
                )}
              </p>
            ) : null}
            {loadError ? (
              <ErrorState title={loadError} data-kyc-load-error="" />
            ) : null}
          </>
        }
        filters={
          /* ITEM 20 — the filter. A checkbox rather than a two-option `<select>`: it is one
             question with a yes/no answer, and a select arrives showing a value nobody chose.
             ⛔ And it stays a `<label>` wrapping its box rather than becoming a `Field`, which
             draws its label ABOVE the control — a tick box reads as its label's subject only when
             the words sit beside it. */
          <label style={kycNeedsWorkFilterStyle}>
            <input
              type="checkbox"
              checked={onlyNeedsWork}
              onChange={(event) => setOnlyNeedsWork(event.target.checked)}
              data-kyc-needs-work-filter=""
            />
            {t('kycQueueOnlyNeedsWork')}
          </label>
        }
      />
    </main>
  );
}
