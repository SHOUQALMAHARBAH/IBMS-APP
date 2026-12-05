"use client";

import { type CSSProperties, useCallback, useEffect, useState } from "react";
import { NewSlaPolicyForm } from '../../../components/sla/NewSlaPolicyForm';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter } from "next/navigation";
import { useAuth } from "../../../lib/auth/auth-context";
import { ApiError } from "../../../lib/auth/api-client";
import {
  Card,
  ConfirmButton,
  ErrorState,
  Table,
  Td,
  Th,
  Tr,
} from "../../../components/ui";
import { pageStackStyle } from "../../../components/lead/lead.styles";
import { useLanguage } from "../../../lib/i18n/language-context";
import {
  activateSlaPolicy,
  deactivateSlaPolicy,
  listSlaPolicies,
  updateSlaPolicy,
  type SlaPolicy,
  type SlaPolicyStatus,
} from "../../../lib/sla/sla-policy-api";
import { hasPermission } from '../../../lib/auth/permissions';
import { SlaHolidayCalendar } from '../../../components/sla/SlaHolidayCalendar';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from "../../../lib/i18n/action-error";
import type { TranslationKey } from '../../../lib/i18n/translations';

const STATUSES: (SlaPolicyStatus | "ALL")[] = [
  "ALL",
  "ACTIVE",
  "DRAFT",
  "INACTIVE",
];

/** Regulatory is visually distinct from every other source, deliberately. The
 * whole point of the feature is that a reader can tell at a glance whether
 * missing a deadline breaks the law or misses an internal target. */
function sourceBadgeStyle(isRegulatory: boolean): CSSProperties {
  return {
    display: "inline-block",
    padding: "0.1rem 0.45rem",
    borderRadius: 4,
    fontSize: "0.78rem",
    fontWeight: 600,
    border: "1px solid currentColor",
    opacity: isRegulatory ? 1 : 0.75,
  };
}

