'use client';

import { OperationPaperButton } from '../../../../components/operation-form/OperationPaperPanel';
import { useCallback, useEffect, useState } from 'react';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  getVendor,
  getVendorDataShareReadiness,
  listVendorDpas,
  type DataProcessingAgreement,
  type DataShareNotReadyReason,
  type DataShareReadiness,
  type Vendor,
} from '../../../../lib/supporting-operations/vendor-api';
import {
  getVendorRelationship,
  type VendorRelationship,
} from '../../../../lib/supporting-operations/vendor-relationship-api';
import { isPermissionRefused } from '../../../../lib/auth/api-client';
import {
  vendorRiskTierWord,
  vendorTypeWord,
} from '../../../../lib/supporting-operations/vendor-words';
import {
  Button,
  ErrorState,
  Note,
  SkeletonList,
} from '../../../../components/ui';
import { RecordPage } from '../../../../components/templates';
import { usePublishRecordTrail } from '../../../../components/app/record-trail';
import { cfStackStyle } from '../../../../components/claim/claim-follow.styles';
import { MoneyLoadFailed } from '../../../../components/finance/money-list';
import { AgreementPane } from '../../../../components/vendor/AgreementPane';
import { AssessmentPane } from '../../../../components/vendor/AssessmentPane';
import { ReviewPane } from '../../../../components/vendor/ReviewPane';
import { SubProcessorPane } from '../../../../components/vendor/SubProcessorPane';
import {
  DisposalChecks,
  TerminationPane,
} from '../../../../components/vendor/TerminationPane';
import type { VendorPaneProps } from '../../../../components/vendor/vendor-pane';
import {
  missingListStyle,
  missingRowStyle,
} from '../../../../components/vendor/vendor.styles';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { formatDate } from '../../../../lib/i18n/format';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../../lib/i18n/action-error';

/**
 * OWNER DECISION 178/180 — one engineer-written Arabic sentence per readiness reason.
 *
 * `Record<DataShareNotReadyReason, TranslationKey>` and NOT a partial map: the union is closed, so
 * a reason added on the api without a sentence here fails to compile. Decision 148's rule — a
 * partial map over a closed union renders a BLANK CELL, which on a readiness screen reads as
 * «ready for no stated reason».
 */
const DATA_SHARE_REASON_LABEL_KEY: Record<
  DataShareNotReadyReason,
  TranslationKey
> = {
  RISK_TIER_NOT_ASSIGNED: 'vendReasonRiskTierNotAssigned',
  NO_SIGNED_DPA: 'vendReasonNoSignedDpa',
  DPO_HAS_NOT_APPROVED: 'vendReasonDpoHasNotApproved',
  VENDOR_TERMINATED: 'c1vReasonTerminated',
  VENDOR_ASSESSMENT_REFUSED: 'c1vReasonRefused',
};

/**
 * 🔴 WALK 17 — WHICH TAB EACH MISSING THING IS FILLED IN.
 *
 * Her sentence is two complaints and the second is this one: «بيطلعلك التسجيل ناقص و تحت في أقسام
 * و انا مش عارفة اني لازم اعبيها» — it says the registration is incomplete, there are sections
 * below, and nothing connects the two. The three sentences above say WHAT is missing and WHAT to
 * do; not one of them says WHERE.
 *
 * ⛔ A `Record` OVER THE CLOSED UNION, for the same reason the sentences are: a reason added on
 * the api with no tab here is a compile error rather than a missing link. ⚠️ And the values are
 * the TAB KEYS this screen declares — `assessment` carries the risk tier and `dpa` carries
 * both the agreement and the DPO's approval of it, which is why two reasons point at one tab.
 */
const DATA_SHARE_REASON_TAB: Record<DataShareNotReadyReason, string> = {
  RISK_TIER_NOT_ASSIGNED: 'assessment',
  NO_SIGNED_DPA: 'dpa',
  DPO_HAS_NOT_APPROVED: 'dpa',
  VENDOR_TERMINATED: 'termination',
  VENDOR_ASSESSMENT_REFUSED: 'assessment',
};

