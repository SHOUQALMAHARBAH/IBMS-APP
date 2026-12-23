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
  /*
   * 🔴 THE DEFAULT IS «بدها شغل» NOW — WALK FINDING L11, AND IT REVERSES THIS FILE'S OWN
   * EARLIER REASONING.
   *
   * The paragraph above argued for «الكل», citing 67-B item 19's lesson about a default that
   * makes a claim nobody made, and every clause of it held. Her walk answers it directly: the
   * queue «shows what needs work by default». ⚠️ An officer opening a compliance queue is
   * there to work it, and a first screen led by files that are already finished is a list they
   * must filter before they can start.
   *
   * ⛔ THE OTHER VIEW IS ONE CLICK AWAY and the box says which view they are in, so nothing is
   * hidden — which is the half 67-B item 19 was actually about.
   */
  const [onlyNeedsWork, setOnlyNeedsWork] = useState(true);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(0);

  const loadQueue = useCallback(async () => {
    try {
      /*
       * 🔴 WALK FINDING L11 — THE FILTER AND THE PAGE TRAVEL TOGETHER.
       *
       * This called `listKycRecords()` with no argument and filtered the answer on the client,
       * which was right while the list was unpaginated — «needs work» is SIX of the eight
       * stages and `status` takes one. ⚠️ Paging makes that wrong: a client-side filter over
       * one page shows fewer rows than the page claims, beside a total counting files the
       * reader cannot see.
       */
      const result = await listKycRecords({
        needsWork: onlyNeedsWork || undefined,
        page: page || undefined,
      });
      setItems(result.items);
      setTotal(result.total);
      setPageSize(result.pageSize);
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
  }, [t, onlyNeedsWork, page]);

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
    /*
     * 🔴 WALK FINDING P9 — THE COUNTERS REFRESH AFTER AN ACT.
     *
     * The merge above is instant feedback and is kept: the row shows its new outcome without a
     * round trip. ⚠️ But it is a patch to ONE row, so after approving a file the total still
     * counted it, and under «bدها شغل» the finished file stayed on screen in a list that is
     * supposed to be what is left to do.
     *
     * ⟶ The query runs again. The patch answers «did my click land»; the reload answers «what
     *   is on this list now», and only the api can answer the second — membership of the
     *   needs-work set and the total are both its facts.
     *
     * ⛔ NOT AWAITED HERE. This is called from the row's own handler and the reader has already
     * seen their change; blocking that handler on a second round trip would make every act feel
     * twice as slow for a number beside the list.
     */
    void loadQueue();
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
          /* ⛔ NO CLIENT-SIDE FILTER ANY MORE — the query does it, so the rows, the count and
             the page all describe the same set. */
          items
        }
        onItemChanged={handleItemChanged}
        page={page}
        pageSize={pageSize}
        total={total}
        onPageChange={setPage}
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
