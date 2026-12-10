"use client";

import { type CSSProperties, useCallback, useEffect, useState } from "react";
import { ENUM_LABEL } from "../../../../lib/i18n/enum-labels";
import type { TranslationKey } from "../../../../lib/i18n/translations";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "../../../../lib/auth/auth-context";
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from "../../../../components/ui/CombinedDutyReasonField";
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
} from "../../../../lib/supporting-operations/vendor-api";
import { ApiError } from "../../../../lib/auth/api-client";
import {
  vendorRiskTierWord,
  vendorTypeWord,
} from "../../../../lib/supporting-operations/vendor-words";
import { hasPermission } from "../../../../lib/auth/permissions";
import { attestationRowStyle } from "../../../../components/prospect/prospect.styles";
import { CombinedDutyOnRecord } from "../../../../components/ui/CombinedDutyOnRecord";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  SkeletonList,
  Td,
  Th,
  Tr,
} from "../../../../components/ui";
import { pageStackStyle } from "../../../../components/lead/lead.styles";
import { useLanguage } from "../../../../lib/i18n/language-context";
import { formatDate, formatDateTime } from "../../../../lib/i18n/format";
import { permissionMayBeMissing, permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { actionErrorText } from "../../../../lib/i18n/action-error";
import { refusalSentence } from "../../../../lib/i18n/field-error";

const sectionStyle: CSSProperties = { margin: "1.75rem 0" };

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
  const canUpdateVendor = hasPermission(user, "vendor.update");
  const canDeactivateVendor = hasPermission(user, "vendor.deactivate");
  const canDpoApprove = hasPermission(user, "dpa.approve");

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
  const params = useParams<{ id: string }>();
  const vendorId = params.id;

  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // Part 4 — the combined-duty reason, keyed by agreement so two rows cannot share one box.
  const [declarations, setDeclarations] = useState<Record<string, string>>({});

  const [riskTier, setRiskTierValue] = useState<RiskTier>("low");
  const [readiness, setReadiness] = useState<DataShareReadiness | null>(null);
  const [dpas, setDpas] = useState<DataProcessingAgreement[] | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.push("/login");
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
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'vendRefusalAct', 'vendor.read')
          : actionErrorText(err, t, "vendLoadError"),
      );
    }
  }, [vendorId, t]);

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
    })();
  }, [user, load, loadDpas, t]);

  async function onSetRiskTier() {
    setActionError(null);
    try {
      setVendor(await setVendorRiskTier(vendorId, riskTier));
    } catch (err) {
      setActionError(
        actionErrorText(err, t, "vendTierError"),
      );
    }
  }

  async function onRecordAnnualReview() {
    setActionError(null);
    try {
      setVendor(await recordVendorAnnualReview(vendorId));
    } catch (err) {
      setActionError(
        actionErrorText(err, t, "vendReviewError"),
      );
    }
  }

  async function onTerminate() {
    setActionError(null);
    try {
      setVendor(await terminateVendor(vendorId, dataReturnAttested));
    } catch (err) {
      setActionError(
        actionErrorText(err, t, "vendTerminateError"),
      );
    }
  }

  async function onRevokeAccess() {
    setActionError(null);
    try {
      setVendor(await revokeVendorAccess(vendorId));
    } catch (err) {
      setActionError(
        actionErrorText(err, t, "vendRevokeError"),
      );
    }
  }

  async function onCheckReadiness() {
    setActionError(null);
    try {
      setReadiness(await getVendorDataShareReadiness(vendorId));
    } catch (err) {
      setActionError(
        actionErrorText(err, t, "vendReadinessError"),
      );
    }
  }

  async function onCreateDpa() {
    setActionError(null);
    try {
      await createVendorDpa(vendorId);
      await loadDpas();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, "vendDpaCreateError"),
      );
    }
  }

  async function onSignDpa(id: string) {
    setActionError(null);
    try {
      await signDpa(id);
      await loadDpas();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, "vendDpaSignError"),
      );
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

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <PageHeader title={t("vendHeading")} />

      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}
      {actionError ? (
        <ErrorState title={actionError} />
      ) : null}

      {vendor ? (
        <>
          <section style={sectionStyle}>
            <h2>
              <bdi>{vendor.name}</bdi>
            </h2>
            <p>
              {/* 195/6 — the stored enum was rendered raw here too, beside a tier that was. */}
              {t("vendTypeLabel")} {vendorTypeWord(vendor.vendorType, language)}
            </p>
            <p>
              {t("vendRiskTierLabel")}{" "}
              <strong>
                {vendorRiskTierWord(vendor.riskTier, language, t("vendUnassigned"))}
              </strong>
            </p>
            <p>
              {t("vendAnnualReviewDue")}{" "}
              {vendor.annualReviewDueAt
                ? formatDateTime(vendor.annualReviewDueAt, language)
                : t("vendNotScheduled")}
            </p>
            <p>
              {t("vendTerminationConfirmed")}{" "}
              {vendor.terminationDataReturnConfirmedAt
                ? formatDateTime(vendor.terminationDataReturnConfirmedAt, language)
                : t("vendNotTerminated")}
            </p>
            <p>
              {t("vendAccessRevoked")}{" "}
              {vendor.accessRevokedAt
                ? formatDateTime(vendor.accessRevokedAt, language)
                : t("vendNotRevoked")}
            </p>
          </section>

          {canUpdateVendor ? (
          <section style={sectionStyle}>
            <h2>{t("vendRiskTiering")}</h2>
            <label>
              {t("vendRiskTierField")}
              <select
                value={riskTier}
                onChange={(e) => setRiskTierValue(e.target.value as RiskTier)}
              >
                {RISK_TIERS.map((opt) => (
                  <option key={opt} value={opt}>
                    {t(ENUM_LABEL.RiskTier[opt])}
                  </option>
                ))}
              </select>
            </label>{" "}
            <button type="button" onClick={onSetRiskTier}>
              {t("vendSetTierButton")}
            </button>{" "}
            <button type="button" onClick={onRecordAnnualReview}>
              {t("vendRecordAnnualReviewButton")}
            </button>
          </section>
          ) : null}

          <section style={sectionStyle}>
            <h2>{t("vendDataShareReadiness")}</h2>
            <button type="button" onClick={onCheckReadiness}>
              {t("vendCheckReadinessButton")}
            </button>
            {readiness ? (
              <p data-testid="vendor-readiness">
                {readiness.ready
                  ? t("vendReady")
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
                    t("vendNotReadyWithReasons", {
                      reasons: readiness.reasons
                        .map((code) => t(DATA_SHARE_REASON_LABEL_KEY[code]))
                        .join(" "),
                    })}
              </p>
            ) : null}
          </section>

          <section style={sectionStyle}>
            <h2>{t("vendDpaHeading")}</h2>
            {canUpdateVendor ? (
              <button type="button" onClick={onCreateDpa}>
                {t("vendCreateDpaButton")}
              </button>
            ) : null}
            {dpas && dpas.length > 0 ? (
              <table
                style={{
                  borderCollapse: "collapse",
                  minWidth: "30rem",
                  marginTop: "0.5rem",
                }}
              >
                <thead>
                  <tr>
                    <Th>{t("vendColSigned")}</Th>
                    <Th>{t("vendColDpoApproved")}</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {dpas.map((dpa) => (
                    <Tr key={dpa.id}>
                      <Td>
                        {dpa.signedAt
                          ? formatDate(dpa.signedAt, language)
                          : t("vendUnsigned")}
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
                        {dpa.dpoApprovedByUserId ? t("vendYes") : t("vendNo")}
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
                      </Td>
                      <Td>
                        {!dpa.signedAt && canUpdateVendor ? (
                          <button
                            type="button"
                            onClick={() => onSignDpa(dpa.id)}
                          >
                            {t("vendSignButton")}
                          </button>
                        ) : null}{" "}
                        {dpa.signedAt &&
                        !dpa.dpoApprovedByUserId &&
                        canDpoApprove
                          ? (() => {
                              // Part 4 — the assessor may DPO-approve their own assessment in an office that
                              // has declared COMBINED, only by saying why.
                              const needs = needsCombinedDutyDeclaration({
                                mode: user.dutySegregationMode,
                                makerUserId: dpa.assessedByUserId,
                                currentUserId: user.id,
                                alreadyDecided: dpa.dpoApprovedByUserId != null,
                              });
                              const declaration = declarations[dpa.id] ?? "";
                              return (
                                <>
                                  {needs ? (
                                    <CombinedDutyReasonField
                                      id={dpa.id}
                                      value={declaration}
                                      onChange={(next) =>
                                        setDeclarations((prev) => ({
                                          ...prev,
                                          [dpa.id]: next,
                                        }))
                                      }
                                    />
                                  ) : null}
                                  <button
                                    type="button"
                                    disabled={
                                      needs && combinedDutyTooShort(declaration)
                                    }
                                    onClick={() =>
                                      onDpoApprove(
                                        dpa.id,
                                        needs ? declaration.trim() : undefined,
                                      )
                                    }
                                  >
                                    {t("vendDpoApproveButton")}
                                  </button>
                                </>
                              );
                            })()
                          : null}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <EmptyState title={t("vendNoDpas")} />
            )}
          </section>

          {canDeactivateVendor ? (
            <section style={sectionStyle}>
              <h2>{t("vendTermination")}</h2>
              <label style={attestationRowStyle}>
                <input
                  type="checkbox"
                  checked={dataReturnAttested}
                  onChange={(e) => setDataReturnAttested(e.target.checked)}
                />{" "}
                {t("vendTerminateAttestation", { vendor: vendor.name })}
              </label>
              <button
                type="button"
                onClick={onTerminate}
                disabled={!dataReturnAttested}
              >
                {t("vendTerminateButton")}
              </button>{" "}
              <button type="button" onClick={onRevokeAccess}>
                {t("vendRevokeAccessButton")}
              </button>
            </section>
          ) : null}
        </>
      ) : loadError ? null : (
        <SkeletonList rows={4} label={t("vendLoading")} />
      )}
    </main>
  );
}
