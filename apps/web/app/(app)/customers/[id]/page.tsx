'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { CustomerPapersPane } from '../../../../components/customer/CustomerPapersPane';
import { OpenForUnsavedPaper } from '../../../../components/paper/OfferedPapers';
import { ENUM_LABEL } from '../../../../lib/i18n/enum-labels';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  getCustomer,
  listCustomerDocuments,
  listUbos,
  revealCustomerField,
  type Customer,
  type CustomerDocument,
  type RevealableField,
  type Ubo,
} from '../../../../lib/customer/customer-api';
import { CustomerContactCorrection } from '../../../../components/customer/CustomerContactCorrection';
import { CustomerIdentifierCorrection } from '../../../../components/customer/CustomerIdentifierCorrection';
import { ApiError, isPermissionRefused } from '../../../../lib/auth/api-client';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Ltr,
} from '../../../../components/ui';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import {
  profileFieldLabelStyle,
  profileFieldValueStyle,
  profileGridStyle,
} from '../../../../components/prospect/prospect.styles';
import {
  cardIntroStyle,
  customerConsentWarningStyle,
  identityPaneStyle,
  paneActionsStyle,
  repeatableRowStyle,
  customerBackButtonStyle,
} from '../../../../components/customer/customer.styles';
import { ConsentCaptureWidget } from '../../../../components/pdpl/ConsentCaptureWidget';
/*
 * OWNER DECISION 167/8 — the PURE predicate, shared with the api rather than re-spelled here.
 *
 * ⛔ The screen does NOT re-derive «is this customer active and unconsented». The api owns the
 * CONSENT half (the flag on the payload), and the two-line rule lives in one file that both
 * workspaces read as source — `onboarding-consent.config.ts` — because a second copy of a
 * warning's condition is a second answer to when it appears.
 */
import { onboardingConsentWarningApplies } from '../../../../lib/customer/onboarding-consent';
import { PrivacyNoticeDisplay } from '../../../../components/pdpl/PrivacyNoticeDisplay';
import { formatDate, formatMoney } from '../../../../lib/i18n/format';
import { useLanguage } from '../../../../lib/i18n/language-context';
import {
  getCustomerFile,
  type FileTabKind,
  type JourneyStep,
  type JourneyStage,
  type RecordFile,
} from '../../../../lib/record-file/record-file-api';
import {
  CountedTabs,
  useJourneySteps,
  NextStepButton,
} from '../../../../components/record/RecordFileFrame';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import type {
  CustomerStatus,
  CustomerType,
} from '../../../../lib/customer/customer-api';
import { hasPermission } from '../../../../lib/auth/permissions';
import { TransferOwnerAction } from '../../../../components/transfer/TransferOwnerAction';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import {
  listKycRecords,
  type KycQueueRecord,
} from '../../../../lib/kyc/kyc-api';
import { KycStage } from '../../../../components/customer/KycStage';
import { MandatePane } from '../../../../components/mandate/MandatePane';
import { NoBeneficialOwnerReason } from '../../../../components/customer/NoBeneficialOwnerReason';
import { CustomerKycAmlPane } from '../../../../components/module15/CustomerKycAmlPane';
import {
  KYC_AWAITING_DECISION,
  KYC_STATUS_LABEL_KEY,
} from '../../../../lib/kyc/kyc-status-labels';
import { WorkflowHistoryLink } from '../../../../components/ui/WorkflowHistoryLink';
import { RecordPage } from '../../../../components/templates';
import {
  CustomerClaimsPane,
  CustomerComplaintsPane,
  CustomerInvoicesPane,
  CustomerPoliciesPane,
} from '../../../../components/customer/CustomerRecordPanes';
import { CustomerConsentsPane } from '../../../../components/customer/CustomerConsentsPane';
import { CustomerApplicationsPane } from '../../../../components/application-form/CustomerApplicationsPane';
import { mayReadApplications } from '../../../../components/application-form/words';
import {
  CustomerFileCompleteness,
  OwnerDetailsButton,
} from '../../../../components/customer/CustomerFilePanels';
import { asksForPassport } from '../../../../components/customer/CustomerFileInputs';
import { DisabilityPane } from '../../../../components/customer/DisabilityPane';
import { InsuredPersonsPane } from '../../../../components/customer/InsuredPersonsPane';
import { FILE_FIELD_LABEL } from '../../../../lib/customer/file-fields';
import { CustomerDsrPane } from '../../../../components/customer/CustomerDsrPane';
import { initialsFrom } from '../../../../lib/i18n/initials';
import { actionErrorText } from '../../../../lib/i18n/action-error';

const TYPE_LABEL_KEY: Record<CustomerType, TranslationKey> = {
  INDIVIDUAL: 'customerTypeIndividual',
  CORPORATE: 'customerTypeCorporate',
};

const STATUS_LABEL_KEY: Record<CustomerStatus, TranslationKey> = {
  PENDING_KYC: 'customerStatusPendingKyc',
  ACTIVE: 'customerStatusActive',
  SUSPENDED: 'customerStatusSuspended',
  CLOSED: 'customerStatusClosed',
};

function ProfileField({
  label,
  value,
  revealed,
  onReveal,
  revealLabel,
  /** Untranslated hook for the three revealable fields, so a test can assert
   *  which ROW offers a reveal. All three buttons carry the same translated
   *  label, and `getByRole(name)` matches substrings, so without this an
   *  assertion about the national-ID row can pass off the phone row's button. */
  fieldKey,
  /**
   * 🔴 THE FULL WALK §A ITEM 7 — THE JUSTIFICATION PANEL RENDERS HERE, UNDER THE ROW WHOSE
   * BUTTON OPENED IT.
   *
   * The walk reported that «كشف» beside a masked phone or email «fires no request» for the
   * manager and the sales account. Measured: pressing it correctly fires no request — it opens a
   * reason panel, and `POST /customers/:id/reveal-field` is sent by «تأكيد الكشف» afterwards.
   * The server permits both fields under `customer.360-view.read`, which both accounts hold, so
   * there was never a refusal to see.
   *
   * WHAT WAS WRONG IS WHERE THE PANEL APPEARED. It was a sibling AFTER the whole `</Card>`, below
   * a grid of up to fifteen rows — so on an ordinary window the press changed nothing a reader
   * could see, which is indistinguishable from a dead control.
   *
   * ⛔ MOVED, NOT SCROLLED TO — the ruling message 51 §2 set for the art. 15/d question: a
   * scroll-on-appearance moves the page under a mouse that was not told to expect it, and for a
   * keyboard user the viewport jumps while focus stays on the button they just pressed.
   */
  children,
}: {
  label: string;
  value: string | null | undefined;
  revealed?: string;
  onReveal?: () => void;
  revealLabel: string;
  fieldKey?: string;
  children?: ReactNode;
}) {
  return (
    <div data-field={fieldKey}>
      <div style={profileFieldLabelStyle}>{label}</div>
      <div style={profileFieldValueStyle}>
        {/* A phone, an e-mail and a national number read left to right in an Arabic line
            (module 13 part 0 item 6) — a masked one too, whose dots sit where digits were. */}
        {fieldKey === 'contactPhone' ||
        fieldKey === 'contactEmail' ||
        fieldKey === 'nationalId' ? (
          <Ltr>{revealed ?? value ?? '—'}</Ltr>
        ) : (
          <bdi>{revealed ?? value ?? '—'}</bdi>
        )}
        {onReveal && !revealed ? (
          <Button
            variant="secondary"
            size="sm"
            style={{ marginInlineStart: 'var(--space-2)' }}
            onClick={onReveal}
          >
            {revealLabel}
          </Button>
        ) : null}
      </div>
      {children}
    </div>
  );
}

