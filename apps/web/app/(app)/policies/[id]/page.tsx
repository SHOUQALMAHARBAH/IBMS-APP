'use client';

import Link from 'next/link';
import {
  Button,
  ErrorState,
  Ltr,
  Note,
} from '../../../../components/ui';
import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import {
  PolicyContractPane,
  PolicyTerms,
} from '../../../../components/policy/PolicyContractPane';
import { OfficeStatedTab } from '../../../../components/gate/OfficeStatedTab';
import { IssuanceForm } from '../../../../components/policy/IssuanceForm';
import { OpenForUnsavedPaper } from '../../../../components/paper/OfferedPapers';
import { PolicyCheckingBlock } from '../../../../components/policy/PolicyCheckingBlock';
import { CoverageCorrection } from '../../../../components/policy/CoverageCorrection';
import { EndorsementSection } from '../../../../components/policy/EndorsementSection';
import { PolicyCheckResult } from '../../../../components/policy/PolicyCheckResult';
import { NotifyClaimForm } from '../../../../components/claim/NotifyClaimForm';
import { hasAnyPermission, hasPermission } from '../../../../lib/auth/permissions';
import type {
  PolicyDetail as SharedPolicyDetail,
} from '../../../../lib/policy/policy-api';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import { useLanguage } from '../../../../lib/i18n/language-context';
import {
  insurerDisplayName,
  lineDisplayName,
} from '../../../../lib/i18n/names';
import { formatDate, formatMoney } from '../../../../lib/i18n/format';
import { policyStatusLabelKey, policyStatusToday } from '../../../../lib/policy/policy-status';
import { ApiError, apiGet } from '../../../../lib/auth/api-client';
import {
  pageStackStyle,
  smallButtonStyle,
} from '../../../../components/lead/lead.styles';
import {
  detailSectionStyle,
  profileFieldLabelStyle,
  profileFieldValueStyle,
  profileGridStyle,
} from '../../../../components/prospect/prospect.styles';
import { WorkflowHistoryLink } from '../../../../components/ui/WorkflowHistoryLink';
import { SharedCommissionCard } from '../../../../components/partner-share/SharedCommissionCard';
import { RecordPage } from '../../../../components/templates';
import { usePublishRecordTrail } from '../../../../components/app/record-trail';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { IssuedFromBranch } from '../../../../components/compliance/IssuedFromBranch';
import { RenewalStudyStamp } from '../../../../components/compliance/RenewalStudyStamp';
import { PolicyEndNotices } from '../../../../components/renewal/PolicyEndNotices';

/**
 * DERIVED from the API client's own `Policy`, not re-declared beside it.
 *
 * This interface used to list its fields by hand, and twice that cost the page a capability the endpoint
 * was already returning: `checking` (recorded in the comment that used to sit here) and then
 * `issuanceComplete`, which the claim-notify control needs to know whether a policy has been issued. An
 * interface that merely LACKS a field the payload carries is not a type error, so nothing fails — the
 * field simply never arrives. The comment recording the first instance did not prevent the second, which
 * is the shape this codebase keeps retiring: a note where a structure was needed.
 *
 * Deriving makes the page unable to CONTRADICT the API on any shared field, and unable to miss one. The
 * same move the insurer work made for the same reason, which is what caught the nameless-insurer case.
 *
 * ⚠️ AND THIS PARAGRAPH USED TO END «`recommendation` is intersected because it is genuinely absent
 * from `Policy` — this detail read returns it and the list read does not. That is the only field this
 * page may declare for itself.» — WHICH WAS FALSE WHEN WRITTEN. The detail read returns no such
 * field; measured in message 60 and ruled on by owner decision 174 ruling 3. Kept as history and
 * corrected rather than deleted, because the sentence is the evidence for the paragraph below it:
 * the structure protected this page from MISSING a field and nothing protected it from DECLARING one.
 */
/*
 * ⛔ AND THERE IS NO `recommendation` MEMBER — OWNER DECISION 174 RULING 3, 29 November 2026.
 *
 * This type used to intersect `SharedPolicyDetail` with an optional `recommendation` chain, and the
 * header above called that "the only field this page may declare for itself". Measured in message
 * 60: `PolicyView` lists 28 fields and `recommendation` has never been among them, `toView` never
 * sets one, and `GET /policies/:id` is this page's only read — so the «Commercial Terms» block that
 * read it was dead from the day it was written, and DECLARING a field the server does not send is
 * not a type error either. That is the same blindness the header was written about, one direction
 * over: the header guards against the page MISSING a field the payload carries, and nothing guarded
 * against it INVENTING one.
 *
 * ⟶ So the page now derives its whole shape and declares nothing of its own, which makes both
 * directions structural rather than disciplinary. Her ruling: «يُشال الآن» — and ⛔ nothing goes in
 * its place, because what a policy screen should say about the accepted quotation's commercial terms
 * «يُقرَّر مع «صفحة الوثيقة الكاملة» في الشكل ٣–٥».
 */
const broughtInStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3)',
  marginBlock: 'var(--space-3)',
};

type PolicyDetail = SharedPolicyDetail;

export default function PolicyDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();

  const [policy, setPolicy] = useState<PolicyDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // A refund or a paper left on an endorsement opens this pane (a policy with no opportunity).
  const pane = useSearchParams().get('pane');
  const [tab, setTab] = useState(pane ?? 'details');
  const [issuing, setIssuing] = useState(false);
  const [isLoading2, setIsLoading2] = useState(true);

  const load = useCallback(async () => {
    try {
      setIsLoading2(true);
      const response = await apiGet<PolicyDetail>(`/policies/${params.id}`);
      setPolicy(response);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 404
          ? t('poldNotFound')
          : actionErrorText(err, t, 'poldPleaseTryAgain'),
      );
    } finally {
      setIsLoading2(false);
    }
  }, [params.id, t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  useEffect(() => {
    if (!user) return;
    // Deferred through an async IIFE so the first `setIsLoading` inside
    // `load` does not run synchronously in the effect body — the same
    // shape every other data-loading screen here uses (see
    // `app/(app)/customers/page.tsx`).
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  /*
   * 🔴 THE BACK BUTTON WAS AT THE BOTTOM OF THE PAGE, below three forms — so leaving this record
   * meant scrolling past the checking block and the claim form to find the way out. It is the
   * shell's breadcrumb now, which `AppNavbar` draws on every screen.
   *
   * ⚠️ The trail ENDS with this policy, because `Breadcrumb` links a crumb only while it is not
   * the last one: the last crumb is the page the reader is on (182/6). ⛔ `poldBack` stays in the
   * dictionary unrendered.
   *
   * ⚠️ AND IT SITS ABOVE THE FOUR EARLY RETURNS. This screen returns separately for loading,
   * for a load error, for a missing policy and for the record — so a hook written beside the
   * record's own render is called conditionally, which `react-hooks/rules-of-hooks` names by
   * line. That is the recorded trap, and the guard caught it here too.
   */
  usePublishRecordTrail(
    policy
      ? [
          { label: t('navPolicies'), href: '/policies' },
          {
            label: policy.policyNumber ?? t('poldPolicyDetails'),
            ltr: Boolean(policy.policyNumber),
          },
        ]
      : [],
  );

  if (isLoading || !user) return null;

  if (isLoading2) {
    return (
      <main style={pageStackStyle}>
      {/*
        `<main>`, not a `<div>`. A page with no `main` landmark is a page a screen reader cannot
        skip to, and these are record screens where the rail is long — so the cost falls on
        exactly the reader who most needs the shortcut. All four branches take it, because a
        landmark present only in the populated state is one the loading and refused states lack.
      */}
        <p>{t('poldLoading')}</p>
      </main>
    );
  }

  if (loadError) {
    return (
      <main style={pageStackStyle}>
      {/*
        `<main>`, not a `<div>`. A page with no `main` landmark is a page a screen reader cannot
        skip to, and these are record screens where the rail is long — so the cost falls on
        exactly the reader who most needs the shortcut. All four branches take it, because a
        landmark present only in the populated state is one the loading and refused states lack.
      */}
        {/*
          `<p role="alert">`, not a bare `<div>`. This screen rendered its load failure in a div with no
          role, so a sighted reader saw the error and a screen-reader user was never told — the screen
          lying by omission to one class of user, and the affected reader has no way to notice. Every
          other screen in this app announces it; `test/load-error-alert.test.ts` now fails a load-error
          branch that does not.
        */}
        <ErrorState title={loadError} />
        <button
          type="button"
          style={smallButtonStyle}
          onClick={() => router.push('/opportunities')}
        >
          {t('poldBackToList')}
        </button>
      </main>
    );
  }

  if (!policy) {
    return (
      <main style={pageStackStyle}>
      {/*
        `<main>`, not a `<div>`. A page with no `main` landmark is a page a screen reader cannot
        skip to, and these are record screens where the rail is long — so the cost falls on
        exactly the reader who most needs the shortcut. All four branches take it, because a
        landmark present only in the populated state is one the loading and refused states lack.
      */}
        <p>{t('poldNotFound2')}</p>
      </main>
    );
  }

  // One shared, enum-exact mapping (lib/policy/policy-status.ts) rather than
  // the two local Record<string, string> maps this page used to carry. Those
  // listed PLACEMENT_REQUESTED and CHECKED — neither is a real PolicyStatus —
  // and omitted CHECKING_IN_PROGRESS, DISCREPANCY, VERIFIED and ACTIVE, so a
  // completed policy showed the literal token "ACTIVE" in both languages.
  const statusKey = policyStatusLabelKey(policyStatusToday(policy));
  const displayStatus = statusKey ? t(statusKey) : policy.status;


  /*
   * THE THREE PANES, AND TWO ARE GATED ON THE CODES THEIR OWN ACTS CARRY.
   *
   * ⚠️ THE CHECKING TAB RENDERS FOR A READER WHO CANNOT CHECK, PROVIDED THERE IS A RESULT TO
   * READ. `PolicyCheckResult` was never gated on a permission and must not become so — what a
   * check FOUND is a fact about the policy, and hiding it behind the code for PERFORMING one would
   * take information away that this screen exists to show. ⛔ But an empty checking tab for a
   * reader who can neither check nor read a result is decision 170's defect, so the tab needs one
   * of the two.
   *
   * ⛔ The count is `null` on all three: they hold facts and forms, never collections.
   *
   * ⛔ AND NO NEW ARABIC — each tab takes the heading its own pane already shipped:
   * `policyQcHeading` is `PolicyCheckingBlock`'s own `<strong>` and `claimNotifyButton` is
   * `NotifyClaimForm`'s. My first draft invented `poldCheckingTab`/`poldClaimTab`, which is
   * the SECOND time today a key was written from memory rather than read (180/1).
   */
  const canCheck = hasAnyPermission(user, ['policy.check']);
  const canNotify = hasAnyPermission(user, ['claim.notify']);
  // Endorsements are read on the opportunity; a policy brought in has none, so they are read here.
  const readsEndorsements =
    policy.opportunityId === null && hasPermission(user, 'endorsement.read');
  const tabs = [
    { key: 'details', label: t('poldBasicInformation'), count: null },
    // Module 7 — nothing to show before the policy is issued.
    ...(policy.schedules.length > 0
      ? [{ key: 'contract', label: t('m7ContractHeading'), count: null }]
      : []),
    ...(policy.gatePolicyId
      ? [{ key: 'stated', label: t('m19OiStatedTab'), count: null }]
      : []),
    ...(readsEndorsements
      ? [
          {
            key: 'endorsements',
            label: t('endorsementSectionHeading'),
            count: null,
          },
        ]
      : []),
    ...(canCheck || policy.checking
      ? [{ key: 'checking', label: t('policyQcHeading'), count: null }]
      : []),
    ...(canNotify
      ? [{ key: 'claim', label: t('claimNotifyButton'), count: null }]
      : []),
  ];
  const canIssue =
    policy.status === 'PLACEMENT_CONFIRMED' &&
    policy.discard === null &&
    hasPermission(user, 'policy.issue');
  const canEndorse =
    policy.schedules.length > 0 &&
    policy.discard === null &&
    hasPermission(user, 'endorsement.create') &&
    hasPermission(user, 'opportunity.read');
  const activeTab = tabs.some((item) => item.key === tab) ? tab : tabs[0].key;

  return (
    <main style={pageStackStyle}>
      {/*
        `<main>`, not a `<div>`. A page with no `main` landmark is a page a screen reader cannot
        skip to, and these are record screens where the rail is long — so the cost falls on
        exactly the reader who most needs the shortcut. All four branches take it, because a
        landmark present only in the populated state is one the loading and refused states lack.
      */}
      {/*
        * `RecordPage` — owner decision 195 ruling 1. This was an `<h1>`, a `<p>` carrying one
        * link, two unheaded field grids, three forms and a back button at the very bottom.
        *
        * ⚠️ THE POLICY NUMBER IS THE RECORD'S NAME NOW, not a field in the grid. The `<h1>` read
        * «تفاصيل الوثيقة — POL-123» and the grid then repeated the number as its own first field:
        * two copies of one fact in one viewport (153/1). The field is removed and the name carries
        * it, with the screen's own word as the fallback for a policy that has no number yet.
        *
        * ⚠️ AND THE STATUS IS THE BADGE, lifted out of the grid for the same reason. ⛔ Its tone is
        * `neutral` FOR EVERY STATUS, which is a refusal rather than laziness: a tone per status
        * asserts how alarming each one is, and nobody has decided that for a policy. The WORD is
        * the fact, and `policyStatusLabelKey` is the one shared enum-exact map that supplies it.
        *
        * ⛔ AND NO JOURNEY: a policy's path is drawn by `PolicyCheckingBlock`'s own controls, and a
        * second bar over it would be two answers to «where has this got to».
        */}
      <RecordPage
        monogram={(policy.policyNumber ?? t('poldPolicyDetails'))
          .trim()
          .slice(0, 2)}
        name={
          policy.policyNumber ? (
            <Ltr>{policy.policyNumber}</Ltr>
          ) : (
            t('poldPolicyDetails')
          )
        }
        status={{ label: displayStatus, tone: 'neutral' }}
        facts={
          policy.gatePolicyId
            ? [
                {
                  label: t('m19OiSource'),
                  value: (
                    <span data-testid="policy-from-company">
                      {t('m19OiBadge')}
                    </span>
                  ),
                },
              ]
            : []
        }
        // A placed policy waits for its issuing, and this is the page the policies list opens.
        primaryAction={
          canIssue ? (
            <Button
              variant="primary"
              onClick={() => setIssuing(true)}
              data-testid="policy-issue-open"
            >
              {t('policyIssueButton')}
            </Button>
          ) : null
        }
        /* Owner decision 41 — this policy's state history, without a pasted uuid. Renders nothing
           without `workflow-history.read`. ⚠️ It loses its own margin `<p>`: the template owns the
           spacing of its action area. */
        moreActions={
          <>
            {canEndorse && policy.opportunityId ? (
              <Link
                href={`/opportunities/${policy.opportunityId}?pane=endorsements`}
                data-testid="policy-endorsements-link"
              >
                {t('endorsementSectionHeading')}
              </Link>
            ) : null}
            <WorkflowHistoryLink entityType="Policy" entityId={policy.id} />
          </>
        }
        journey={[]}
        journeyLabels={null}
        tabs={tabs}
        activeTab={activeTab}
        onSelectTab={setTab}
        tabStripLabel={policy.policyNumber ?? t('poldPolicyDetails')}
      >
        {activeTab === 'details' ? (
          <div data-testid="policy-details">
        {/*
          🔴 OWNER DECISION 173 ROW 23 — «على الوثيقة والطلب والتوصية», the first of her three.
          Owner decision 124 is the stamp behind it: written at creation from the issuing
          employee's own branch and frozen by a database trigger, so an employee transferring
          does not move a policy that is finished.
        */}
        <IssuedFromBranch branch={policy.issuedFromBranch} />
        {policy.broughtIn ? (
          <div style={broughtInStyle} data-testid="policy-brought-in">
            <Note tone="info">{t('c2BiSourceNote')}</Note>
            {policy.broughtIn.coverWritten ? null : (
              <CoverageCorrection
                policy={policy}
                canIssue={
                  policy.discard === null && hasPermission(user, 'policy.issue')
                }
                onCorrected={load}
              />
            )}
          </div>
        ) : null}
        <RenewalStudyStamp stamped={policy.issuedUnderRenewalStudy} />
        <div style={profileGridStyle}>
          {/*
            🔴 CLOSURE B ITEM 40 (decision 191) — «صفحة الوثيقة بلا شركة التأمين وفرعها».
            The policy file named neither the insurer it is placed with nor the insurance line it
            covers, which are the two facts that say WHAT this policy IS. A reader had to open the
            opportunity behind it to learn who carries the risk.

            ⛔ NOT ONE WORD WAS WRITTEN AND NOTHING WAS ADDED TO THE WIRE. `poldInsurer`
            («شركة التأمين») and `policiesLineLabel` («فرع التأمين») both ship, and
            `insurer {name, nameAr}`, `insuranceLine` and `insuranceLineAr` have all been on this
            read for as long as it has existed. ⚠️ `poldInsurer` was a DEAD KEY — written for this
            cell and rendered nowhere — which is why the words needed no deciding.

            ⚠️ The insurer is CONDITIONAL and the line is not: `insurer` is nullable on the wire
            (`{...} | null`), and the nullish read is deliberate — Prisma sends an omitted relation
            as `undefined`, the `=== null` trap this repository has now paid for four times.
          */}
          {policy.insurer && (
            <div>
              <div style={profileFieldLabelStyle}>{t('poldInsurer')}</div>
              <div style={profileFieldValueStyle}>
                <bdi>{insurerDisplayName(policy.insurer, language)}</bdi>
              </div>
            </div>
          )}

          <div>
            <div style={profileFieldLabelStyle}>{t('policiesLineLabel')}</div>
            <div style={profileFieldValueStyle}>
              <bdi>{lineDisplayName(policy, language)}</bdi>
            </div>
          </div>

          <div>
            <div style={profileFieldLabelStyle}>{t('poldInceptionDate')}</div>
            <div style={profileFieldValueStyle}>
              {/*
                `inceptionDate` is NULLABLE on the API and this page rendered it as though it were not —
                found by deriving `PolicyDetail` from `Policy` rather than re-declaring it. A policy that
                is PLACED but not yet ISSUED has none, and `new Date(null)` formats as "Invalid Date",
                which tells the reader the system is broken rather than that the date is not set yet.
              */}
              <bdi>
                {policy.inceptionDate
                  ? formatDate(policy.inceptionDate, language)
                  : t('poldInceptionNotSet')}
              </bdi>
            </div>
          </div>

          {/*
            🔴 WALK 2 ROW 4 — «صفحة الوثيقة بلا تاريخ انتهاء، وهو موجود في القاعدة وفي ملف العميل».
            `expiryDate` was on the wire from the first version of this route and this page drew
            the inception, the created-at and the updated-at and not it. ⟶ Beside its own
            inception, where a reader comparing the two is already looking.
          */}
          <div>
            <div style={profileFieldLabelStyle}>{t('poldExpiryDate')}</div>
            <div style={profileFieldValueStyle}>
              <bdi data-policy-expiry={policy.expiryDate ?? ''}>
                {policy.expiryDate
                  ? formatDate(policy.expiryDate, language)
                  : t('poldExpiryNotRecorded')}
              </bdi>
            </div>
          </div>

          {policy.customer && (
            <div>
              <div style={profileFieldLabelStyle}>{t('poldCustomer')}</div>
              <div style={profileFieldValueStyle}>
                <bdi>{policy.customer.legalName}</bdi>
              </div>
            </div>
          )}

          <div>
            <div style={profileFieldLabelStyle}>{t('poldCreated')}</div>
            <div style={profileFieldValueStyle}>
              <bdi>
                {formatDate(policy.createdAt, language)}
              </bdi>
            </div>
          </div>

          <div>
            <div style={profileFieldLabelStyle}>{t('poldUpdated')}</div>
            <div style={profileFieldValueStyle}>
              <bdi>
                {formatDate(policy.updatedAt, language)}
              </bdi>
            </div>
          </div>
        </div>
      <div style={detailSectionStyle}>
        <div style={profileGridStyle}>
          {/* ROWS 16 AND 71 — fixed 2026-11-06 (module 0-c batch 6).
               This read `policy.recommendation.recommendedQuotation.premium` RAW: the QUOTED
               premium, unformatted, with no currency and no thousands separator, on the screen a
               person opens to see what a policy costs. `formatMoney` was used ZERO times in this
               whole file.
               It now reads the POLICY'S OWN fields. `requestedPremium` is the same figure the
               quotation carried — `PlacePolicyDto` takes it from the accepted recommendation — so
               nothing is lost by sourcing it from the policy, and the optional `recommendation`
               chain stops being load-bearing for the one number that must always render.
               `issuedPremium` is the premium the insurer actually issued, has been on this wire
               all along, and appeared NOWHERE on this screen. It renders only once issued, under
               the shipping `policyIssuedPremiumLabel` («القسط الصادر»), so no word was invented.
               STILL OWED AND NOT GUESSED: `policy.premiumVariance` is on the wire too and is the
               figure a checker actually acts on, and NO shipping Arabic names a premium variance.
               One word is owed; it is the owner's, and inventing it here is exactly what this
               batch may not do. `poldPremium` («القسط») is likewise unqualified beside an issued
               premium — a second word of hers would settle it. */}
          <div>
            <div style={profileFieldLabelStyle}>{t('poldPremium')}</div>
            <div style={profileFieldValueStyle}>
              <bdi>
                {formatMoney(policy.requestedPremium, language, policy.currency)}
              </bdi>
            </div>
          </div>

          {policy.issuedPremium !== null && (
            <div>
              <div style={profileFieldLabelStyle}>
                {t('policyIssuedPremiumLabel')}
              </div>
              <div style={profileFieldValueStyle}>
                <bdi>
                  {formatMoney(policy.issuedPremium, language, policy.currency)}
                </bdi>
              </div>
            </div>
          )}
        </div>
      </div>
            {/* Module 13 part 2 — nothing is drawn for a policy whose commission nobody shares. */}
            <SharedCommissionCard policyId={policy.id} />
            {/* MODULE 18 ITEM 5 (art. 16/م) — that the customer was told when this policy ends. After
                its facts, so it does not cut them in two; nothing for a reader with neither code. */}
            <PolicyEndNotices policyId={policy.id} />
            <PolicyTerms schedules={policy.schedules} />
          </div>
        ) : null}

        {activeTab === 'contract' ? (
          <PolicyContractPane contract={policy.contract} />
        ) : null}

        {activeTab === 'checking' ? (
          <div data-testid="policy-checking">
            {/* Process 20. This is the screen a Policy Checking Officer can actually reach: their
                three permissions do not include `opportunity.read`, so the copy of this block on
                /opportunities/[id] was unreachable for the one role whose job it is. */}
            {/*
              MESSAGE 60 §1 ITEM 2 — THE RESULT, ON THE SCREEN THAT OFFERS THE CHECK.
              This page mounted the form and rendered NO result at all: a Policy Checking Officer
              could record a check here and then had to reach `/opportunities/[id]` to see what it
              found — a screen their role cannot open, needing `opportunity.read`. So the one
              reader of this form was the one reader who could never see its answer.
            */}
            {policy.checking ? (
              <PolicyCheckResult
                checklist={policy.checking.checklist}
                /* 🔴 WALK FINDING C7 — the outcome sentence, which this screen never drew. */
                discrepancyFound={policy.checking.discrepancyFound}
                testId="policy-check-result"
              />
            ) : null}

            {policy.status === 'DISCREPANCY' ? (
              <CoverageCorrection
                policy={policy}
                canIssue={
                  policy.discard === null && hasPermission(user, 'policy.issue')
                }
                onCorrected={load}
              />
            ) : policy.status === 'CHECKING_IN_PROGRESS' &&
              policy.checking?.discrepancyFound ? (
              <Note data-testid="corrected-waits">{t('c1FixSaved')}</Note>
            ) : null}

            <PolicyCheckingBlock
              policy={policy}
              acceptedCoverage={policy.acceptedCoverage}
              canCheck={canCheck}
              onChecked={load}
            />
          </div>
        ) : null}

        {activeTab === 'stated' ? (
          <OfficeStatedTab policyId={policy.id} onReturned={load} />
        ) : null}

        {activeTab === 'endorsements' ? (
          <div data-testid="policy-pane-endorsements">
            <EndorsementSection
              of={{ policyId: policy.id }}
              canManage={hasPermission(user, 'endorsement.create')}
              canApproveRefund={hasPermission(user, 'refund.approve')}
              canDiscard={hasPermission(user, 'endorsement.discard')}
              dutySegregationMode={user.dutySegregationMode ?? 'SEGREGATED'}
              currentUserId={user.id}
            />
          </div>
        ) : null}

        {activeTab === 'claim' ? (
          <div data-testid="policy-claim">
            {/*
              IMPROVEMENTS § 1.84 — the same argument as the block above, for a different role, and
              this page is now the third instance of it. `claim.notify` is held by
              SALES_RELATIONSHIP_OFFICER and CLAIMS_OFFICER; Sales holds `opportunity.read` and
              works in the pipeline, Claims does not and works from the policy. The only surface
              offering the notify form was `/opportunities/[id]`, so a Claims Officer could not
              raise a claim from anywhere they could navigate to.

              ONE implementation, two mount points — `ClaimSection` on the opportunity consumes the
              same component. Not a second place claim notification is written.
            */}
            <NotifyClaimForm
              policy={policy}
              canNotify={canNotify}
              onDone={load}
            />
          </div>
        ) : null}
      </RecordPage>
      {/* Opened from the bell for a paper left behind in the issuance panel: the same panel. */}
      {canIssue ? (
        <OpenForUnsavedPaper onArrive={() => setIssuing(true)} />
      ) : null}
      {canIssue ? (
        <IssuanceForm
          policy={policy}
          open={issuing}
          onClose={() => setIssuing(false)}
          onIssued={async () => {
            setIssuing(false);
            await load();
          }}
        />
      ) : null}
    </main>
  );
}
