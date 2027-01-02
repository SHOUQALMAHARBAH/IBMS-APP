'use client';

import { ApprovalStages } from '../../../../components/approvals/ApprovalStages';
import { useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../../../lib/i18n/enum-labels';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  createVendorDpa,
  dpoApproveDpa,
  getVendor,
  getVendorDataShareReadiness,
  listVendorDpas,
  recordVendorAnnualReview,
  revokeVendorAccess,
  setVendorRiskTier,
  signDpa,
  terminateVendor,
  RISK_TIERS,
  type DataProcessingAgreement,
  type DataShareNotReadyReason,
  type DataShareReadiness,
  type RiskTier,
  type Vendor,
} from '../../../../lib/supporting-operations/vendor-api';
import { isPermissionRefused } from '../../../../lib/auth/api-client';
import {
  vendorRiskTierWord,
  vendorTypeWord,
} from '../../../../lib/supporting-operations/vendor-words';
import { hasPermission } from '../../../../lib/auth/permissions';
import { attestationRowStyle } from '../../../../components/prospect/prospect.styles';
import { CombinedDutyOnRecord } from '../../../../components/ui/CombinedDutyOnRecord';
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  Note,
  Select,
  SkeletonList,
  Td,
  Th,
  Tr,
} from '../../../../components/ui';
import { RecordPage } from '../../../../components/templates';
import { usePublishRecordTrail } from '../../../../components/app/record-trail';
import { DpaRowActions } from '../../../../components/vendor/DpaRowActions';
import {
  dpaTableStyle,
  missingListStyle,
  missingRowStyle,
  vendorControlRowStyle,
} from '../../../../components/vendor/vendor.styles';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { formatDate, formatDateTime } from '../../../../lib/i18n/format';
import {
  permissionMayBeMissing,
  permissionRefusal,
} from '../../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { refusalSentence } from '../../../../lib/i18n/field-error';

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
 * the TAB KEYS this screen declares — `tiering` carries the risk-tier control and `dpa` carries
 * both the agreement and the DPO's approval of it, which is why two reasons point at one tab.
 */
const DATA_SHARE_REASON_TAB: Record<DataShareNotReadyReason, 'tiering' | 'dpa'> = {
  RISK_TIER_NOT_ASSIGNED: 'tiering',
  NO_SIGNED_DPA: 'dpa',
  DPO_HAS_NOT_APPROVED: 'dpa',
};

