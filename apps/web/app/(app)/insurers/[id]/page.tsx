'use client';

import { LtrOr } from '../../../../components/ui/Ltr';
import { useCallback, useEffect, useState } from 'react';
import { SidePanel } from '../../../../components/ui/SidePanel';
import { organisationInitials } from '../../../../lib/i18n/initials';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  deactivateInsurer,
  clearFinancialStrengthRating,
  getInsurer,
  getInsurerStatusImpact,
  reactivateInsurer,
  STRUCTURE_LABEL_KEY,
  type Insurer,
  type InsurerStatusImpact,
} from '../../../../lib/insurer/insurer-api';
import {
  listInsuranceLines,
  type InsuranceLine,
} from '../../../../lib/insurer/insurance-line-api';
import {
  ApiError,
  isMfaEnrolmentError,
  isPermissionRefused,
} from '../../../../lib/auth/api-client';
import { Button, ErrorState, SkeletonList } from '../../../../components/ui';
import {
  pageStackStyle,
  sectionStyle,
} from '../../../../components/lead/lead.styles';
import {
  detailGridStyle,
  fieldLabelStyle,
  fieldValueStyle,
  impactCountAttentionStyle,
  impactCountStyle,
  impactPanelStyle,
  impactRowStyle,
  lineChipOfficeStyle,
  lineChipStyle,
} from '../../../../components/insurer/insurer.styles';
import { DeactivatedInsurerBadge } from '../../../../components/insurer/DeactivatedInsurerBadge';
import { InsurerEditPanel } from '../../../../components/insurer/InsurerEditPanel';
import {
  hasAnyPermission,
  hasPermission,
} from '../../../../lib/auth/permissions';
import { InsurerAgreementPane } from '../../../../components/insurer/InsurerAgreementPane';
import { InsurerCompanyLink } from '../../../../components/insurer/InsurerCompanyLink';
import { RecordPage } from '../../../../components/templates';
import { InsurerFormTemplatesPane } from '../../../../components/insurer/InsurerFormTemplatesPane';
import { ProductReferencesPane } from '../../../../components/module6/ProductReferencesPane';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { restDayWords } from '../../../../lib/calendar/weekday-words';
import { formatDate } from '../../../../lib/i18n/format';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { insurerDisplayName } from '../../../../lib/i18n/names';
import { actionErrorText } from '../../../../lib/i18n/action-error';

/**
 * One insurer, and the act of stopping or resuming work with them.
 *
 * ## The company / relationship split is the point of the layout
 *
 * Two headed sections, not one details grid. The company block is public knowledge and is exactly
 * what the cross-office directory shows; the relationship block is this office's own commercial
 * terms and never leaves it. Anyone adding a field here has to choose a section, and the choice is
 * the same one the API's two extractors make — which is why they are two functions there rather
 * than one that returns everything.
 *
 * ## Deactivation asks before it acts, and shows what the record will say
 *
 * `GET :id/status-impact` returns the same five counts the deactivation writes to the audit trail.
 * Showing them BEFORE the confirm step means the screen and the record cannot drift apart, and the
 * administrator decides with the numbers in front of them rather than after.
 *
 * It is ALLOW AND RECORD, never refuse: no count blocks the act, because refusing would not settle
 * an obligation. So the panel is neutral, not a warning — the two policy counts stay separate
 * because one is cover running on its own and the other is work the INSURER still owes, and a
 * single total would hide the half that should give someone pause.
 */
/*
 * 🔴 §5 — THIS SCREEN IS A ملف سجل, AND BEFORE MESSAGE 74 ROW 9c IT WORE NO BOARD AT ALL.
 *
 * ⚠️ AND NOTHING WENT RED ABOUT IT. `check:section-5-worklist` carried a DECLARED list of 76
 * routes that did not include this one, so «76 of 76» was true while thirty-five screens wore no
 * board and were absent from the list that would have said so. That gate reads the FILESYSTEM now.
 */