export default function VendorDetailPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const { id: vendorId } = useParams<{ id: string }>();
  const asked = useSearchParams().get('tab');
  const [picked, setTab] = useState<string | null>(null);

  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [relationship, setRelationship] = useState<VendorRelationship | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [readiness, setReadiness] = useState<DataShareReadiness | null>(null);
  const [dpas, setDpas] = useState<DataProcessingAgreement[] | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  const load = useCallback(async () => {
    try {
      setVendor(await getVendor(vendorId));
      setLoadError(null);
    } catch (err) {
      setVendor(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'vendRefusalAct', 'vendor.read')
          : actionErrorText(err, t, 'vendLoadError'),
      );
    }
  }, [vendorId, t]);

  /*
   * 🔴 WALK 17 — THE READINESS IS READ ON ARRIVAL, NOT WHEN A BUTTON IS PRESSED.
   *
   * «لما تضغط ع زر ادارة في الجدول بيطلعلك التسجيل ناقص … و انا مش عارفة اني لازم اعبيها». The
   * three reasons were already written in her Arabic — behind «فحص الجاهزية», which a reader who
   * does not know the registration is incomplete has no cause to press. ⟶ The one fact the
   * sentence is about is now on the page the moment it opens.
   *
   * ⚠️ SAME CODE AS THE PAGE ITSELF — `GET /vendors/:id/data-share-readiness` is
   * `vendor.read`, measured on the controller — so nothing new is asked of the reader and the
   * extra call cannot 403 on a page that rendered.
   *
   * ⛔ A FAILURE IS SILENT HERE AND NOWHERE ELSE: this is a second read beside the record, and
   * turning a readiness hiccup into the screen's error state would hide the vendor. The pane's
   * own button still reports its failure, which is where a reader who asked gets an answer.
   */
  const loadReadiness = useCallback(async () => {
    try {
      setReadiness(await getVendorDataShareReadiness(vendorId));
    } catch {
      setReadiness(null);
    }
  }, [vendorId]);

  const loadFile = useCallback(async () => {
    try {
      const [file, agreements] = await Promise.all([
        getVendorRelationship(vendorId),
        listVendorDpas(vendorId),
      ]);
      setRelationship(file);
      setDpas(agreements);
      setFileError(null);
    } catch (err) {
      setFileError(actionErrorText(err, t, 'c1vLoadError'));
    }
  }, [vendorId, t]);

  const reload = useCallback(async () => {
    await Promise.all([load(), loadFile(), loadReadiness()]);
  }, [load, loadFile, loadReadiness]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await reload();
    })();
  }, [user, reload]);

  async function onCheckReadiness() {
    setActionError(null);
    try {
      setReadiness(await getVendorDataShareReadiness(vendorId));
    } catch (err) {
      setActionError(actionErrorText(err, t, 'vendReadinessError'));
    }
  }

  /*
   * 🔴 THE BACK AFFORDANCE IS THE SHELL'S BREADCRUMB — the `/rfqs/[id]` precedent. ⚠️ The trail
   * ENDS with this vendor, because `Breadcrumb` links a crumb only while it is not the last one:
   * the last crumb is the page the reader is on, and a link to here is a link to nowhere (182/6).
   */
  usePublishRecordTrail(
    vendor
      ? [{ label: t('navVendors'), href: '/vendors' }, { label: vendor.name }]
      : [],
  );

  if (isLoading || !user) return null;

  const tabs = [
    { key: 'readiness', label: t('vendDataShareReadiness'), count: null },
    { key: 'assessment', label: t('c1vTabAssessment'), count: null },
    { key: 'dpa', label: t('vendDpaHeading'), count: dpas?.length ?? null },
    {
      key: 'reviews',
      label: t('c1vTabReviews'),
      count: relationship?.reviews.length ?? null,
    },
    {
      key: 'subs',
      label: t('c1vTabSubs'),
      count: relationship?.subProcessors.length ?? null,
    },
    { key: 'termination', label: t('vendTermination'), count: null },
  ];
  const tab = picked ?? asked;
  const activeTab =
    tabs.find((item) => item.key === tab)?.key ?? 'readiness';
  const pane: VendorPaneProps | null =
    vendor && relationship
      ? { vendor, relationship, agreements: dpas ?? [], user, reload }
      : null;
  /** What stands between this vendor and its work: why no data is sent, and that it was never assessed. */
  const missing: { key: string; text: string; tab: string }[] = [
    // With no tier either, the tier's own sentence sends the reader to the same place.
    ...(relationship?.assessments.length === 0 &&
    vendor?.terminationDataReturnConfirmedAt === null &&
    !readiness?.reasons.includes('RISK_TIER_NOT_ASSIGNED')
      ? [
          {
            key: 'NOT_ASSESSED',
            text: t('c1vNoAssessmentYet'),
            tab: 'assessment',
          },
        ]
      : []),
    ...(readiness?.reasons ?? []).map((code) => ({
      key: code as string,
      text: t(DATA_SHARE_REASON_LABEL_KEY[code]),
      tab: DATA_SHARE_REASON_TAB[code],
    })),
  ];

  return (
    <main style={pageStackStyle}>
      {loadError ? <ErrorState title={loadError} /> : null}
      {actionError ? <ErrorState title={actionError} /> : null}

      {vendor ? (
        /*
         * `RecordPage` — owner decision 195 ruling 1. This was a `PageHeader` carrying the SCREEN's
         * name over FIVE stacked `<section>`s, each with its own `<h2>` and its own `1.75rem`
         * margins: the vendor's own facts, risk tiering, data-share readiness, the DPA register and
         * termination. A compliance officer answering one question scrolled past four others.
         *
         * ⟶ The vendor's facts are the HEAD and the other four are TABS.
         *
         * 🔴 AND THE PAGE HEADER NAMED THE SCREEN, NOT THE RECORD — `vendHeading` is «الموردون»,
         * the register's own word, so a reader on one vendor's file read the list's title above it
         * and the vendor's name was an `<h2>` further down. The record's name is the head now.
         *
         * ⛔ NO STATUS BADGE, AND THAT IS A REFUSAL RATHER THAN AN OMISSION. The nearest candidate
         * is the RISK TIER, and a tier is a CLASSIFICATION rather than a state — turning it into a
         * badge would need a tone per tier, which is an assertion about how alarming each tier is
         * that nobody has made. It stays a head FACT, which is what it was. ⛔ And «terminated» is
         * not a badge either: `terminationDataReturnConfirmedAt` and `accessRevokedAt` are two
         * independent timestamps, so one word over them would hide which of the two happened.
         *
         * ⛔ AND NO JOURNEY: a vendor has no path anybody walks it along — the four tabs are four
         * subjects, not four stages.
         */
        <RecordPage
          monogram={vendor.name.trim().slice(0, 2)}
          name={<bdi>{vendor.name}</bdi>}
          status={null}
          facts={[
            {
              /* 195/6 — the stored enum was rendered raw here too, beside a tier that was. */
              label: t('vendTypeLabel'),
              value: vendorTypeWord(vendor.vendorType, language),
            },
            {
              label: t('vendRiskTierLabel'),
              value: vendorRiskTierWord(
                vendor.riskTier,
                language,
                t('vendUnassigned'),
              ),
            },
            {
              label: t('vendAnnualReviewDue'),
              value: vendor.annualReviewDueAt
                ? formatDate(vendor.annualReviewDueAt, language)
                : t('vendNotScheduled'),
            },
          ]}
          primaryAction={null}
          moreActions={
            <OperationPaperButton
              operation="THIRD_PARTY"
              recordId={vendor.id}
              address={`/vendors/${vendor.id}`}
            />
          }
          /*
           * 🔴 WALK 17 — WHAT IS MISSING, AND THE WAY TO EACH ONE, ABOVE THE TAB STRIP.
           *
           * ⛔ NOT INSIDE THE READINESS PANE. `RecordPage.alerts`' own docblock states the rule
           * this follows — «a warning behind a tab is a warning nobody reads» — and this one is
           * ABOUT the other tabs, so putting it in a fourth would be the complaint restated.
           *
           * ⚠️ AND EACH REASON CARRIES ITS OWN WAY THERE. The sentence says what to do; the
           * button beside it is where.
           *
           * ⛔ AND IT IS ABSENT WHEN THE VENDOR IS READY. A green «nothing is missing» banner
           * over every complete vendor is noise on the screens that are fine.
           */
          alerts={
            missing.length > 0 ? (
              <Note tone="warning" data-vendor-missing="">
                <ul style={missingListStyle}>
                  {missing.map((item) => (
                    <li key={item.key} style={missingRowStyle}>
                      <span>{item.text}</span>
                      {item.tab === activeTab ? null : (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setTab(item.tab)}
                          data-vendor-missing-goto={item.tab}
                        >
                          {tabs.find((other) => other.key === item.tab)?.label}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </Note>
            ) : null
          }
          journey={[]}
          journeyLabels={null}
          tabs={tabs}
          activeTab={activeTab}
          onSelectTab={setTab}
          tabStripLabel={vendor.name}
        >
          {activeTab === 'readiness' ? (
            <div data-testid="vendor-readiness-pane">
              <Button variant="secondary" onClick={onCheckReadiness}>
                {t('vendCheckReadinessButton')}
              </Button>
              {readiness ? (
                <p data-testid="vendor-readiness">
                  {readiness.ready
                    ? t('vendReady')
                    : /*
                       * 🔴 OWNER DECISION 178/180 — THE REASONS READ IN ARABIC NOW.
                       *
                       * This interpolated `readiness.reasons.join(" ")` — the api's own ENGLISH —
                       * into an Arabic frame. ⚠️ And `check:error-sentences` read ZERO for it,
                       * because that census hunts `.message` reads and these ride a 200 BODY: the
                       * budget of zero was true of `.message` and not of the product.
                       *
                       * ⛔ The MAP is total over a closed union, so an api reason with no sentence
                       * is a compile error rather than a blank line (decision 148).
                       */
                      t('vendNotReadyWithReasons', {
                        reasons: readiness.reasons
                          .map((code) => t(DATA_SHARE_REASON_LABEL_KEY[code]))
                          .join(' '),
                      })}
                </p>
              ) : null}
            </div>
          ) : null}
          {fileError && activeTab !== 'readiness' ? (
            <MoneyLoadFailed title={fileError} onRetry={() => void reload()} />
          ) : null}
          {pane && activeTab === 'assessment' ? (
            <div style={cfStackStyle}>
              <AssessmentPane {...pane} />
              <DisposalChecks {...pane} />
            </div>
          ) : null}
          {pane && activeTab === 'dpa' ? <AgreementPane {...pane} /> : null}
          {pane && activeTab === 'reviews' ? <ReviewPane {...pane} /> : null}
          {pane && activeTab === 'subs' ? <SubProcessorPane {...pane} /> : null}
          {pane && activeTab === 'termination' ? (
            <TerminationPane {...pane} />
          ) : null}
        </RecordPage>
      ) : loadError ? null : (
        <SkeletonList rows={4} label={t('vendLoading')} />
      )}
    </main>
  );
}