/**
 * THE NINE PANES — owner decision 195 ruling 2's «a page longer than a screen and a half becomes
 * tabs», on a screen that was 871 lines in one column.
 *
 * ⛔ EIGHT LABELS ARE THE CARDS' OWN TITLES, byte for byte; the ninth names the identity card,
 * which had no title at all (`custIdentityTab`, registered).
 *
 * ⚠️ AND THEY ARE THE SCREEN'S OWN SECTIONS, NOT `file.tabs`. The api's counted tabs for a
 * customer point at OTHER routes — `/opportunities?customerId=`, `/consent?customerId=` — so they
 * are links rather than panes; `/rfqs/[id]`'s are self-referential and became its strip. The two
 * pieces are measured apart in `docs/message-70-report.md`.
 */
/**
 * ⚠️ A VALUE LIST RATHER THAN A BARE UNION, so `?pane=` can be CHECKED at runtime. A union is
 * erased, so a string off the query cannot be tested against it — and casting one in unchecked is
 * how `?pane=nonsense` becomes a screen rendering no pane at all.
 */
const PANE_KEYS = [
  'identity',
  // Module 3 item 4 — the people the customer insures, directly after who the customer is.
  'insured',
  // Module 3 item 5 — for a holder of its own code, on a person's file only.
  'disability',
  'documents',
  /*
   * 🔴 MESSAGE 74 ROW 2 — «consents and DSRs live as tabs in the customer file».
   *
   * They sit directly after `documents` because that is what they are: the record's own papers,
   * read in the order a compliance officer opens a file — who they are, what we hold, what they
   * agreed to, what they have asked of us. ⛔ Not at the end beside `activity`, which would put the
   * two PDPL panes after six commercial ones on the screen whose statutory questions they answer.
   */
  'consents',
  // Module 4 — what lets the office act for him, beside what he agreed to.
  'mandates',
  'dsr',
  /*
   * MODULE 15 — «اعرف عميلك وفحص العقوبات»: the screening rows of the customer's file, what he
   * answered about public positions, and the history of the file's risk rating. After the two
   * PDPL panes because it is the same reader's next question about the same file.
   */
  'kyc',
  'assessment',
  'survey',
  'program',
  'market',
  /*
   * 🔴 WALK FINDING M19 — the half of the file that comes AFTER the sale.
   *
   * They sit after `market` and before the cross/up-sell panes because that is the order the
   * work happens in: the office places a policy, a claim arrives on it, an invoice is raised
   * against it, and a complaint is about one of the three. ⛔ Not at the end after `activity`,
   * which would put the records an account handler opens the file FOR behind three panes about
   * selling something else.
   */
  // Closing stage 1 — what he applied for, before what he holds.
  'applications',
  'policies',
  'claims',
  'invoices',
  'complaints',
  'crosssell',
  'upsell',
  'activity',
] as const;

type PaneKey = (typeof PANE_KEYS)[number];

const paneIn = (address: {
  get: (name: string) => string | null;
}): PaneKey | null =>
  PANE_KEYS.find((key) => key === address.get('pane')) ?? null;

/** The part of the file each pane is drawn under. */
const PANE_GROUP: Record<PaneKey, TranslationKey> = {
  identity: 'm7GroupFacts',
  insured: 'm7GroupFacts',
  disability: 'm7GroupFacts',
  documents: 'm7GroupFacts',
  kyc: 'm7GroupCompliance',
  consents: 'm7GroupCompliance',
  mandates: 'm7GroupCompliance',
  dsr: 'm7GroupCompliance',
  assessment: 'm7GroupNeeds',
  survey: 'm7GroupNeeds',
  program: 'm7GroupNeeds',
  market: 'm7GroupNeeds',
  crosssell: 'm7GroupNeeds',
  upsell: 'm7GroupNeeds',
  applications: 'm7GroupMoney',
  policies: 'm7GroupMoney',
  claims: 'm7GroupMoney',
  invoices: 'm7GroupMoney',
  complaints: 'm7GroupFollow',
  activity: 'm7GroupFollow',
};

/**
 * ⚠️ A STABLE EMPTY ARRAY, because `useJourneySteps` is a hook and cannot be called conditionally
 * while the file is still loading.
 */
const NO_JOURNEY: readonly JourneyStep[] = [];