/**
 * The EXISTING permission to read a commission rate (owner decision 211 answer 7) — the four codes
 * `GET /commission/agreements` itself admits. ⚠️ Declared IN THIS FILE and not imported:
 * `screen-permissions.test.ts` resolves a page's codes from the page's own source, and an imported
 * constant is one it cannot see, so the fourth tab's codes would be missing from this screen's set.
 */
const COMMISSION_RATE_READ_CODES = [
  'commission-rate.manage',
  'commission-rate.read',
  'commission.calculate',
  'commission.reconcile',
] as const;

export default function InsurerDetailPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params?.id ?? '';
  const { user, isLoading } = useAuth();
  // Deactivating and reactivating are one capability pointed two ways, and this section is the only
  // thing on the page behind it. `insurer.deactivate` also gates the impact read the dialog performs,
  // so the button and the request it makes ask for the same code.
  const canDeactivate = !!user && hasPermission(user, 'insurer.deactivate');
  /*
   * DECISION 93's CONTROL — `insurer.update` and NOT a new code. This is a correction to the office's
   * own relationship record, which is what that permission is for, and the controller records the
   * argument against minting one: a code per action would be a checkbox on the Role screen for
   * something nobody administers separately. OFFICE_ADMINISTRATOR is the only holder.
   */
  const canCorrect = !!user && hasPermission(user, 'insurer.update');
  /* 🔴 MESSAGE 75 ROW 2 — owner decision 204 ruling 2. ⛔ A control a role cannot
     use does not exist on their screen, so this gates the ADD control and not the tab:
     reading the forms is `insurer.read`, which every reader of this page already holds. */
  const canMapForm = !!user && hasPermission(user, 'insurer.office-form.map');
  /*
   * MODULE 5, OWNER DECISION 211. The fourth tab exists for a reader who holds one of the two
   * agreement codes and for nobody else — «a control a role cannot use does not exist on their
   * screen». ⛔ `canReadRates` is the EXISTING permission to read a commission rate (her answer
   * 7), i.e. the codes `GET /commission/agreements` itself admits; it decides whether the pane
   * asks that route at all, and the agreement's own response carries no rate for anyone.
   */
  const canManageAgreement =
    !!user && hasPermission(user, 'insurer-agreement.manage');
  const canReadAgreement =
    canManageAgreement ||
    (!!user && hasPermission(user, 'insurer-agreement.read'));
  const canReadRates =
    !!user && hasAnyPermission(user, COMMISSION_RATE_READ_CODES);
  const canRegisterVendor = !!user && hasPermission(user, 'vendor.create');
  const canOpenVendor = !!user && hasPermission(user, 'vendor.read');

  const [insurer, setInsurer] = useState<Insurer | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [confirming, setConfirming] = useState<
    'DEACTIVATE' | 'REACTIVATE' | null
  >(null);
  const [impact, setImpact] = useState<InsurerStatusImpact | null>(null);
  const [impactError, setImpactError] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);
  /*
   * THE CORRECTION PANEL — the first caller `updateInsurer` has ever had.
   *
   * `lines` is fetched ONLY when the panel is opened, not on page load: the read-only view renders
   * the insurer's own `linesOffered`, so the catalogue is needed to CHANGE the selection and nothing
   * else. Fetching it up front would make every reader of this screen pay for a control most of them
   * cannot see.
   */
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<string>('company');
  const [lines, setLines] = useState<InsuranceLine[] | null>(null);

  const load = useCallback(async () => {
    try {
      setInsurer(await getInsurer(id));
      setLoadError(null);
    } catch (err) {
      setInsurer(null);
      setLoadError(
        err instanceof ApiError && err.status === 404
          ? t('insDetailNotFound')
          : isMfaEnrolmentError(err)
            ? t('insMfaRequired')
            : isPermissionRefused(err)
              ? permissionRefusal(t, 'insListRefusalAct', 'insurer.read')
              : t('insListLoadError'),
      );
    }
  }, [id, t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user || !id) return;
    void (async () => {
      await load();
    })();
  }, [user, id, load]);

  async function beginDeactivate() {
    setConfirming('DEACTIVATE');
    setReason('');
    setStatusError(null);
    setImpact(null);
    setImpactError(null);
    try {
      setImpact(await getInsurerStatusImpact(id));
    } catch {
      // The impact is context for a decision, not a precondition for it. A failure here must not
      // block the act — it says so and leaves the confirm button working, because an administrator
      // who has decided to stop dealing with a company should not be held up by a count.
      setImpactError(t('insImpactError'));
    }
  }

  async function confirm() {
    if (confirming === 'DEACTIVATE' && !reason.trim()) {
      setStatusError(t('insDeactivateReasonRequired'));
      return;
    }
    setBusy(true);
    setStatusError(null);
    try {
      const result =
        confirming === 'DEACTIVATE'
          ? await deactivateInsurer(id, reason.trim())
          : await reactivateInsurer(id, reason.trim() || undefined);
      setInsurer(result.insurer);
      setConfirming(null);
      setImpact(null);
    } catch (err) {
      setStatusError(actionErrorText(err, t, 'insStatusError'));
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !user) return null;

  if (loadError)
    return (
      <main style={pageStackStyle}>
        <ErrorState title={loadError} />
      </main>
    );
  if (!insurer)
    return <main style={pageStackStyle}>{t('insListLoading')}</main>;

  const dash = t('insDetailEmptyField');
  // The week the company stated itself counts before the one this office typed (decision 200/2).
  const stated = insurer.linkedCompany?.restDays ?? [];
  const restDaysInUse = stated.length > 0 ? stated : insurer.restDays;
  const field = (
    labelKey: TranslationKey,
    value: string | null,
    /** A phone or an e-mail: read left to right in an Arabic line (owner decision 233/3). */
    ltr = false,
  ) => (
    <div>
      <div style={fieldLabelStyle}>{t(labelKey)}</div>
      <div style={fieldValueStyle}>
        {ltr ? (
          <LtrOr value={value} fallback={dash} />
        ) : (
          <bdi>{value ?? dash}</bdi>
        )}
      </div>
    </div>
  );

  return (
    <main style={pageStackStyle}>
      <RecordPage
        monogram={organisationInitials(insurerDisplayName(insurer, language))}
        name={
          <>
            <bdi>{insurerDisplayName(insurer, language)}</bdi>
            <DeactivatedInsurerBadge isActive={insurer.isActive} />
          </>
        }
        /*
         * ⚠️ ACTIVE OR NOT IS THE RECORD'S BADGE. It was a `<p>` under the heading plus a
         * second `<p>` repeating it in prose, so a reader met the same fact twice and the
         * company's own name competed with both.
         */
        status={
          insurer.isActive
            ? null
            : { label: t('insDeactivatedNotice'), tone: 'danger' }
        }
        /*
         * ⛔ NO FACTS IN THE HEADER, AND THAT IS THE VIEW-SPLIT PIN'S DOING. This record
         * carries two KINDS of fact — what is true of the company for every broker in the
         * country, and what is true of THIS office's relationship with it — and the pin
         * exists so the two are never mixed. Lifting a handful into a shared header would
         * put one kind beside the other with nothing saying which is which.
         */
        facts={[]}
        primaryAction={
          canCorrect && !editing ? (
            <div>
              <Button
                type="button"
                data-insurer-edit-open=""
                onClick={() => {
                  setEditing(true);
                  if (lines === null)
                    void (async () => {
                      setLines(await listInsuranceLines().catch(() => []));
                    })();
                }}
              >
                {t('commonEdit')}
              </Button>
            </div>
          ) : null
        }
        moreActions={
          canDeactivate ? (
            <section style={sectionStyle}>
              {confirming === null ? (
                insurer.isActive ? (
                  <button type="button" onClick={() => void beginDeactivate()}>
                    {t('insDeactivateButton')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirming('REACTIVATE');
                      setReason('');
                      setStatusError(null);
                    }}
                  >
                    {t('insReactivateButton')}
                  </button>
                )
              ) : (
                <>
                  {/*
                      🔴 WALK FINDING A10 — «ما سيتأثر» IS A SIDE PANEL NOW.

                      It was wedged into the record head's ACTION AREA: the impact figures,
                      the reason box and the two buttons all expanded in place of a button,
                      pushing the head of the record down the screen and leaving the reader
                      reading a consequential decision in the narrow strip a control lives in.

                      ⛔ NOTHING ABOUT THE ACT CHANGED. The same impact read, the same
                      required reason, the same two buttons — `SidePanel` is where decision
                      195 ruling 2 puts a form opened from an edge control, and the figures a
                      reader is weighing need the room it gives.
                    */}
                  <SidePanel
                    open
                    heading={t('insImpactHeading')}
                    closeLabel={t('commonClose')}
                    testId="insurer-status-panel"
                    onClose={() => {
                      setConfirming(null);
                      setImpact(null);
                      setStatusError(null);
                    }}
                    footer={
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void confirm()}
                        >
                          {busy
                            ? t('insStatusBusyButton')
                            : confirming === 'DEACTIVATE'
                              ? t('insDeactivateConfirmButton')
                              : t('insReactivateConfirmButton')}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setConfirming(null);
                            setImpact(null);
                            setStatusError(null);
                          }}
                        >
                          {t('insStatusCancelButton')}
                        </button>
                      </>
                    }
                  >
                    {confirming === 'DEACTIVATE' ? (
                      <div style={impactPanelStyle} data-impact-panel="">
                        <h3 style={{ margin: 0, fontSize: '1rem' }}>
                          {t('insImpactHeading')}
                        </h3>
                        <p
                          style={{
                            color: 'var(--ink-secondary)',
                            fontSize: '0.85rem',
                          }}
                        >
                          {t('insImpactIntro')}
                        </p>
                        {impactError ? (
                          <ErrorState title={impactError} />
                        ) : impact === null ? (
                          <SkeletonList
                            rows={4}
                            label={t('insImpactLoading')}
                          />
                        ) : (
                          <dl style={{ margin: 0 }}>
                            <div style={impactRowStyle}>
                              <dt>{t('insImpactInForce')}</dt>
                              <dd
                                style={impactCountStyle}
                                data-impact="in-force"
                              >
                                {impact.policiesInForce}
                              </dd>
                            </div>
                            <div style={impactRowStyle}>
                              {/* Emphasised, and NOT added to the figure above: this is work the insurer
                      still owes. The API reports the two separately for that reason. */}
                              <dt>{t('insImpactInIssuance')}</dt>
                              <dd
                                style={impactCountAttentionStyle}
                                data-impact="in-issuance"
                              >
                                {impact.policiesInIssuance}
                              </dd>
                            </div>
                            <div style={impactRowStyle}>
                              <dt>{t('insImpactRenewals')}</dt>
                              <dd
                                style={impactCountStyle}
                                data-impact="renewals"
                              >
                                {impact.openRenewalCases}
                              </dd>
                            </div>
                            <div style={impactRowStyle}>
                              <dt>{t('insImpactRfqs')}</dt>
                              <dd style={impactCountStyle} data-impact="rfqs">
                                {impact.pendingRfqSubmissions}
                              </dd>
                            </div>
                            <div style={impactRowStyle}>
                              <dt>{t('insImpactInvoices')}</dt>
                              <dd
                                style={impactCountStyle}
                                data-impact="invoices"
                              >
                                {impact.unsettledInvoices}
                              </dd>
                            </div>
                          </dl>
                        )}
                      </div>
                    ) : null}

                    <label
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.25rem',
                        marginTop: '0.75rem',
                      }}
                    >
                      {confirming === 'DEACTIVATE'
                        ? t('insDeactivateReasonLabel')
                        : t('insReactivateReasonLabel')}
                      <input
                        aria-label={
                          confirming === 'DEACTIVATE'
                            ? t('insDeactivateReasonLabel')
                            : t('insReactivateReasonLabel')
                        }
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        required={confirming === 'DEACTIVATE'}
                      />
                    </label>

                    {statusError ? <ErrorState title={statusError} /> : null}
                  </SidePanel>
                </>
              )}
            </section>
          ) : null
        }
        journey={[]}
        journeyLabels={null}
        alerts={
          insurer.isOfficeLocal ? (
            <p style={insOfficeLocalNoteStyle}>{t('insOfficeLocalExplain')}</p>
          ) : null
        }
        /*
         * 🔴 THE TWO SECTIONS ARE TABS, WHICH IS THE PIN MADE VISIBLE. They were stacked
         * `<section>`s with their own `<h2>`s, so «the company» and «our relationship with
         * it» read as one long page — and the whole reason `Insurer` is split that way is
         * that the first half may leave the office and the second may not.
         */
        tabs={[
          { key: 'company', label: t('insDetailCompanyHeading'), count: null },
          {
            key: 'relationship',
            label: t('insDetailRelationshipHeading'),
            count: null,
          },
          /*
           * 🔴 THE THIRD TAB — OWNER DECISION 204 RULING 2: the form is the insurer's, for a
           * line, and «the office enters it once from the insurer's record in the office». This
           * record IS that place, so the pane goes here rather than on a screen of its own.
           *
           * ⚠️ AND IT IS A THIRD TAB RATHER THAN A THIRD STACKED SECTION, for the reason the two
           * above it are tabs: 195/2 bounds a page at a screen and a half.
           */
          {
            key: 'forms',
            label: t('insFormsHeading'),
            count: null,
          },
          ...(canReadAgreement
            ? [{ key: 'agreement', label: t('insAgrTab'), count: null }]
            : []),
        ]}
        activeTab={tab}
        onSelectTab={(key) => setTab(key)}
        tabStripLabel={insurerDisplayName(insurer, language)}
      >
        {editing ? (
          lines === null ? (
            <SkeletonList rows={4} label={t('commonLoading')} />
          ) : (
            <InsurerEditPanel
              insurer={insurer}
              lines={lines}
              onSaved={(updated) => {
                setInsurer(updated);
                setEditing(false);
              }}
              onCancel={() => setEditing(false)}
            />
          )
        ) : tab === 'company' ? (
          <section style={sectionStyle}>
            <div style={detailGridStyle}>
              {field(
                'insDetailStructureLabel',
                insurer.structure
                  ? t(STRUCTURE_LABEL_KEY[insurer.structure])
                  : null,
              )}
              {field('insDetailPhoneLabel', insurer.companyPhone, true)}
              {field('insDetailEmailLabel', insurer.companyEmail, true)}
              {field('insDetailWebsiteLabel', insurer.companyWebsite)}
              {field(
                'insDetailAddressLabel',
                insurer.companyCorrespondenceAddress,
              )}
              {/*
               * 🔴 OWNER DECISION 200 RULING 2 — the days this company is closed, which is what its
               * reply deadline skips.
               *
               * ⚠️ AND THE EMPTY CASE SAYS WHAT IS USED INSTEAD. An unrecorded week is not «open every
               * day»: the deadline falls back to this OFFICE's own week, and a blank field would leave
               * a reader to guess which. `field()` renders an em dash for null, which says «nothing
               * here» and answers nothing.
               */}
              {field(
                'insDetailRestDaysLabel',
                restDaysInUse.length > 0
                  ? restDayWords(restDaysInUse, t)
                  : t('insDetailRestDaysUnknown'),
              )}
              {field(
                'insDetailRegisteredLabel',
                insurer.createdAt
                  ? formatDate(insurer.createdAt, language)
                  : null,
              )}
              {/*
              MODULE 5 PART 1 — the update trail. `null` means this office has never edited the
              record, and that is said in words: a dash would read as «unknown».
            */}
              <div>
                <div style={fieldLabelStyle}>{t('insDetailUpdatedLabel')}</div>
                <div style={fieldValueStyle} data-insurer-updated="">
                  {/* Falsy, not `=== null`: MEASURED 24 December — a payload with no `updatedAt`
                    at all (every fixture written before this field, and an api one deploy behind
                    this web) handed `undefined` to `formatDate` and the WHOLE FILE answered
                    «This page couldn’t load». An absent date is «never», not a crash. */}
                  {insurer.updatedAt
                    ? formatDate(insurer.updatedAt, language)
                    : t('insDetailNeverUpdated')}
                </div>
              </div>
            </div>
            {/*
            MODULE 19 PART 1, WHAT WAS LEFT, ITEM 1 — whether this record is linked to a
            registered company, to which, and the two acts. The state is a fact of the file and
            every reader sees it; each button exists only for a reader who holds its code.
          */}
            <InsurerCompanyLink
              insurer={insurer}
              canLink={!!user && hasPermission(user, 'insurer.company.link')}
              canUnlink={
                !!user && hasPermission(user, 'insurer.company.unlink')
              }
              onChanged={(next) => setInsurer(next)}
            />
            <div style={{ marginTop: '0.75rem' }}>
              <div style={fieldLabelStyle}>{t('insLinesLabel')}</div>
              {insurer.linesOffered.length === 0 ? (
                <p
                  style={{ color: 'var(--ink-secondary)', fontSize: '0.85rem' }}
                >
                  {t('insLinesNone')}
                </p>
              ) : (
                <div style={{ marginTop: '0.3rem' }}>
                  {insurer.linesOffered.map((line) => (
                    <span
                      key={line.id}
                      style={
                        line.isStandard ? lineChipStyle : lineChipOfficeStyle
                      }
                      title={
                        line.isStandard ? undefined : t('insOfficeLineBadge')
                      }
                    >
                      <bdi>{language === 'AR' ? line.nameAr : line.nameEn}</bdi>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>
        ) : tab === 'relationship' ? (
          <section style={sectionStyle}>
            <p style={{ color: 'var(--ink-secondary)', fontSize: '0.85rem' }}>
              {t('insDetailRelationshipNote')}
            </p>
            <div style={detailGridStyle}>
              {field(
                'insDetailCreditTermsLabel',
                insurer.creditTermsDays === null
                  ? null
                  : t('insDetailCreditTermsDays', {
                      days: insurer.creditTermsDays,
                    }),
              )}
              {/*
              THE RATING WITH ITS AS-OF DATE, AND A WAY TO CLEAR BOTH.
  
              The api has always sent `financialStrengthRatingAsOf` and this screen DROPPED it, so the
              office's own solvency judgement about an insurer rendered with no date on it — which is
              the exact state decision 93 exists to prevent, one layer above the clear. Hand-copied
              over HTTP, so neither the compiler nor any test could see the omission.
  
              The clear removes BOTH FIELDS TOGETHER, which is the whole of decision 93: a rating
              attributed to a month that has passed is a judgement nobody made today. There is no
              confirmation step — the act is a correction, not a disposal, and the audit row carries
              both halves of what was there as `beforeValue`, so the old rating is recoverable by a
              person reading the trail. What is NOT recoverable from the product is re-entering it:
              measured, `updateInsurer` has no caller anywhere in `apps/web`, so no screen sets a
              rating either. That is an adjacent gap, reported rather than closed here.
            */}
              <div>
                <div style={fieldLabelStyle}>{t('insDetailRatingLabel')}</div>
                <div style={fieldValueStyle} data-insurer-rating="">
                  <bdi>
                    {insurer.financialStrengthRating === null
                      ? dash
                      : insurer.financialStrengthRatingAsOf === null
                        ? insurer.financialStrengthRating
                        : `${insurer.financialStrengthRating} ${t(
                            'insDetailRatingAsOf',
                            {
                              at: formatDate(
                                insurer.financialStrengthRatingAsOf,
                                language,
                              ),
                            },
                          )}`}
                  </bdi>
                </div>
                {/* The control exists only where there is something to clear AND the reader may clear
                  it — the frontend directive's rule, and it also keeps the api's own no-op branch
                  unreachable from the screen rather than merely harmless. */}
                {canCorrect && insurer.financialStrengthRating !== null ? (
                  <button
                    type="button"
                    disabled={busy}
                    data-testid="insurer-clear-rating"
                    onClick={() => {
                      setBusy(true);
                      setRatingError(null);
                      void (async () => {
                        try {
                          setInsurer(await clearFinancialStrengthRating(id));
                        } catch (err) {
                          setRatingError(
                            actionErrorText(err, t, 'insListLoadError'),
                          );
                        } finally {
                          setBusy(false);
                        }
                      })();
                    }}
                  >
                    {busy ? t('commonWorking') : t('commonClear')}
                  </button>
                ) : null}
                {ratingError !== null ? (
                  <ErrorState
                    title={ratingError}
                    data-testid="insurer-rating-error"
                  />
                ) : null}
              </div>
              {field('insDetailRfqContactLabel', insurer.rfqContactName)}
              {field('insDetailClaimsContactLabel', insurer.claimsContactName)}
              {field('insDetailUnderwriterLabel', insurer.underwriterContact)}
              {/* MODULE 5 PART 1 — v5 dictionary fields 25–27, the names as that paper has them. */}
              {field(
                'insBrokerRelationsNameLabel',
                insurer.brokerRelationsName,
              )}
              {field(
                'insBrokerRelationsEmailLabel',
                insurer.brokerRelationsEmail,
              )}
              {field(
                'insBrokerRelationsPhoneLabel',
                insurer.brokerRelationsPhone,
              )}
            </div>
          </section>
        ) : tab === 'agreement' && canReadAgreement ? (
          <InsurerAgreementPane
            insurerId={insurer.id}
            /* The vendor row is STORED under this name, so it is the Arabic one whoever the
               reader is — a stored value must not depend on the language of the person who
               pressed the button. `insurerDisplayName` falls back when there is no Arabic. */
            insurerName={insurerDisplayName(insurer, 'AR')}
            canManage={canManageAgreement}
            canReadRates={canReadRates}
            canRegisterVendor={canRegisterVendor}
            canOpenVendor={canOpenVendor}
          />
        ) : (
          /*
           * ⚠️ `insurer.linesOffered` RATHER THAN THE CATALOGUE, and it costs no fetch: the lines
           * a form may be for are the lines THIS COMPANY writes, which the record already carries.
           * Offering the whole catalogue would let a reader map a form for a line this insurer
           * does not write, which the server answers 422 — a refusal they could not have avoided.
           */
          <>
            <InsurerFormTemplatesPane
              insurerId={insurer.id}
              lines={insurer.linesOffered}
              canMap={canMapForm}
              // OWNER DECISION 242 — a company with no line: the way to add one is the file's own
              // edit panel, offered only to whoever may use it.
              onAddLines={
                canCorrect
                  ? () => {
                      setEditing(true);
                      if (lines === null)
                        void (async () => {
                          setLines(await listInsuranceLines().catch(() => []));
                        })();
                    }
                  : undefined
              }
            />
            {/*
              🔴 OWNER DECISION 219 — the product reference number, per line, on the tab that
              already holds what the office keeps PER LINE for this company (its forms). Read
              by `insurer.read`, changed by `insurer.update`: the file's own two codes.
            */}
            {hasPermission(user, 'insurer.read') ? (
              <ProductReferencesPane
                insurerId={insurer.id}
                canEdit={hasPermission(user, 'insurer.update')}
              />
            ) : null}
          </>
        )}
      </RecordPage>
    </main>
  );
}

/** The office-local note's own colour — a token, never an opacity. */
const insOfficeLocalNoteStyle = {
  color: 'var(--ink-secondary)',
  fontSize: 'var(--text-sm)',
} as const;