export default function SlaPoliciesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();
  const isArabic = language === "AR";
  // Four-action Phase 4 (owner-ruled) — editing an SLA's duration and switching it off are separate
  // capabilities. There is no create control on this screen to gate; see IMPROVEMENTS § 1.57.
  const canUpdate = hasPermission(user, 'sla.policy.update');
  const canDeactivate = hasPermission(user, 'sla.policy.deactivate');

  const [status, setStatus] = useState<SlaPolicyStatus | "ALL">("ACTIVE");
  const [rows, setRows] = useState<SlaPolicy[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const load = useCallback(
    async (next: SlaPolicyStatus | "ALL") => {
      try {
        setRows(
          await listSlaPolicies(next === "ALL" ? undefined : { status: next }),
        );
        setLoadError(null);
      } catch (err) {
        setRows(null);
        setLoadError(
          err instanceof ApiError && err.status === 403
            ? permissionRefusal(t, 'slapRefusalAct', 'sla.policy.read')
            : actionErrorText(err, t, 'slapCouldNotLoadSlaPolicies'),
        );
      }
    },
    [t],
  );

  useEffect(() => {
    if (!isLoading && !user) router.push("/login");
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load(status);
    })();
  }, [user, status, load, t]);

  async function run(action: () => Promise<unknown>): Promise<void> {
    setBusy(true);
    setActionError(null);
    try {
      await action();
      await load(status);
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'slapThatActionFailedTryAgain'),
      );
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !user) return null;

  /*
   * 🔴 CLOSURE B ITEM 5 — THE SCREEN HELD A SECOND COPY OF THESE WORDS, AND ITS COPY
   * CONTRADICTED THE RATIFIED ONE.
   *
   * Two hand-written maps lived here, Arabic and English, and the dictionary already carried both:
   * `slapUnitMinutes` … `slapUnitMonths`. ⚠️ AND THE TWO DISAGREED — the dictionary says «دقائق»
   * (plural) where this said «دقيقة», and `slapUnitCalendarDays` is «أيام» WITH NO QUALIFIER,
   * which that key's own comment records as HER decision, where this said «يوم تقويمي».
   *
   * ⟶ So this was not merely a duplicate: it was the unratified answer winning on the screen,
   *   which is exactly what decision 146 ruling 8's «تُنقَل إلى القاموس بحرفها» prevents.
   *
   * ⛔ A TOTAL `Record` over the five units, so a sixth unit is a COMPILE ERROR here rather than a
   * raw `MINUTES` rendered at a reader — the `?? unit` fallback this replaced was how that would
   * have shipped silently.
   */
  const UNIT_KEY = {
    MINUTES: 'slapUnitMinutes',
    HOURS: 'slapUnitHours',
    BUSINESS_DAYS: 'slapUnitBusinessDays',
    CALENDAR_DAYS: 'slapUnitCalendarDays',
    MONTHS: 'slapUnitMonths',
  } as const satisfies Record<string, TranslationKey>;

  const unitLabel = (unit: string): string => {
    const key = (UNIT_KEY as Record<string, TranslationKey | undefined>)[unit];
    return key === undefined ? unit : t(key);
  };

  const sourceText = (policy: SlaPolicy): string => {
    if (!isArabic) return policy.sourceLabel;
    /*
     * 🔴 CLOSURE B ITEM 5 — AND THE SAME DEFECT AGAIN, against `ENUM_LABEL.SlaSourceType`, which
     * has carried these five since decision 153.
     *
     * ⚠️ AND ITS `REGULATORY` IS «نظامي» WHILE THIS SAID «تنظيمي» — that label's own comment
     * records «REGULATORY's label pre-dates this decision and is UNCHANGED», so the screen was
     * showing a word the register does not carry.
     */
    const base =
      policy.sourceType in ENUM_LABEL.SlaSourceType
        ? t(
            ENUM_LABEL.SlaSourceType[
              policy.sourceType as keyof typeof ENUM_LABEL.SlaSourceType
            ],
          )
        : policy.sourceType;
    if (!policy.isRegulatory) return base;
    const cite = [policy.sourceDocument, policy.sourceSection]
      .filter(Boolean)
      .join(" ");
    return cite ? `${base} — ${cite}` : base;
  };

  return (
    <main style={pageStackStyle}>
      <h1>{t('slapSlaPolicies')}</h1>
      <p style={{ opacity: 0.75, maxWidth: "50rem" }}>
        {t('slapEveryDeadlineInTheSystem')}
      </p>

      <div style={{ display: "flex", gap: 'var(--space-2)', margin: "1rem 0" }}>
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatus(s)}
            disabled={busy}
            style={{ fontWeight: s === status ? 700 : 400 }}
          >
            {s === 'ALL'
              ? t('slaPolFilterAll')
              : t(ENUM_LABEL.SlaPolicyStatus[s])}
          </button>
        ))}
      </div>

      {/* ABOVE the list, per B.7 rule 1: a create form below the table it adds to is a control
          the reader scrolls past. Gated internally on `sla.policy.create`. */}
      <NewSlaPolicyForm onCreated={() => void load(status)} />

      {actionError ? (
        <ErrorState title={actionError} />
      ) : null}
      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {rows ? (
        rows.length === 0 ? (
          <p style={{ color: 'var(--ink-secondary)' }}>
            {t('slapNoPolicies')}
          </p>
        ) : (
          <Card padded={false}>
            <Table>
              <thead>
                <tr>
                  <Th>{t('slapProcess')}</Th>
                  <Th>{t('slapDuration')}</Th>
                  <Th>{t('slapSource')}</Th>
                  <Th>{t('slapCalendar')}</Th>
                  <Th>{t('slapStatus')}</Th>
                  <Th>{t('slapAction')}</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <Tr key={p.id}>
                    <Td>
                      <div style={{ fontWeight: 600 }}>{p.policyName}</div>
                      <div style={{ fontSize: "0.8rem", opacity: 0.7 }}>
                        {p.policyCode}
                      </div>
                      <div style={{ fontSize: "0.8rem", opacity: 0.7 }}>
                        {p.processType}
                        {p.workflowState ? ` · ${p.workflowState}` : ""}
                      </div>
                    </Td>
                    <Td>
                      {canUpdate ? (
                        <div style={{ display: "flex", gap: 'var(--space-2)' }}>
                          <input
                            aria-label={t('slapDurationAria', { name: p.policyName })}
                            type="number"
                            min={0}
                            value={drafts[p.id] ?? String(p.durationValue)}
                            onChange={(e) =>
                              setDrafts((d) => ({
                                ...d,
                                [p.id]: e.target.value,
                              }))
                            }
                            style={{ width: "5rem" }}
                          />
                          <span>{unitLabel(p.durationUnit)}</span>
                        </div>
                      ) : (
                        <span>
                          {p.durationValue} {unitLabel(p.durationUnit)}
                        </span>
                      )}
                    </Td>
                    <Td>
                      <span
                        style={sourceBadgeStyle(p.isRegulatory)}
                        data-regulatory={p.isRegulatory ? "true" : "false"}
                      >
                        {sourceText(p)}
                      </span>
                      {!p.isRegulatory ? (
                        <div style={{ fontSize: "0.78rem", opacity: 0.7 }}>
                          {t('slapNotALegalRequirement')}
                        </div>
                      ) : null}
                    </Td>
                    <Td>
                      {p.calendarType === "CONTINUOUS_24_7"
                        ? t('slap247')
                        : p.calendarType === "CUSTOM"
                          ? t('slapCustom')
                          : t('slapJordanWorkingDays')}
                    </Td>
                    <Td>{t(ENUM_LABEL.SlaPolicyStatus[p.status])}</Td>
                    <Td>
                      {canUpdate || canDeactivate ? (
                        <div style={{ display: "flex", gap: 'var(--space-2)' }}>
                          {canUpdate ? (
                          <button
                            type="button"
                            disabled={
                              busy ||
                              (drafts[p.id] ?? String(p.durationValue)) ===
                                String(p.durationValue)
                            }
                            onClick={() =>
                              void run(async () => {
                                await updateSlaPolicy(p.id, {
                                  durationValue: Number(drafts[p.id]),
                                });
                                setDrafts((d) => {
                                  const next = { ...d };
                                  delete next[p.id];
                                  return next;
                                });
                              })
                            }
                          >
                            {t('slapSave')}
                          </button>
                          ) : null}
                          {!canDeactivate ? null : p.status === "ACTIVE" ? (
                            <ConfirmButton
                              variant="secondary"
                              size="sm"
                              disabled={busy}
                              onConfirm={() => run(() => deactivateSlaPolicy(p.id))}
                              triggerLabel={t('slapDeactivate')}
                              confirmLabel={t('slapDeactivate')}
                              cancelLabel={t('commonCancel')}
                              heading={t('commonConfirmHeading')}
                              body={p.policyName}
                              irreversibleNote={t('commonIrreversible')}
                              testId="sla-policy-deactivate"
                            />
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void run(() => activateSlaPolicy(p.id))
                              }
                            >
                              {t('slapActivate')}
                            </button>
                          )}
                        </div>
                      ) : (
                        <span style={{ color: 'var(--ink-secondary)' }}>
                          {t('slapReadOnly')}
                        </span>
                      )}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Card>
        )
      ) : loadError ? null : (
        // The loading state directive §2 requires; this page rendered
        // nothing at all while fetching. Guarded on loadError so an error
        // and a "Loading…" line never appear together.
        <p>{t('slapLoading')}</p>
      )}

      {/* The calendar every BUSINESS_DAYS policy above is counted against. On
        * this screen rather than its own, because every role holding
        * `sla.holiday.create` also holds `sla.policy.read` — measured, since a
        * control on a screen its permission-holders cannot open is § 1.61. */}
      <SlaHolidayCalendar />
    </main>
  );
}