export default function CustomerProfilePage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { user, isLoading } = useAuth();
  // `language` ADDED — contents §ج row ٢٠: the date of birth goes through `formatDate`,
  // which renders in the reader's locale, and the nationality's Arabic name is read by
  // language.
  const { t, language } = useLanguage();

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [ubos, setUbos] = useState<Ubo[]>([]);
  const [documents, setDocuments] = useState<CustomerDocument[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<
    Partial<Record<RevealableField, string>>
  >({});
  const [revealReason, setRevealReason] = useState('');
  const [revealTarget, setRevealTarget] = useState<RevealableField | null>(
    null,
  );
  const [revealError, setRevealError] = useState<string | null>(null);
  const [kyc, setKyc] = useState<KycQueueRecord | null>(null);
  const [kycRejections, setKycRejections] = useState<KycQueueRecord[]>([]);
  const [kycReads, setKycReads] = useState(0);
  /*
   * THE FILE — owner decisions 182 and 183: the responsible employee's name, the journey, the
   * counted tabs and the ONE next step.
   *
   * ⚠️ ITS OWN STATE AND ITS OWN EFFECT rather than folded into `load()`, which is the rule
   * this screen's KYC read already records: that read is gated on `customer.360-view.read` and
   * this one on the same code, but a failure in EITHER must not close the whole screen. Folded
   * in, one 500 from the file read would take the customer's own profile down with it.
   */
  const [file, setFile] = useState<RecordFile | null>(null);
  const [activeTab, setActiveTab] = useState<FileTabKind | null>(null);
  /*
   * ⚠️ TWO PIECES OF TAB STATE, AND THEY ARE NOT THE SAME THING. `pane` is which of this
   * record's nine sections is open; `activeTab` belongs to `CountedTabs`, the api's counted
   * links, which still render in the identity pane with their own hooks untouched.
   */
  /*
   * ⚠️ `?pane=` IS READ ONCE, AS THE INITIAL VALUE, AND NEVER AGAIN — owner decision 197
   * ruling 1. The needs assessment's `activity` tab counts `countInteractionsFor(CUSTOMER)` and
   * therefore links HERE; landing a reader who pressed «النشاط ١٢» on the identity pane is a
   * link that arrives at the wrong place, which is the defect being fixed rather than a smaller
   * version of it.
   *
   * ⛔ IT IS NOT A CONTROLLED URL. The pane stays client state: writing it back on every switch
   * would put a history entry behind each of nine panes, so Back would walk the panes instead of
   * leaving the record. ⚠️ And the recorded consequence is accepted knowingly — this repository
   * has recorded five times that `page.reload()` resets a tab, which is still true here.
   *
   * ⚠️ AN UNKNOWN VALUE FALLS BACK rather than blanking the screen: `?pane=nonsense` from an old
   * link renders the identity pane, not an empty frame.
   */
  const searchParams = useSearchParams();
  const [chosenPane, setPane] = useState<PaneKey>(
    () => paneIn(searchParams) ?? 'identity',
  );
  // The same codes `GET /kyc-records` requires — `PermissionsGuard` ORs them, so either is enough.
  const canReadKyc =
    hasPermission(user, 'kyc.capture') || hasPermission(user, 'kyc.approve');

  const load = useCallback(async () => {
    try {
      const result = await getCustomer(params.id);
      setCustomer(result);
      setLoadError(null);
      if (result.customerType === 'CORPORATE') {
        setUbos(await listUbos(params.id));
      }
      setDocuments(await listCustomerDocuments(params.id));
    } catch (err) {
      setLoadError(
        (isPermissionRefused(err) || (err instanceof ApiError && err.status === 404))
          ? t('customerProfileNotFound')
          : actionErrorText(err, t, 'commonTryAgain'),
      );
    }
  }, [params.id, t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  /*
   * ⚠️ A `useCallback` RATHER THAN AN INLINE EFFECT BODY, so «نقل العميل» can re-read it.
   *
   * The transfer changes `Customer.ownerUserId`, and the NAME on this head comes from the FILE
   * read — so without this the head would go on naming the old officer until the reader
   * navigated away. `load()` alone would not fix it: that read returns the customer, not the file.
   *
   * ⛔ The `cancelled` flag stays with the EFFECT rather than moving in here: an unmount race is
   * the effect's problem, and the transfer's own call site cannot unmount between its `.then` and
   * this read without the panel going with it.
   */
  const reloadFile = useCallback(async () => {
    const next = await getCustomerFile(params.id);
    setFile(next);
    return next;
  }, [params.id]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void (async () => {
      try {
        const next = await reloadFile();
        if (cancelled) return;
        /*
         * ⚠️ THE FIRST TAB THE READER HOLDS, not a hard-coded one. `CUSTOMER_FILE_TABS`'s order is
         * the api's, and the first entry a given reader gets depends on their codes — so a
         * hard-coded `'opportunities'` would select a tab that is not there for a reader without
         * `opportunity.read`, and the file would open on nothing.
         */
        setActiveTab((current) => current ?? next.tabs[0]?.kind ?? null);
      } catch {
        /*
         * ⛔ SWALLOWED, AND THAT IS THE SAME JUDGEMENT THE KYC EFFECT BELOW MAKES. The frame is an
         * ADDITION to a screen that worked without it; a failure here must not replace the
         * customer's own profile with an error. The frame simply does not render, and the
         * sections below it are unaffected — which is what `/settings/org-units` established.
         */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, reloadFile]);

  // DEFECT 1 of `docs/kyc-path.md`. Its OWN effect rather than folded into `load()`: that read is gated
  // on `customer.360-view.read` and this one on the KYC codes, so a reader holding the first and not the
  // second must still get the page. Folded in, one 403 would close the whole screen — the failure
  // `/settings/org-units` already solved by rendering the half the reader holds.
  useEffect(() => {
    if (!user || !canReadKyc) return;
    let cancelled = false;
    void (async () => {
      try {
        const records = await listKycRecords({ customerId: params.id });
        // The MOST RECENT file, which is what "what stage is this customer at" means. A customer can
        // hold several over time — a rejection followed by a fresh capture, or a periodic re-review —
        // and the api returns them newest first.
        if (!cancelled) {
          setKyc(records.items[0] ?? null);
          // Module 12 leftovers (decision 234/25) — every refused file stays on record and is
          // read under the stage, the one being corrected and the ones before it.
          setKycRejections(
            records.items.filter((r) => r.status === 'REJECTED'),
          );
        }
      } catch {
        // Deliberately silent. The stage is a read ALONGSIDE the file, not the reason the page exists,
        // and an error banner for it would report the customer as unloadable when the customer loaded
        // fine. The section simply does not appear.
        if (!cancelled) {
          setKyc(null);
          setKycRejections([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, canReadKyc, params.id, kycReads]);

  async function handleReveal(field: RevealableField) {
    setRevealError(null);
    if (!revealReason.trim()) {
      setRevealError(t('customerRevealJustificationRequired'));
      return;
    }
    try {
      const { value } = await revealCustomerField(
        params.id,
        field,
        revealReason,
      );
      setRevealed((prev) => ({ ...prev, [field]: value }));
      setRevealTarget(null);
      setRevealReason('');
    } catch (err) {
      setRevealError(actionErrorText(err, t, 'customerRevealError'));
    }
  }

  /**
   * 🔴 THE FULL WALK §A ITEM 7 — THE JUSTIFICATION PANEL, FOR THE ONE FIELD THAT ASKED FOR IT.
   *
   * It used to render ONCE, as a sibling after the whole `</Card>` — below a grid of up to fifteen
   * rows. So pressing «كشف» on the phone or the email changed nothing a reader could see, which
   * reads exactly like a dead control, and that is what the walk reported as «fires no request».
   *
   * ⛔ MOVED rather than scrolled to (message 51 §2's ruling), and ⛔ not duplicated: it is still
   * ONE panel over one `revealTarget`, rendered under whichever row owns that target. Two panels
   * would be two inputs bound to one `revealReason`.
   *
   * ⛔ AND NOT ONE WORD CHANGED — the label, the input, the confirm button and the error are the
   * spans that already shipped, moved.
   */
  function revealPanelFor(field: RevealableField) {
    if (revealTarget !== field) return null;
    return (
      <div style={repeatableRowStyle}>
        <label htmlFor="reveal-reason">
          {t('customerRevealJustificationLabel', {
            field: t(FILE_FIELD_LABEL[revealTarget]),
          })}
        </label>
        <input
          id="reveal-reason"
          value={revealReason}
          onChange={(e) => setRevealReason(e.target.value)}
          style={{ width: '100%', padding: '0.4rem', marginTop: '0.4rem' }}
        />
        <Button
          variant="secondary"
          size="sm"
          style={{ marginTop: 'var(--space-2)' }}
          onClick={() => void handleReveal(revealTarget)}
        >
          {t('customerRevealConfirmButton')}
        </Button>
        {revealError ? <ErrorState title={revealError} /> : null}
      </div>
    );
  }

  /*
   * The journey's own steps, mapped by the piece that owns the stage words.
   *
   * ⚠️ ABOVE THE EARLY RETURN — a hook called after one is called in a different order on
   * the render that takes it, and `react-hooks/rules-of-hooks` names it by line.
   */
  const journeySteps = useJourneySteps(file?.journey ?? NO_JOURNEY);

  /*
   * THE NINE PANES. ⛔ `count: null` on every one, which is a measurement rather than laziness:
   * each pane holds a CARD this screen renders from its own read, and the api's counts belong to
   * `file.tabs`, which addresses other routes. A figure taken from one and shown against the
   * other would be a count of a different list.
   */
  /*
   * MESSAGE 74 ROW 2 — the two PDPL panes, each gated on THE CODE ITS OWN ROUTE REQUIRES.
   *
   * ⛔ `consent.manage` is what `GET /consent-records` demands and `dsr.log` is what `GET /dsr`
   * demands — not a new code and not a looser one. A reader without the code never sees the tab,
   * which is decision 182 ruling 6: a tab the reader may not open never arrives. A reader WITH the
   * code was always entitled to these rows; they were three clicks and a filter away.
   */
  const canReadConsents = hasPermission(user, 'consent.manage');
  const canReadDsrs = hasPermission(user, 'dsr.log');
  /*
   * 🔴 WALK FINDING M19's FOUR, each on THE CODE ITS OWN LIST SCREEN ENFORCES — measured on
   * the controllers, not guessed: `/policies` on `policy.read`, `/claims` on `claim.read`,
   * `/invoices` on `client-accounting.read` (⚠️ there is NO `invoice.read`), and `/complaints`
   * on `complaint.log` (⚠️ there is no `complaint.read` either).
   *
   * ⛔ NO CODE IS MINTED AND NO ROLE IS GRANTED ANYTHING. A reader without the code never sees
   * the tab — decision 182 ruling 6 — and a reader with it was always entitled to these rows.
   */
  const canReadInsured = hasPermission(user, 'customer.360-view.read');
  const canReadDisability =
    customer?.customerType === 'INDIVIDUAL' &&
    hasPermission(user, 'customer.disability.manage');
  const canReadMandates = hasPermission(user, 'mandate.read');
  const canReadPolicies = hasPermission(user, 'policy.read');
  const canReadApplications = mayReadApplications(user);
  const canReadClaims = hasPermission(user, 'claim.read');
  const canReadInvoices = hasPermission(user, 'client-accounting.read');
  const canReadComplaints = hasPermission(user, 'complaint.log');
  /* ⚠️ ABOVE `paneTabs` AND THEREFORE ABOVE THE `!user` GUARD, which is safe by the helper's own
     signature: `hasPermission` takes `null | undefined` and answers false. The strip is computed
     before that guard, so a read placed with the others below it is a use-before-declaration —
     `tsc` said so by name. */

  /* The tabs in their five groups, each group's own tabs in the order they are listed here. */
  const groupedTabs = (tabs: { key: string; label: string; count: null }[]) =>
    tabs.map((tab) => ({ ...tab, group: t(PANE_GROUP[tab.key as PaneKey]) }));

  const paneTabs = groupedTabs([
    { key: 'identity', label: t('custIdentityTab'), count: null },
    ...(canReadInsured
      ? [{ key: 'insured', label: t('m3InsuredTab'), count: null }]
      : []),
    ...(canReadDisability
      ? [{ key: 'disability', label: t('m3DisabilityTab'), count: null }]
      : []),
    { key: 'documents', label: t('customerDocumentsHeading'), count: null },
    /*
     * ⚠️ CONDITIONALLY PRESENT, not conditionally DISABLED. `paneTabs` is the strip's whole source,
     * so a reader without the code gets a strip that never mentions the pane — rather than a tab
     * that is visible, pressable and answers with a refusal.
     *
     * ⛔ And `PANE_KEYS` still carries both keys unconditionally: it is the type, and a `?pane=`
     * arriving for a pane this reader cannot open falls back to `identity` through the check that
     * already exists. Making the KEY list conditional would make the type depend on the viewer.
     */
    ...(canReadConsents
      ? [{ key: 'consents', label: t('consHeading'), count: null }]
      : []),
    ...(canReadMandates
      ? [{ key: 'mandates', label: t('m4Tab'), count: null }]
      : []),
    ...(canReadDsrs
      ? [{ key: 'dsr', label: t('dsrHeading'), count: null }]
      : []),
    { key: 'kyc', label: t('m15PaneTab'), count: null },
    {
      key: 'assessment',
      label: t('customerNeedsAssessmentHeading'),
      count: null,
    },
    { key: 'survey', label: t('customerRiskSurveyHeading'), count: null },
    {
      key: 'program',
      label: t('customerInsuranceProgramHeading'),
      count: null,
    },
    /* ⚠️ `market`, NOT `opportunities`: `oppListHeading` used to name the RFQ — so a key called `opportunities` would have named this pane after
       something its own label does not say. Caught by a spec looking for a tab called
       «Opportunities» and finding none. */
    { key: 'market', label: t('oppListHeading'), count: null },
    /* Walk finding M19's four — CONDITIONALLY PRESENT, like the two PDPL panes above and for
       the same reason: a tab that is visible and answers with a refusal is worse than no tab. */
    ...(canReadApplications
      ? [{ key: 'applications', label: t('c1aTabForms'), count: null }]
      : []),
    ...(canReadPolicies
      ? [{ key: 'policies', label: t('navPolicies'), count: null }]
      : []),
    ...(canReadClaims
      ? [{ key: 'claims', label: t('navClaims'), count: null }]
      : []),
    ...(canReadInvoices
      ? [{ key: 'invoices', label: t('navInvoices'), count: null }]
      : []),
    ...(canReadComplaints
      ? [{ key: 'complaints', label: t('navComplaints'), count: null }]
      : []),
    { key: 'crosssell', label: t('customerCrossSellHeading'), count: null },
    { key: 'upsell', label: t('customerUpSellHeading'), count: null },
    { key: 'activity', label: t('customerCrmHeading'), count: null },
  ]);
  /* A pane this reader is not offered — an old link, a company, a code they do not hold — opens the
     file on its identity pane. It used to open the file on nothing at all. */
  const pane: PaneKey = paneTabs.some((tab) => tab.key === chosenPane)
    ? chosenPane
    : 'identity';

  if (isLoading || !user) return null;

  // Client-side hint only (same convention as CAN_CREATE_CUSTOMER_ROLES) —
  // the backend enforces needs-assessment.create / risk-profile.* on write
  // regardless.
  const canStartNeedsAssessment = hasPermission(
    user,
    'needs-assessment.create',
  );
  const canOpenRiskSurvey = hasPermission(user, 'risk-profile.create');
  const canOpenInsuranceProgram = hasPermission(user, 'program.read');
  const canOpenOpportunities = hasPermission(user, 'opportunity.read');
  const canOpenCrossSell = hasPermission(user, 'cross-sell.read');
  const canOpenUpSell = canOpenCrossSell;
  const canOpenCrm = hasPermission(user, 'customer.360-view.read');
  const canOpenBrokerMoves =
    hasPermission(user, 'broker-move.read') ||
    hasPermission(user, 'broker-move.manage');
  // Part 10.2. Revealing a national ID is its own permission as of the
  // office-scoped RBAC work — held by Compliance, not by everyone who can open
  // the file. Without this check the button renders for every reader and 403s on
  // click, which is the dead control the UX directive rules out.
  const canRevealNationalId = hasPermission(
    user,
    'customer.national-id.reveal',
  );

  return (
    <main style={pageStackStyle}>
      <Button
        variant="ghost"
        onClick={() => router.push('/customers')}
        style={customerBackButtonStyle}
        data-testid="customer-back"
      >
        {t('customerProfileBackButton')}
      </Button>

      {loadError ? <ErrorState title={loadError} /> : null}

      {customer ? (
        <>
          {/*
           * `RecordPage` — owner decision 195 ruling 1, and this screen's worklist note is her own
           * ask: «consents and DSRs become tabs here». ⟶ The NINE cards this page stacked are its
           * panes now, so 871 lines in one column became one pane at a time.
           *
           * ⛔ AND EIGHT OF THE NINE LABELS ARE THE CARDS' OWN TITLES, byte for byte. The ninth is
           * the identity card, which had NO title at all — `custIdentityTab` is registered in
           * `docs/arabic-written-by-engineer.md` §٢٣ with its provenance.
           *
           * ## ⚠️ AND HER «consents and DSRs» IS ONLY HALF ANSWERED, WHICH IS REPORTED
           *
           * Measured: this screen holds NO consents list and NO DSR block — only the capture
           * widget and the missing-consent warning. The api's own `file.tabs` carries a counted
           * `consents` tab whose href is `/consent?customerId=`, i.e. the register screen. So
           * «consents becomes a tab» already exists as a counted tab, and it is DEAD (nothing
           * reads `activeTab`). ⛔ Building a consents pane here would be a second path to rows
           * another screen gates, which is what decision 182 ruling 6 is about. The remedy is to
           * make the counted strip navigate; `docs/message-70-report.md` carries it.
           */}
          <RecordPage
            monogram={initialsFrom(customer.legalName)}
            name={<bdi>{customer.legalName}</bdi>}
            /* ⚠️ THE TYPE AND THE STATUS WERE ONE SENTENCE, `customerProfileTypeStatusLine`, and
               they are decision 182 ruling 4's own «two most important facts» — so the status is
               the head's BADGE and the type is its first fact. ⛔ The sentence is no longer
               rendered: two copies of the status in one viewport is decision 153 ruling 1, and
               `/company-record` made the same call for its licence. */
            status={{
              label: t(STATUS_LABEL_KEY[customer.status]),
              tone: customer.status === 'ACTIVE' ? 'success' : 'neutral',
            }}
            facts={[
              // Owner decision 240/8 — the number people read to each other.
              ...(customer.customerNumber === undefined
                ? []
                : [
                    {
                      label: t('m11sCustomerNumber'),
                      value: (
                        <span data-customer-number={customer.id}>
                          <Ltr>{String(customer.customerNumber)}</Ltr>
                        </span>
                      ),
                    },
                  ]),
              { label: null, value: t(TYPE_LABEL_KEY[customer.customerType]) },
              ...(file?.ownerName
                ? [
                    {
                      label: t('commonResponsibleEmployee'),
                      value: (
                        <bdi data-responsible-employee={file.ownerName}>
                          {file.ownerName}
                        </bdi>
                      ),
                    },
                  ]
                : []),
            ]}
            primaryAction={
              file ? (
                <NextStepButton
                  stage={file.nextStep}
                  onStart={(stage: JourneyStage) => {
                    /*
                     * ⚠️ THE NEXT STEP OPENS THE SCREEN THAT CREATES IT, with this customer
                     * pre-selected. ⛔ It does not CREATE anything: owner message 65 §5 asks for a
                     * button derived from the journey, and a one-press create on a record's file
                     * would be a write with no form behind it.
                     */
                    const start: Record<JourneyStage, string> = {
                      /*
                       * 🛔 OWNER DECISION 204 RULING 4 — THE LEAD STAGE IS NEVER THE NEXT
                       * STEP ON THIS SCREEN, so this entry is unreachable by construction: a
                       * customer either came from a lead (`done`) or was added directly
                       * (`skipped`), and neither is `current`. It is here because the map is TOTAL
                       * over the union, which is what made adding a stage a compile error in four
                       * files rather than four silent gaps.
                       *
                       * ⚠️ `/leads` AND NOT A LEAD'S OWN PAGE: there is no id to point at
                       * when there is no lead, and this map answers «where does the act that
                       * creates this stage happen».
                       */
                      lead: '/leads',
                      customer: `/customers/${customer.id}`,
                      needs_assessment: `/needs-assessments/new?customerId=${customer.id}`,
                      opportunity: `/opportunities?customerId=${customer.id}`,
                      rfq: `/rfqs/new?customerId=${customer.id}`,
                      /*
                       * 🔴 CORRECTED — THESE TWO POINTED AT SCREENS THAT DO NOT EXIST. There is no
                       * `/quotations` and no `/comparisons` under `apps/web/app/(app)/`: a quotation
                       * is read inside `/opportunities/[id]`'s own `QuotationsSection` and a
                       * comparison inside its `ComparisonSection`. ⚠️ Pressing «الخطوة التالية» for
                       * either stage gave the reader Next's 404, which reads as a MISSING RECORD
                       * rather than a missing screen — so it was never reported as a bug in the
                       * button. `scripts/measurements/api-hrefs-resolve.py` covers this file now.
                       */
                      quotations: `/opportunities?customerId=${customer.id}`,
                      comparison: `/opportunities?customerId=${customer.id}`,
                      recommendation: `/opportunities?customerId=${customer.id}`,
                      decision: `/opportunities?customerId=${customer.id}`,
                      /*
                       * 🔴 WALK FINDING M19's THREE — the chain's new tail.
                       *
                       * This map answers «where does the act that creates this stage happen».
                       * ⚠️ A RENEWAL CASE OPENS BY ITSELF (`/renewal-cases` says so in its own
                       * shipped sentence), so the honest destination is the screen where a reader
                       * can run the sweep — ⛔ not a create form that does not exist.
                       */
                      policy: `/policies?customerId=${customer.id}`,
                      claim: `/claims?customerId=${customer.id}`,
                      renewal: '/renewal-cases',
                    };
                    router.push(start[stage]);
                  }}
                />
              ) : null
            }
            /*
              EVERYTHING ELSE THE READER MAY DO. Owner decision 41's state-history link, and
              «نقل العميل» — owner decisions 185 and 187 — which renders NOTHING without
              `customer.owner.transfer`.

              ⚠️ `load()` is what the transfer calls on success, not a local state write: it
              changes `ownerUserId`, and the NAME in the head comes from the FILE read
              (`RecordFile.ownerName`), so patching one field would leave the head naming the old
              officer until the next navigation. ⟶ `reloadFile()` is called too.
            */
            moreActions={
              <>
                <WorkflowHistoryLink
                  entityType="Customer"
                  entityId={customer.id}
                />
                {hasPermission(user, 'customer-statement.prepare') ? (
                  <Button
                    variant="secondary"
                    onClick={() =>
                      router.push(`/customer-statements?customer=${customer.id}`)
                    }
                    data-testid="customer-statements-open"
                  >
                    {t('m17StFileCard')}
                  </Button>
                ) : null}
                {/*
                  ⛔ STILL BEHIND THE FILE READ, which is where it was: the control names the
                  CURRENT owner, and `RecordFile.ownerName` is the only place that name comes
                  from. Loosening it to `file?.ownerName` would offer a transfer dialogue naming
                  nobody on exactly the load this screen could not complete — and `tsc` is what
                  asked the question, by refusing `file.ownerName` outside the old guard.
                */}
                {file ? (
                  <TransferOwnerAction
                    kind="CUSTOMER"
                    recordId={customer.id}
                    canTransfer={hasPermission(user, 'customer.owner.transfer')}
                    currentOwnerName={file.ownerName}
                    currentOwnerUserId={customer.ownerUserId}
                    onTransferred={() => {
                      void load();
                      void reloadFile();
                    }}
                  />
                ) : null}
              </>
            }
            journey={journeySteps}
            journeyLabels={{
              pathLabel: t('commonNextStep'),
              stageStates: {
                done: t('commonStageDone'),
                current: t('commonStageCurrent'),
                todo: t('commonStageTodo'),
              },
            }}
            /*
              THE WHOLE RECORD'S BANNERS, above the strip so they are on screen whichever pane is
              open — see `RecordPage.alerts`' own header. ⛔ Inside the identity pane they would
              be a PDPL warning a reader only meets if they happen to be on the first tab.
            */
            alerts={
              <>
                {/* DEFECT 1 of `docs/kyc-path.md`. Directly under the customer's own status because the two
              are halves of one fact: `PENDING_KYC` says the customer is not active, and the stage says
              why. A reader seeing the first and not the second is the state the defect describes —
              including the officer who has just pressed "submit for review" and is sent here. */}
                {canReadKyc ? (
                  <KycStage
                    customer={customer}
                    kyc={kyc}
                    rejections={kycRejections}
                    onChanged={() => setKycReads((n) => n + 1)}
                  />
                ) : null}

                {/*
            🔴 OWNER DECISION 167/8 — AN ACTIVE CUSTOMER WITH NO ONBOARDING CONSENT, WARNED ON THE
            FILE. «مسموح بتنبيه أصفر على الملف · للمستشار», and her sentence is decision 179 row ٤.

            ⛔ IT WARNS AND BLOCKS NOTHING. Every control on this file stays exactly as it was: her
            standing answer wherever the legal reading is in doubt is a yellow warning with the
            question referred to the adviser, and a block would stop an office working a file it is
            already contractually inside.

            ⛔ AND IT IS PLACED ABOVE THE CONSENT CONTROL RATHER THAN AT THE TOP OF THE PAGE, which
            is the one placement decision here: the thing to do about it is directly beneath it. A
            banner at the head of the file would name a problem and leave the reader to find the
            control, which on a file of fifteen rows is a scroll.

            ⚠️ `role="alert"` and NOT colour alone (decision 176 ruling 2's rule) — the words say
            what is missing, and the `borderInlineStart` bar is a SHAPE.

            ⚠️ MEASURED ON DEV: 697 ACTIVE customers, 0 with a granted KYC_AML consent. This fires
            on every active file in the demo, which is it working rather than it being noisy.
          */}
                {onboardingConsentWarningApplies({
                  status: customer.status,
                  hasOnboardingConsent: customer.hasOnboardingConsent,
                }) ? (
                  <p
                    data-testid="customer-no-onboarding-consent"
                    role="alert"
                    style={customerConsentWarningStyle}
                  >
                    {t('customerNoOnboardingConsentWarning')}
                  </p>
                ) : null}

                {/*
            THE RECORD FILE'S FRAME — owner decisions 182 and 183.

            ⚠️ ABOVE the consent widget and BELOW the heading, which is where 182 ruling 4 puts it:
            «رأس (الاسم، الحالة، أهم معلومتين) · شريط الرحلة … · تبويبات». The consent capture is a
            CONTROL on this record rather than part of its identity, so it stays where it was.
          */}
              </>
            }
            tabs={paneTabs}
            activeTab={pane}
            onSelectTab={(key) => setPane(key as PaneKey)}
            tabStripLabel={customer.legalName}
            tabGroupsLabel={t('m7GroupsLabel')}
          >
            {pane === 'identity' ? (
              <div data-testid="customer-pane-identity" style={identityPaneStyle}>
                {/* THE RECORD'S OWN FACTS. A plain `Card` and deliberately no title: the block
              is identified by what is in it, and inventing a heading here would be an
              Arabic word nobody chose. It had no surface at all until this pass — two
              cards above it, a stretch of bare page, then cards again. */}
                <Card>
                  <div style={profileGridStyle}>
                    {/* INDIVIDUAL ONLY — a company has no national ID, and this field was
                rendered for one anyway. The owner's walk: «لما سجلت عميل ك شركة،
                الرقم الوطني بطلعله – شرطة لأني ما ضفته، فش اله حقل تعبئة بعملية
                التسجيل» — she read the dash as a field she had failed to fill,
                which is the only reasonable reading of a labelled empty row. */}
                    {customer.customerType === 'INDIVIDUAL' ? (
                      <>
                        <ProfileField
                          label={t('customerFieldNationalId')}
                          value={customer.nationalId}
                          fieldKey="nationalId"
                          revealed={revealed.nationalId}
                          onReveal={
                            customer.nationalId && canRevealNationalId
                              ? () => setRevealTarget('nationalId')
                              : undefined
                          }
                          revealLabel={t('customerProfileFieldReveal')}
                        >
                          {revealPanelFor('nationalId')}
                        </ProfileField>
                        {/* THE TWO SCREENING DISCRIMINATORS, rendered for the first time.
                    `Customer.dateOfBirth` and `.nationality` have been on the wire
                    and in the web's own type since the columns shipped, and no
                    screen read either — so the two facts that separate a true
                    sanctions match from a coincidence of names were invisible to
                    the person reviewing the match. Stored in the CLEAR by decision
                    (see the column's own comment), so no reveal control. */}
                        {/* 🔴 CONTENTS §ج ROW ٢٠ — THESE TWO PRINTED THE RAW STORED VALUES.
                    The date read «1986-01-22T00:00:00.000Z», a full ISO instant on a customer
                    file, and the nationality read «JO».

                    The date goes through `formatDate` (decision 156 ruling 1), which is the one
                    date shape on every screen. ⛔ NOT `.slice(0, 10)`: that prints the UTC day
                    and shows YESTERDAY in Amman's small hours (message 50 §17) — though a date
                    of birth is a CALENDAR DATE carried at UTC midnight, so the two agree here;
                    the formatter is used because it is the one home, not because this row is the
                    risky one. */}
                        <ProfileField
                          label={t('customerFieldDateOfBirth')}
                          value={
                            customer.dateOfBirth
                              ? formatDate(customer.dateOfBirth, language)
                              : null
                          }
                          revealLabel={t('customerProfileFieldReveal')}
                        />
                        {customer.passportNumber ||
                        asksForPassport(customer.nationality) ? (
                          <ProfileField
                            label={t('m3PassportNumber')}
                            value={customer.passportNumber}
                            fieldKey="passportNumber"
                            revealed={revealed.passportNumber}
                            onReveal={
                              customer.passportNumber && canRevealNationalId
                                ? () => setRevealTarget('passportNumber')
                                : undefined
                            }
                            revealLabel={t('customerProfileFieldReveal')}
                          >
                            {revealPanelFor('passportNumber')}
                          </ProfileField>
                        ) : null}
                        <ProfileField
                          label={t('m3PlaceOfBirth')}
                          value={customer.placeOfBirth}
                          revealLabel={t('customerProfileFieldReveal')}
                        />
                        <ProfileField
                          label={t('m3CurrentAddress')}
                          value={customer.currentAddress}
                          revealLabel={t('customerProfileFieldReveal')}
                        />
                        <ProfileField
                          label={t('m3PermanentAddress')}
                          value={customer.permanentAddress}
                          revealLabel={t('customerProfileFieldReveal')}
                        />
                      </>
                    ) : null}
                    {/* Both kinds have a nationality and a country (owner decision 213/1). The name is the
                    api's; the stored code is shown only where the countries table has no row for it. */}
                    <ProfileField
                      label={t('impFieldNationality')}
                      value={
                        language === 'AR' && customer.nationalityNameAr
                          ? customer.nationalityNameAr
                          : customer.nationality
                      }
                      revealLabel={t('customerProfileFieldReveal')}
                    />
                    <ProfileField
                      label={t('m3Country')}
                      value={
                        language === 'AR' && customer.countryNameAr
                          ? customer.countryNameAr
                          : customer.country
                      }
                      revealLabel={t('customerProfileFieldReveal')}
                    />
                    <ProfileField
                      label={t('m3RelationshipPurpose')}
                      value={customer.relationshipPurpose}
                      revealLabel={t('customerProfileFieldReveal')}
                    />
                    <ProfileField
                      label={t('customerFieldContactPhone')}
                      value={customer.contactPhone}
                      fieldKey="contactPhone"
                      revealed={revealed.contactPhone}
                      onReveal={() => setRevealTarget('contactPhone')}
                      revealLabel={t('customerProfileFieldReveal')}
                    >
                      {revealPanelFor('contactPhone')}
                    </ProfileField>
                    <ProfileField
                      label={t('customerFieldContactEmail')}
                      value={customer.contactEmail}
                      fieldKey="contactEmail"
                      revealed={revealed.contactEmail}
                      onReveal={() => setRevealTarget('contactEmail')}
                      revealLabel={t('customerProfileFieldReveal')}
                    >
                      {revealPanelFor('contactEmail')}
                    </ProfileField>
                    {/* CORPORATE ONLY. These three were rendered on an INDIVIDUAL's page as
                three empty rows, and they are the very three the brief believed had
                no form field: «سجلت عميل ك فرد وهيك طلعلي زي – عند هذول الحقول لأني
                ما ضفتهم لأنه فش الهم حقول من البداية». They DO have form fields — on
                the corporate branch of the wizard, which the company she registered
                the same day used successfully. What was wrong was showing them to a
                natural person, who can never have any of them. */}
                    {customer.customerType === 'CORPORATE' ? (
                      <>
                        <ProfileField
                          label={t('customerFieldRegistrationNumber')}
                          value={customer.registrationNumber}
                          revealLabel={t('customerProfileFieldReveal')}
                        />
                        <ProfileField
                          label={t('customerFieldRegisteredAddress')}
                          value={customer.registeredAddress}
                          revealLabel={t('customerProfileFieldReveal')}
                        />
                        <ProfileField
                          label={t('customerFieldNatureOfBusiness')}
                          value={customer.natureOfBusiness}
                          revealLabel={t('customerProfileFieldReveal')}
                        />
                        <ProfileField
                          label={t('m3LegalForm')}
                          value={customer.legalFormNameAr}
                          revealLabel={t('customerProfileFieldReveal')}
                        />
                        <ProfileField
                          label={t('m3CapitalAmount')}
                          value={
                            customer.capitalAmount
                              ? formatMoney(customer.capitalAmount, language)
                              : null
                          }
                          revealLabel={t('customerProfileFieldReveal')}
                        />
                        <ProfileField
                          label={t('m3RegistrationDate')}
                          value={
                            customer.registrationDate
                              ? formatDate(customer.registrationDate, language)
                              : null
                          }
                          revealLabel={t('customerProfileFieldReveal')}
                        />
                        <ProfileField
                          label={t('m3EstablishmentNumber')}
                          value={customer.establishmentNationalNumber}
                          revealLabel={t('customerProfileFieldReveal')}
                        />
                        <ProfileField
                          label={t('m3SeniorManagement')}
                          value={
                            customer.seniorManagementNames?.length
                              ? customer.seniorManagementNames.join(
                                  t('m3ListSeparator'),
                                )
                              : null
                          }
                          revealLabel={t('customerProfileFieldReveal')}
                        />
                      </>
                    ) : null}
                    {/* Contents §ج row ٢٠ — this printed the stored token «AR». ⛔ No new word: both
                labels are the ENDONYMS already on the header's language switch. */}
                    <ProfileField
                      label={t('customerFieldLanguagePreference')}
                      value={t(
                        ENUM_LABEL.LanguagePreference[
                          customer.languagePreference
                        ],
                      )}
                      revealLabel={t('customerProfileFieldReveal')}
                    />
                    {customer.customerType === 'INDIVIDUAL' ? (
                      <>
                        <ProfileField
                          label={t('customerFieldGivenName')}
                          value={customer.givenName}
                          revealLabel={t('customerProfileFieldReveal')}
                        />
                        <ProfileField
                          label={t('customerFieldFatherName')}
                          value={customer.fatherName}
                          revealLabel={t('customerProfileFieldReveal')}
                        />
                        <ProfileField
                          label={t('customerFieldGrandfatherName')}
                          value={customer.grandfatherName}
                          revealLabel={t('customerProfileFieldReveal')}
                        />
                        <ProfileField
                          label={t('customerFieldFamilyName')}
                          value={customer.familyName}
                          revealLabel={t('customerProfileFieldReveal')}
                        />
                      </>
                    ) : null}
                  </div>
                </Card>

                <CustomerFileCompleteness customer={customer} onSaved={load} />

                {/* Correcting the three contact fields. Placed directly under the profile
                 * it edits, and it reloads through the same `load` the page already uses,
                 * because a correction changes the MASKED values shown above. */}
                <div>
                  <CustomerContactCorrection
                    customerId={customer.id}
                    onCorrected={load}
                  />
                </div>

                {/* Correcting the two SCREENING DISCRIMINATORS — the owner's narrow strike of her own
                 * 2026-09-28 deferral (2026-10-28). A sibling control rather than two more fields on
                 * the form above: the reason is mandatory, the fields are INDIVIDUAL-only, and saving
                 * re-screens. It renders nothing at all on a corporate customer, which is why the
                 * type is passed rather than the condition being written here — the component owns
                 * that decision, and a second copy of it is a second answer. */}
                <div style={paneActionsStyle}>
                  <CustomerIdentifierCorrection
                    customerId={customer.id}
                    customerType={customer.customerType}
                    onCorrected={load}
                  />
                </div>

                {customer.customerType === 'CORPORATE' ? (
                  <Card title={t('customerUbosHeading')}>
                    {ubos.length === 0 ? (
                      <>
                        <EmptyState title={t('customerUbosNone')} />
                        {/* Module 12 leftovers (decision 234/2) — no owner: the KYC file is
                            not approved until one is recorded or the reason is written here. */}
                        <NoBeneficialOwnerReason
                          customer={customer}
                          onSaved={load}
                        />
                      </>
                    ) : null}
                    {ubos.map((u) => (
                      <div key={u.id} style={repeatableRowStyle}>
                        <strong>
                          <bdi>{u.fullName}</bdi>
                        </strong>
                        {u.ownershipPercent ? (
                          <span> — {u.ownershipPercent}%</span>
                        ) : null}
                        {u.isPep ? <span> — {t('customerUboPep')}</span> : null}
                        <div>
                          {[
                            u.nationalityNameAr ?? u.nationality,
                            u.passportNumber ?? u.nationalId,
                            u.address,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                        <OwnerDetailsButton
                          customerId={customer.id}
                          ubo={u}
                          onSaved={load}
                        />
                      </div>
                    ))}
                  </Card>
                ) : null}

                {/*
                THE API'S COUNTED LINKS — owner decision 182 ruling 4's
                «تبويبات بأعداد تعرض السجلات نفسها», kept EXACTLY as they shipped, hooks and all.
                ⛔ They are not the pane strip above: every one addresses another route
                (`/opportunities?customerId=`, `/consent?customerId=`), each gated per permission
                by the api, where the strip switches panes of THIS record.

                ✅ AND THEY WORK NOW — owner decision 197 ruling 1. They were DEAD (measured
                2026-12-12: nothing read `activeTab`, so pressing one recoloured a button), which
                is walk §3 finding 3 on the first screen of the demo: «لما اضغط عليها ما بصير شي».

                SIX OF THE SEVEN ADDRESS ANOTHER ROUTE and are LINKS now, including the `consents`
                tab — which is the half of her «consents and DSRs become tabs here» that can be
                answered without building a second, ungated path to rows `/consent` gates
                (decision 182 ruling 6). The SEVENTH, `activity`, is the one whose href is this
                page, and it opens this record's own activity pane.
              */}
                {file ? (
                  <CountedTabs
                    tabs={file.tabs}
                    active={activeTab}
                    currentPath={`/customers/${customer.id}`}
                    label={customer.legalName}
                    onSelect={(kind) => {
                      setActiveTab(kind);
                      /*
                       * ⚠️ THE MAP IS EXPLICIT AND NOT A CAST. A `FileTabKind` and a `PaneKey`
                       * are two vocabularies that happen to share the word «activity», and
                       * casting one to the other would silently open nothing the day a tab is
                       * added whose kind is not a pane here.
                       */
                      if (kind === 'activity') setPane('activity');
                    }}
                  />
                ) : null}
                <ConsentCaptureWidget
                  customerId={customer.id}
                  formAddress={`/customers/${customer.id}?pane=identity`}
                  purpose="KYC_AML"
                  label={t('customerConsentLabel')}
                />
                <PrivacyNoticeDisplay
                  touchpoint="onboarding_kyc"
                  canRead={hasPermission(user, 'privacy-notice.read')}
                />
              </div>
            ) : null}

            {pane === 'insured' && canReadInsured ? (
              <InsuredPersonsPane
                customerId={customer.id}
                canAdd={hasPermission(user, 'customer.update')}
              />
            ) : null}

            {pane === 'disability' && canReadDisability ? (
              <DisabilityPane customerId={customer.id} />
            ) : null}

            {/* The bell opens this file for a paper left behind: the pane it was chosen in comes forward. */}
            <OpenForUnsavedPaper
              onArrive={(address) => setPane(paneIn(address) ?? 'documents')}
            />
            {pane === 'documents' ? (
              <CustomerPapersPane
                customerId={customer.id}
                documents={documents}
                canAdd={hasPermission(user, 'kyc.capture')}
                canReveal={canRevealNationalId}
                onAdded={async () =>
                  setDocuments(await listCustomerDocuments(customer.id))
                }
              />
            ) : null}

            {/*
              ═══════════════════════════════════════════════════════════════════════════════════
              MESSAGE 74 ROW 2 — «consents and DSRs live as tabs in the customer file».

              ⚠️ EACH IS GUARDED BY ITS OWN CODE AS WELL AS BY `pane`, which is not belt-and-braces:
              `pane` is client state and `?pane=consents` from an old link is a value a reader
              without `consent.manage` can type. The TAB's absence hides the door; this is the lock.
            */}
            {pane === 'consents' && canReadConsents ? (
              <CustomerConsentsPane
                customerId={customer.id}
                canManage={canReadConsents}
              />
            ) : null}

            {pane === 'mandates' && canReadMandates ? (
              <MandatePane customerId={customer.id} />
            ) : null}

            {pane === 'dsr' && canReadDsrs ? (
              <CustomerDsrPane customerId={customer.id} />
            ) : null}

            {/*
              MODULE 15 parts 0–2. The pane is offered to every reader of the file: the card
              about the customer's own answer is read on `customer.360-view.read`, and the two
              cards that need a KYC code say so in Arabic to a reader who lacks one.
            */}
            {pane === 'kyc' ? (
              <CustomerKycAmlPane
                customerId={customer.id}
                kyc={kyc}
                canReadKyc={canReadKyc}
              />
            ) : null}

            {pane === 'assessment' ? (
              <div data-testid="customer-pane-assessment">
                <Card title={t('customerNeedsAssessmentHeading')}>
                  {/*
              ⛔ THE INTRO PARAGRAPH IS GONE — owner message 65 §5: *«The cards' intro paragraphs
              that only described another screen go; ratified headings stay.»*

              This card was a sentence plus a button to a filtered list somewhere else, and the
              COUNTED TAB above now carries what the sentence was standing in for. ⚠️ The key stays
              in the dictionary unrendered, which is the `oppListCustomerLabel` precedent: her
              Arabic is not deleted because a layout changed, and a test that pins a sliced span
              would otherwise hold a retyped copy of it.

              ⚠️ AND THE HEADING STAYS, which is the other half of her sentence.
            */}
                  {canStartNeedsAssessment ? (
                    <Button
                      onClick={() =>
                        router.push(
                          `/needs-assessments/new?customerId=${customer.id}`,
                        )
                      }
                    >
                      {t('customerNeedsAssessmentStartButton')}
                    </Button>
                  ) : (
                    <p style={cardIntroStyle}>
                      {permissionRefusal(
                        t,
                        'customerNeedsAssessmentRefusalAct',
                        'needs-assessment.create',
                      )}
                    </p>
                  )}
                </Card>
              </div>
            ) : null}
            {pane === 'survey' ? (
              <div data-testid="customer-pane-survey">
                <Card title={t('customerRiskSurveyHeading')}>
                  <p style={cardIntroStyle}>{t('customerRiskSurveyIntro')}</p>
                  {canOpenRiskSurvey ? (
                    <Button
                      onClick={() =>
                        router.push(`/risk-profiles?customerId=${customer.id}`)
                      }
                    >
                      {t('customerRiskSurveyOpenButton')}
                    </Button>
                  ) : (
                    <p style={cardIntroStyle}>
                      {permissionRefusal(
                        t,
                        'customerRiskSurveyRefusalAct',
                        'risk-profile.read',
                      )}
                    </p>
                  )}
                </Card>
              </div>
            ) : null}
            {pane === 'program' ? (
              <div data-testid="customer-pane-program">
                <Card title={t('customerInsuranceProgramHeading')}>
                  <p style={cardIntroStyle}>
                    {t('customerInsuranceProgramIntro')}
                  </p>
                  {canOpenInsuranceProgram ? (
                    <Button
                      onClick={() =>
                        router.push(
                          `/insurance-programs?customerId=${customer.id}`,
                        )
                      }
                    >
                      {t('customerInsuranceProgramOpenButton')}
                    </Button>
                  ) : (
                    <p style={cardIntroStyle}>
                      {permissionRefusal(
                        t,
                        'customerInsuranceProgramRefusalAct',
                        'program.read',
                      )}
                    </p>
                  )}
                </Card>
              </div>
            ) : null}
            {pane === 'market' ? (
              <div data-testid="customer-pane-market">
                {/*
            🔴 §P2 — THE SEVENTH CONTROL, AND ITS ABSENCE IS WHAT THE WALK FOUND.

            Six controls stood here and not this one, so a customer's own OPPORTUNITIES — the
            thing the placement path runs on — were reachable only by typing a URL.

            ⛔ EVERY STRING IS ALREADY SHIPPING AND NOTHING IS COMPOSED. The heading and the
            paragraph are the DESTINATION's own (`oppListHeading`, `oppListIntro`) and the
            refusal names the act in its own shipped words (`oppListRefusalAct`).

            🔴 THE BUTTON'S WORD WAS AN EMPTY CELL AND IS NOW HERS — OWNER DECISION 152 §١.
            It shipped as the bare «عرض» that `/employees` uses to open a row, because decision
            125 forbids joining two shipped words into a third and «عرض الفرص» would have been
            exactly that. It was REPORTED rather than invented, and she ratified the join: the
            label is `oppListOpenButton`, sliced from her paper by
            `lib/i18n/decision-152.strings.test.ts` and never retyped.

            Gated on `opportunity.read` — measured on the seeded fixture: the manager, the
            executive, the placement officer and the sales officer hold it. ⛔ No role was
            granted anything to make this appear.
          */}
                <Card title={t('oppListHeading')}>
                  {/*
              ⛔ THE INTRO PARAGRAPH IS GONE — owner message 65 §5: *«The cards' intro paragraphs
              that only described another screen go; ratified headings stay.»*

              This card was a sentence plus a button to a filtered list somewhere else, and the
              COUNTED TAB above now carries what the sentence was standing in for. ⚠️ The key stays
              in the dictionary unrendered, which is the `oppListCustomerLabel` precedent: her
              Arabic is not deleted because a layout changed, and a test that pins a sliced span
              would otherwise hold a retyped copy of it.

              ⚠️ AND THE HEADING STAYS, which is the other half of her sentence.
            */}
                  {canOpenOpportunities ? (
                    <Button
                      onClick={() =>
                        router.push(`/opportunities?customerId=${customer.id}`)
                      }
                    >
                      {t('oppListOpenButton')}
                    </Button>
                  ) : (
                    <p style={cardIntroStyle}>
                      {permissionRefusal(
                        t,
                        'oppListRefusalAct',
                        'opportunity.read',
                      )}
                    </p>
                  )}
                </Card>
              </div>
            ) : null}
            {/*
              🔴 WALK FINDING M19 — THE RECORDS THEMSELVES, not a button to a list elsewhere.
              ⚠️ EACH IS GUARDED BY ITS OWN CODE AS WELL AS BY `pane`: `pane` is client state and
              `?pane=claims` is a value a reader without `claim.read` can type. The tab's absence
              hides the door; this is the lock.
            */}
            {pane === 'policies' && canReadPolicies ? (
              <CustomerPoliciesPane customerId={customer.id} />
            ) : null}

            {pane === 'applications' && canReadApplications ? (
              <CustomerApplicationsPane customer={customer} />
            ) : null}

            {pane === 'claims' && canReadClaims ? (
              <CustomerClaimsPane customerId={customer.id} />
            ) : null}

            {pane === 'invoices' && canReadInvoices ? (
              <CustomerInvoicesPane customerId={customer.id} />
            ) : null}

            {pane === 'complaints' && canReadComplaints ? (
              <CustomerComplaintsPane customerId={customer.id} />
            ) : null}

            {pane === 'crosssell' ? (
              <div data-testid="customer-pane-crosssell">
                <Card title={t('customerCrossSellHeading')}>
                  <p style={cardIntroStyle}>{t('customerCrossSellIntro')}</p>
                  {canOpenCrossSell ? (
                    <Button
                      onClick={() =>
                        router.push(`/cross-sell?customerId=${customer.id}`)
                      }
                    >
                      {t('customerCrossSellOpenButton')}
                    </Button>
                  ) : (
                    <p style={cardIntroStyle}>
                      {permissionRefusal(
                        t,
                        'customerCrossSellRefusalAct',
                        'cross-sell.read',
                      )}
                    </p>
                  )}
                </Card>
              </div>
            ) : null}
            {pane === 'upsell' ? (
              <div data-testid="customer-pane-upsell">
                <Card title={t('customerUpSellHeading')}>
                  <p style={cardIntroStyle}>{t('customerUpSellIntro')}</p>
                  {canOpenUpSell ? (
                    <Button
                      onClick={() =>
                        router.push(`/up-sell?customerId=${customer.id}`)
                      }
                    >
                      {t('customerUpSellOpenButton')}
                    </Button>
                  ) : (
                    <p style={cardIntroStyle}>
                      {permissionRefusal(
                        t,
                        'customerUpSellRefusalAct',
                        'up-sell.read',
                      )}
                    </p>
                  )}
                </Card>
              </div>
            ) : null}
            {pane === 'activity' ? (
              <div data-testid="customer-pane-activity">
                <Card title={t('customerCrmHeading')}>
                  <p style={cardIntroStyle}>{t('customerCrmIntro')}</p>
                  {canOpenCrm ? (
                    <Button
                      onClick={() =>
                        router.push(`/crm?customerId=${customer.id}`)
                      }
                    >
                      {t('customerCrmOpenButton')}
                    </Button>
                  ) : (
                    <p style={cardIntroStyle}>
                      {permissionRefusal(
                        t,
                        'customerCrmRefusalAct',
                        'customer.360-view.read',
                      )}
                    </p>
                  )}
                </Card>
                {/*
                  MODULE 13 — the customer's relationship with brokers: his arrival from another
                  broker, the policies he still holds through one, his leaving, and the
                  appointment letter. ⛔ Shown only to a holder of one of its two codes: a reader
                  without them is not offered a card whose only button he cannot use.
                */}
                {canOpenBrokerMoves ? (
                  <Card title={t('m13FileCardHeading')}>
                    <p style={cardIntroStyle}>{t('m13FileCardIntro')}</p>
                    <Button
                      data-testid="customer-broker-moves"
                      onClick={() =>
                        router.push(`/broker-moves?customerId=${customer.id}`)
                      }
                    >
                      {t('m13FileCardOpen')}
                    </Button>
                  </Card>
                ) : null}
              </div>
            ) : null}
          </RecordPage>
        </>
      ) : null}
    </main>
  );
}