export default function VendorDetailPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  /*
   * ROW 28 — THIS SCREEN CHECKED NO PERMISSION AT ALL. Added 2026-11-06 (module 0-c batch 6).
   *
   * Measured: zero `hasPermission` / `hasAnyPermission` / `usePermission` anywhere under
   * `apps/web/app/(app)/vendors`. Eight controls — including "terminate contract" and the DPO's own
   * approval — rendered for anybody who could open the page, and each one failed with a 403 when
   * pressed. `docs/frontend-ux-directive.md` is explicit that a control a role cannot use does not
   * exist on their screen.
   *
   * THREE booleans, not one, and that is the whole point of row 12's rule: each is the code the
   * route it drives actually enforces, read off the controllers rather than inferred —
   *
   *   `vendor.update`      risk tier, annual review, create DPA, sign DPA
   *                        (`vendor.controller.ts` :51 :61 :71;
   *                         `data-processing-agreement.controller.ts` :52 :67)
   *   `vendor.deactivate`  terminate, revoke access   (`vendor.controller.ts` :80 :90)
   *   `dpa.approve`        the DPO approval ONLY      (`data-processing-agreement.controller.ts` :73)
   *
   * Collapsing them into one "can manage vendors" boolean would be the defect row 12 names, in a
   * new place: `dpa.approve` is the DPO's code and nobody else's, and a vendor manager who could
   * also DPO-approve would defeat the maker/checker pair that agreement exists for.
   *
   * `vendor.read` is NOT checked here — it gates the page itself, so anybody rendering this markup
   * already holds it, and re-checking it would be a second answer to the same question.
   *
   * `packages/db/prisma/vendor-screen-permissions.spec.ts` is what keeps these three strings
   * honest: `hasPermission` takes a plain `string`, so a typo typechecks and silently HIDES a
   * control from the person who should have it — failing closed, and invisibly.
   */
  const canUpdateVendor = hasPermission(user, 'vendor.update');
  const canDeactivateVendor = hasPermission(user, 'vendor.deactivate');
  const canDpoApprove = hasPermission(user, 'dpa.approve');

  /*
   * ROW 29 — THE OFFICER SIGNS THE ATTESTATION NOW, NOT THE WEB. Owner's sentence, 2026-11-07.
   *
   * `TerminateVendorDto`'s own comment says what this flag is: *"there is no automated verification
   * that a vendor actually returned or destroyed the data it held, so this is a deliberate,
   * conscious attestation by the officer terminating the relationship, not a system-verified
   * fact."* `terminateVendor` hardcoded it to `true`, so the record said an officer had attested
   * when nobody had been asked.
   *
   * Unticked by DEFAULT and the button disabled until it is ticked — this component's own pattern
   * for a required input. The sentence is the owner's, with her own placeholder rendered as the
   * vendor's name; the closing clause is one she approved separately, and its Arabic is built from
   * runs that already ship rather than translated.
   */
  const [dataReturnAttested, setDataReturnAttested] = useState(false);
  const [tab, setTab] = useState('readiness');
  const params = useParams<{ id: string }>();
  const vendorId = params.id;

  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // Part 4 — the combined-duty reason, keyed by agreement so two rows cannot share one box.
  const [declarations, setDeclarations] = useState<Record<string, string>>({});

  const [riskTier, setRiskTierValue] = useState<RiskTier>('low');
  const [readiness, setReadiness] = useState<DataShareReadiness | null>(null);
  const [dpas, setDpas] = useState<DataProcessingAgreement[] | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  const load = useCallback(async () => {
    try {
      const v = await getVendor(vendorId);
      setVendor(v);
      if (v.riskTier) setRiskTierValue(v.riskTier as RiskTier);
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

  const loadDpas = useCallback(async () => {
    try {
      setDpas(await listVendorDpas(vendorId));
    } catch {
      setDpas(null);
    }
  }, [vendorId]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
      await loadDpas();
      await loadReadiness();
    })();
  }, [user, load, loadDpas, loadReadiness, t]);

  async function onSetRiskTier() {
    setActionError(null);
    try {
      setVendor(await setVendorRiskTier(vendorId, riskTier));
    } catch (err) {
      setActionError(actionErrorText(err, t, 'vendTierError'));
    }
  }

  async function onRecordAnnualReview() {
    setActionError(null);
    try {
      setVendor(await recordVendorAnnualReview(vendorId));
    } catch (err) {
      setActionError(actionErrorText(err, t, 'vendReviewError'));
    }
  }

  async function onTerminate() {
    setActionError(null);
    try {
      setVendor(await terminateVendor(vendorId, dataReturnAttested));
    } catch (err) {
      setActionError(actionErrorText(err, t, 'vendTerminateError'));
    }
  }

  async function onRevokeAccess() {
    setActionError(null);
    try {
      setVendor(await revokeVendorAccess(vendorId));
    } catch (err) {
      setActionError(actionErrorText(err, t, 'vendRevokeError'));
    }
  }

  async function onCheckReadiness() {
    setActionError(null);
    try {
      setReadiness(await getVendorDataShareReadiness(vendorId));
    } catch (err) {
      setActionError(actionErrorText(err, t, 'vendReadinessError'));
    }
  }

  async function onCreateDpa() {
    setActionError(null);
    try {
      await createVendorDpa(vendorId);
      await loadDpas();
    } catch (err) {
      setActionError(actionErrorText(err, t, 'vendDpaCreateError'));
    }
  }

  async function onSignDpa(id: string) {
    setActionError(null);
    try {
      await signDpa(id);
      await loadDpas();
    } catch (err) {
      setActionError(actionErrorText(err, t, 'vendDpaSignError'));
    }
  }

  async function onDpoApprove(id: string, combinedDutyReason?: string) {
    setActionError(null);
    try {
      await dpoApproveDpa(id, combinedDutyReason);
      await loadDpas();
    } catch (err) {
      setActionError(
        // OWNER DECISION 172 — a resolved sentence as the fallback, so `refusalSentence` directly.
        refusalSentence(err, t) ??
          permissionMayBeMissing(t, 'vendDpaApproveAct', 'dpa.approve'),
      );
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

  /*
   * THE FOUR PANES, AND TWO OF THEM ARE GATED.
   *
   * ⚠️ BUILT FROM THE READER'S PERMISSIONS RATHER THAN FILTERED AFTERWARDS, so a tab a reader may
   * not use is not in the strip at all — decision 170's rule that a control empty beneath its own
   * gate is worse than no control. The risk tiering needs `vendor.update` and the termination
   * needs `vendor.deactivate`, which are the exact codes the acts inside them carry.
   *
   * ⛔ `count: null` ON THREE OF THE FOUR, because they hold FORMS and acts rather than
   * collections — `Tabs`' own rule: «`0` beside «الأمان» is a measured claim about nothing». The
   * DPA tab IS a collection, so it carries its length, and a ZERO there is the information: «this
   * vendor has no data-processing agreement» is a fact a compliance officer opened the file for.
   */
  const tabs = [
    ...(canUpdateVendor
      ? [{ key: 'tiering', label: t('vendRiskTiering'), count: null }]
      : []),
    { key: 'readiness', label: t('vendDataShareReadiness'), count: null },
    { key: 'dpa', label: t('vendDpaHeading'), count: dpas?.length ?? null },
    ...(canDeactivateVendor
      ? [{ key: 'termination', label: t('vendTermination'), count: null }]
      : []),
  ];
  const activeTab = tabs.some((item) => item.key === tab) ? tab : tabs[0].key;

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
                ? formatDateTime(vendor.annualReviewDueAt, language)
                : t('vendNotScheduled'),
            },
          ]}
          primaryAction={null}
          moreActions={null}
          /*
           * 🔴 WALK 17 — WHAT IS MISSING, AND THE WAY TO EACH ONE, ABOVE THE TAB STRIP.
           *
           * ⛔ NOT INSIDE THE READINESS PANE. `RecordPage.alerts`' own docblock states the rule
           * this follows — «a warning behind a tab is a warning nobody reads» — and this one is
           * ABOUT the other tabs, so putting it in a fourth would be the complaint restated.
           *
           * ⚠️ AND EACH REASON CARRIES ITS OWN WAY THERE. The sentence says what to do; the
           * button beside it is where. ⛔ `onSelectTab` rather than a link: the tabs are state on
           * this page and a URL for one does not exist.
           *
           * ⛔ AND IT IS ABSENT WHEN THE VENDOR IS READY. A green «nothing is missing» banner
           * over every complete vendor is noise on the screens that are fine.
           */
          alerts={
            readiness && !readiness.ready && readiness.reasons.length > 0 ? (
              <Note tone="warning" data-vendor-missing="">
                <ul style={missingListStyle}>
                  {readiness.reasons.map((code) => (
                    <li key={code} style={missingRowStyle}>
                      <span>{t(DATA_SHARE_REASON_LABEL_KEY[code])}</span>
                      {/* ⛔ ABSENT, NOT DISABLED, where the reader cannot open the tab it would
                          send them to: `tiering` is `vendor.update`'s and is not in the strip
                          without it, so a button pointing at a tab that is not there would be a
                          control that does nothing. */}
                      {tabs.some((item) => item.key === DATA_SHARE_REASON_TAB[code]) ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setTab(DATA_SHARE_REASON_TAB[code])}
                          data-vendor-missing-goto={DATA_SHARE_REASON_TAB[code]}
                        >
                          {tabs.find((item) => item.key === DATA_SHARE_REASON_TAB[code])?.label}
                        </Button>
                      ) : null}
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
          {activeTab === 'tiering' ? (
            <div style={vendorControlRowStyle} data-testid="vendor-tiering">
              <Field label={t('vendRiskTierField')} name="riskTier">
                {(fp) => (
                  <Select
                    {...fp}
                    name="riskTier"
                    value={riskTier}
                    onChange={(e) =>
                      setRiskTierValue(e.target.value as RiskTier)
                    }
                  >
                    {RISK_TIERS.map((opt) => (
                      <option key={opt} value={opt}>
                        {t(ENUM_LABEL.RiskTier[opt])}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Button variant="primary" onClick={onSetRiskTier}>
                {t('vendSetTierButton')}
              </Button>
              <Button variant="secondary" onClick={onRecordAnnualReview}>
                {t('vendRecordAnnualReviewButton')}
              </Button>
            </div>
          ) : null}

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

          {activeTab === 'dpa' ? (
            <div data-testid="vendor-dpa">
              {canUpdateVendor ? (
                <Button variant="primary" onClick={onCreateDpa}>
                  {t('vendCreateDpaButton')}
                </Button>
              ) : null}
              {dpas && dpas.length > 0 ? (
                <table style={dpaTableStyle}>
                  <thead>
                    <tr>
                      <Th>{t('vendColSigned')}</Th>
                      <Th>{t('vendColDpoApproved')}</Th>
                      <Th />
                    </tr>
                  </thead>
                  <tbody>
                    {dpas.map((dpa) => (
                      <Tr key={dpa.id}>
                        <Td>
                          {dpa.signedAt
                            ? formatDate(dpa.signedAt, language)
                            : t('vendUnsigned')}
                          {/* And WHO assessed the processor — the maker side of the same pair, so a
                              reader can see that two different people were involved rather than
                              inferring it from the absence of a combined-duty act. */}
                          {dpa.assessedByName ? (
                            <div
                              style={{ color: 'var(--ink-secondary)' }}
                              data-dpa-assessor={dpa.id}
                            >
                              <bdi>{dpa.assessedByName}</bdi>
                            </div>
                          ) : null}
                        </Td>
                        <Td>
                          {dpa.dpoApprovedByUserId ? t('vendYes') : t('vendNo')}
                          {/*
                            ITEM 4(a) — WHO APPROVED IT, which this register did not say.

                            A DPA is what makes sending personal data to a third party lawful at
                            all, and its approval is a maker/checker decision with a database CHECK
                            behind it — so "Yes" with nobody's name on it is the half that cannot be
                            audited. The name is resolved by the api through decision 48's resolver
                            (`Employee.fullName` is the real identity; `User.fullName` is the
                            fallback), never read off `User.fullName` here.

                            Rendered only when there IS a name: an approved agreement whose approver
                            account has since been deleted keeps its "Yes" and says nothing further,
                            because "approved by nobody" would be a false claim about a record that
                            WAS approved.

                            The existing «اعتمده {user}» pattern is reused rather than a new phrasing
                            invented — it is already how this product says "approved by X", on the
                            refund approver.
                          */}
                          {dpa.dpoApprovedByName ? (
                            <div
                              style={{ color: 'var(--ink-secondary)' }}
                              data-dpa-approver={dpa.id}
                            >
                              <bdi>
                                {t('endorsementRefundApprovedBy', {
                                  user: dpa.dpoApprovedByName,
                                })}
                              </bdi>
                            </div>
                          ) : null}
                          {/*
                            Part 4 step 5. "Yes" is true of a self-approved agreement and of a two-person one
                            alike, so without this the cell cannot distinguish them — and a DPA is the record
                            that makes sending personal data to a third party lawful at all.
                          */}
                          <CombinedDutyOnRecord
                            act={dpa.combinedDutyAct}
                            testId={`combined-duty-dpa-${dpa.id}`}
                          />
                          <ApprovalStages entityId={dpa.id} compact />
                        </Td>
                        <Td>
                          <DpaRowActions
                            dpa={dpa}
                            canUpdateVendor={canUpdateVendor}
                            canDpoApprove={canDpoApprove}
                            viewer={user}
                            declaration={declarations[dpa.id] ?? ''}
                            onDeclaration={(next) =>
                              setDeclarations((prev) => ({
                                ...prev,
                                [dpa.id]: next,
                              }))
                            }
                            onSign={onSignDpa}
                            onDpoApprove={onDpoApprove}
                          />
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <EmptyState title={t('vendNoDpas')} />
              )}
            </div>
          ) : null}

          {activeTab === 'termination' ? (
            <div data-testid="vendor-termination">
              {/* ⛔ NOT a `Field`: that draws its label ABOVE the control, and an attestation tick
                  box reads as its own sentence's subject only when the words sit beside it. */}
              <label style={attestationRowStyle}>
                <input
                  type="checkbox"
                  checked={dataReturnAttested}
                  onChange={(e) => setDataReturnAttested(e.target.checked)}
                />{' '}
                {t('vendTerminateAttestation', { vendor: vendor.name })}
              </label>
              <div style={vendorControlRowStyle}>
                <Button
                  variant="primary"
                  onClick={onTerminate}
                  disabled={!dataReturnAttested}
                >
                  {t('vendTerminateButton')}
                </Button>
                <Button variant="secondary" onClick={onRevokeAccess}>
                  {t('vendRevokeAccessButton')}
                </Button>
              </div>
              {/*
                ⚠️ THE TWO TERMINATION TIMESTAMPS ARE HERE RATHER THAN IN THE HEAD, because they
                are facts about THIS act: a reader opening this tab is asking whether the data came
                back and whether the access is gone. ⛔ In the head they would be two of five
                facts a reader scans past, which is what decision 182 ruling 4 warns against.
              */}
              <p>
                {t('vendTerminationConfirmed')}{' '}
                {vendor.terminationDataReturnConfirmedAt
                  ? formatDateTime(
                      vendor.terminationDataReturnConfirmedAt,
                      language,
                    )
                  : t('vendNotTerminated')}
              </p>
              <p>
                {t('vendAccessRevoked')}{' '}
                {vendor.accessRevokedAt
                  ? formatDateTime(vendor.accessRevokedAt, language)
                  : t('vendNotRevoked')}
              </p>
            </div>
          ) : null}
        </RecordPage>
      ) : loadError ? null : (
        <SkeletonList rows={4} label={t('vendLoading')} />
      )}
    </main>
  );
}
