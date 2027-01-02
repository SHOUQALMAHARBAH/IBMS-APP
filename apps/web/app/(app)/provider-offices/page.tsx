'use client';

import { AffectedByStanding } from '../../../components/admin/AffectedByStanding';
import { LtrOr } from '../../../components/ui/Ltr';
import { ltrIsolate } from '../../../lib/i18n/bidi';
import {
  ActForm,
  ErrorState,
  Form,
  /* 🔴 WALK FINDING O7, ن١ half — the standing form opened below the table, out of view. */
  SidePanel,
  /* 🔴 WALK FINDING O7, ن٢ half — owner decision 164 ruling 1's confirmation, adopted here. */
  Toast,
} from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { ListPage } from '../../../components/templates';
import { PIPELINE_ALL_OPEN } from '../../../components/ui/Pipeline';
import { useLanguage } from '../../../lib/i18n/language-context';
import type { Language, TranslationKey } from '../../../lib/i18n/translations';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { errorStyle } from '../../../components/auth/auth-form.styles';
import {
  getDeclaredActPlatformTotal,
  listProviderOffices,
  type DeclaredActPlatformTotal,
  type OrganizationStatus,
  type ProviderOfficeState,
} from '../../../lib/compliance-risk/provider-offices-api';
import { formatDate, formatNumber } from '../../../lib/i18n/format';
import { legalDisplayName } from '../../../lib/i18n/names';
import { providerAggregateHeadingStyle } from '../../../components/compliance/legal-values.styles';
import {
  inviteOrganizationAdministrator,
  invitePermissionFor,
  type InvitableOrganizationType,
} from '../../../lib/provider/administrator-invitation-api';
import {
  ORGANIZATION_STANDING_REASON_MIN_LENGTH,
  setOrganizationStanding,
} from '../../../lib/provider/administrator-invitation-api';
import { actionErrorText } from '../../../lib/i18n/action-error';

/**
 * MODULE 0 ITEM (j) — THE PROVIDER DASHBOARD.
 *
 * Every brokerage office on the platform and its state: licence, expiry, whether that licence still
 * lets it place business, how many licensed branches carry no business, user counts, and when the
 * office was last used.
 *
 * ## It says out loud that it crosses offices
 *
 * The banner is not decoration. Every other screen in this product shows the reader's OWN office,
 * and a table that looks like the others but contains competitors' data is the kind of thing
 * somebody screenshots into an email. So the screen states what it is before the first row.
 *
 * ## The standing is the licence screen's own, and `null` is a state
 *
 * `standing` is the SIX-VALUE derivation `/regulatory-compliance` prints and the issuance gate
 * enforces — it replaced an `isCurrentlyLapsed` boolean whose negation this screen printed as
 * «ساري» for four different renewal states. See the standing cell below.
 *
 * `standing` is `null` when the organization holds NO licence term, and that is not the same as
 * lapsed: item (c) made absence BLOCK new business under art. 21/a/9, and an office with nothing on
 * record is further from compliant than one whose licence merely ran out. A screen that collapsed
 * them would tell a provider a licence lapsed when none was ever recorded.
 *
 * ## BATCH 5 — IT CARRIES REGISTERED INSURANCE COMPANIES NOW, AND THAT NEEDED A FOURTH STATE
 *
 * The view's filter widened from `BROKERAGE_OFFICE` to the two registered types, so that item (و)'s
 * invite control could live on the organization row for both. An insurance company has no broker
 * licence BY NATURE, and the mapper turns that into `standing === null` — which for an
 * office means "no term on record" and blocks new business under art. 21/a/9.
 *
 * Rendered unbranched, this screen would report a registered insurance company as being in
 * regulatory default. That is the SAME false finding the `BROKERAGE_OFFICE` filter was added to
 * prevent, moved one type over. So the licence cells branch on `organizationType`, which the view
 * already carries, and `provider-offices.spec.ts` asserts both halves: a company row carries no
 * licence notice, and an office with no term still does.
 *
 * ## ITEM (و) — THE WAY IN
 *
 * The invite routes were correct, gated and proven over HTTP for two batches, and NOTHING IN THE WEB
 * APP CALLED EITHER. Measured on dev: three organizations held zero users and the only way to know
 * was to query the database. So the row now SAYS whether an organization has an account, and offers
 * the invitation where it does not.
 *
 * It is a control on the row rather than a destination, because it acts on one organization the
 * reader is already looking at — unlike `/provider-register-office`, which creates a tenant.
 *
 * NO PERMISSION CODE WAS ADDED. Each type's existing code gates its own route, both are
 * `scope: PLATFORM`, and MEASURED on dev each is held by `PLATFORM_OPERATOR` in the `provider`
 * organization and by no other role in any organization. The control is shown per row against the
 * code for THAT row's type, so a reader who could invite an office but not a company sees exactly
 * the rows they can act on.
 */

const cell: CSSProperties = {
  /* `--line` is defined nowhere — these cells had no borders. A cell-level rule is
   * `--border-subtle` by this repo's own convention. */
  border: '1px solid var(--border-subtle)',
  padding: '0.4rem 0.6rem',
  textAlign: 'start',
  verticalAlign: 'top',
};

const bannerStyle: CSSProperties = {
  /* a banner outline — `--border-default`, like a panel */
  border: '1px solid var(--border-default)',
  padding: '0.6rem 0.8rem',
  marginBottom: '1rem',
};

const warningStyle: CSSProperties = {
  /* a warning outline — `--border-default`, like a panel */
  border: '1px solid var(--border-default)',
  padding: '0.4rem 0.6rem',
};

/**
 * 🔴 THE FULL WALK §A ITEM 10 / DECISION 167/17 — ONE WORD PER STANDING, AND THE MAP IS TOTAL.
 *
 * `satisfies Record<..., TranslationKey>` over the api's own union, so a seventh standing is a TYPE
 * ERROR here rather than a BLANK CELL on a cross-office dashboard. That is decision 148's lesson
 * exactly: `ENUM_LABEL.DocumentCategory` carried 13 keys for 16 members, `translate()` returned
 * `undefined` and React rendered nothing — and the comment beside it claimed the compiler was
 * checking coverage when `satisfies Labels<string>` proves nothing of the kind.
 *
 * ⛔ THREE OF THE SIX REUSE THIS SCREEN'S EXISTING KEYS and three are new ones carrying the
 * licence screen's own text, sliced from it. Not one new word — see the header on the new keys in
 * `translations/compliance-risk.ts`.
 *
 * ⚠️ SUSPENDED AND CANCELLED ARE UNREACHABLE HERE and are mapped anyway, because the union is
 * closed and a partial map is the defect above. The provider's derivation is given no regulatory
 * acts (register entry 97, the owner's 2026-10-21 ruling), and only an act produces either status;
 * `providerOfficesMayNotIssue` beside the cell is the one bit that reports that half.
 * `provider-standing-words.test.ts` pins both the slices and the unreachability.
 */
const PROVIDER_STANDING_LABEL = {
  NO_TERM_ON_RECORD: 'providerOfficesNoTermOnRecord',
  ACTIVE: 'providerOfficesInGoodStanding',
  RENEWAL_PENDING: 'providerOfficesStandingRenewalPending',
  EXPIRED: 'providerOfficesLapsed',
  SUSPENDED: 'providerOfficesStandingSuspended',
  CANCELLED: 'providerOfficesStandingCancelled',
} satisfies Record<
  NonNullable<ProviderOfficeState['standing']>['status'],
  TranslationKey
>;

/**
 * 🔴 OWNER DECISION 191 — closure B items 13 and 22: the «حالة المكتب» cell rendered the stored
 * token. It printed `ACTIVE` at an Arabic reader, in the one table the platform operator works in.
 *
 * ⛔ IT IS NOT `PROVIDER_STANDING_LABEL` ABOVE, AND THE TWO MUST NOT BE MERGED. That map is the
 * LICENCE standing — a regulatory reading derived from acts and dates — and this is the office's
 * state ON THE PLATFORM, which decision 168 writes. One row carries both, and a reader has to be
 * able to tell «the Central Bank suspended this licence» from «this office cannot sign in».
 *
 * A TOTAL `Record` over the narrowed union, so a fourth `OrgStatus` member is a compile error.
 */
const ORGANIZATION_STATUS_LABEL = {
  ACTIVE: 'providerOfficesOrgStatusActive',
  SUSPENDED: 'providerOfficesOrgStatusSuspended',
  DEACTIVATED: 'providerOfficesOrgStatusDeactivated',
} satisfies Record<OrganizationStatus, TranslationKey>;

/*
 * 🔴 ITEM 14 — one of the helper cases the census named. It is a RENDER helper (its null branch
 * returns an em dash for a reader, not an empty input value), so the reader's language has to be
 * threaded in: a module-level function has no `useLanguage()`.
 */
function day(iso: string | null, language: Language): string {
  return iso === null ? '—' : formatDate(iso, language);
}

/*
 * 🔴 §5 — THIS SCREEN IS A قائمة, AND BEFORE MESSAGE 74 ROW 9c IT WORE NO BOARD AT ALL.
 *
 * Ten columns of raw `<th style={cell}>`/`<td style={cell}>` with a hand-declared
 * `borderCollapse`, no paging line, no count above it and three different empty/loading states
 * written by hand — on the screen a platform operator opens to see every office at once.
 *
 * ⚠️ AND NOTHING WENT RED ABOUT IT. `check:section-5-worklist` carried a DECLARED list of 76
 * routes that did not include this one, so «76 of 76» was true while thirty-five screens wore no
 * board and were absent from the list that would have said so. That gate reads the FILESYSTEM now.
 */
export default function ProviderOfficesPage() {
  const { t, language } = useLanguage();
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const canRead = !!user && hasPermission(user, 'provider.office-state.read');
  /*
   * 🔴 OWNER DECISION 168 + 180 RULING 7 — the platform-operator role holds this and no office
   * role does. ⛔ So on every brokerage office's own screen this is false and the control does
   * not exist, which is the directive's rule rather than a styling choice.
   */
  const canSetStanding =
    !!user && hasPermission(user, 'provider.organization.deactivate');

  const [offices, setOffices] = useState<ProviderOfficeState[] | null>(null);
  /*
   * 🔴 OWNER DECISION 173 ROW 22 — «رقم مجمّع من كل المكاتب، بلا أسماء ولا تفاصيل.»
   *
   * ⚠️ ITS OWN STATE AND ITS OWN READ, which is a departure from this screen's one-read shape and
   * is deliberate. `GET /provider/offices` returns a bare array and MEASURED by sweeping the ROUTE
   * rather than a variable name, 15 places depend on that shape — 1 web client, 2 Playwright
   * mocks, and 12 assertions across two api e2e spec files that cannot run on this machine. Making
   * it an envelope would be a wire-shape change reaching CI unverified, which message 66 recorded
   * the cost of twice in one batch.
   *
   * ⛔ AND A FAILED TOTAL DOES NOT BLANK THE TABLE. Two reads, two independent states: the office
   * list is the screen's subject and this is one line beneath it.
   */
  const [declaredActTotal, setDeclaredActTotal] =
    useState<DeclaredActPlatformTotal | null>(null);
  const [totalLoadError, setTotalLoadError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  /*
   * ITEM (و)'s FORM STATE. One row at a time: `inviteFor` is the organization being invited, or
   * null. Opening a second row closes the first, so there is never a half-filled form behind
   * another one — and the reason field, which the server requires at ten characters, cannot be
   * carried accidentally from one organization to the next.
   */
  const [inviteFor, setInviteFor] = useState<ProviderOfficeState | null>(null);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteDone, setInviteDone] = useState<string | null>(null);
  /*
   * DECISION 25 (d) — AN UNSENT INVITATION IS NEVER REPORTED AS SENT. Kept in a SEPARATE state from
   * `inviteDone` rather than as one string with a flag, so that the success wording is not reachable
   * at all on a non-SENT outcome: the two render in different elements with different roles, and the
   * `role="alert"` one is the honest-failure half.
   */
  const [inviteNotSent, setInviteNotSent] = useState<string | null>(null);
  /* (i) — present only when the api was started under the dev gate. A TOKEN, never a password. */
  const [devLink, setDevLink] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  const load = useCallback(async () => {
    /*
     * 🔴 OWNER DECISION 173 ROW 22 — read in the SAME callback and caught SEPARATELY.
     *
     * One callback so a reader pressing refresh refreshes both. Two `try` blocks because they are
     * two routes: a 403 on the table is the whole screen refused, and a failure on one aggregate
     * figure must not blank the office list that is this screen's subject.
     */
    try {
      setDeclaredActTotal(await getDeclaredActPlatformTotal());
      setTotalLoadError(null);
    } catch {
      setDeclaredActTotal(null);
      // ⛔ A SENTENCE, never a silent zero. «0 declarations across the platform» and «the figure
      // did not load» are different facts, and the first is the one a platform operator would act
      // on — the silent-zero defect this product keeps removing.
      setTotalLoadError(t('providerDeclaredActTotalLoadError'));
    }
    try {
      setOffices(await listProviderOffices());
      setLoadError(null);
    } catch (err) {
      setOffices(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(
              t,
              'providerOfficesRefusalAct',
              'provider.office-state.read',
            )
          : t('providerOfficesLoadError'),
      );
    }
  }, [t]);

  /*
   * 🔴 OWNER DECISION 168 — «تعطيل» / «إعادة تفعيل», one row at a time.
   *
   * ⛔ THE HOUSE PATTERN, not a modal: there is no `ConfirmDialog` and no `window.confirm`
   * anywhere in `apps/web` (measured, message 56 §2). A collapsed trigger opens a section with a
   * REQUIRED reason, and THE FIELD IS THE CONFIRMATION — `insurers/[id]` is the template.
   *
   * ⚠️ ONE panel at a time, keyed on the organization id, for the same reason the invite form is:
   * two open reason boxes are two chances to type into the wrong one.
   */
  const [standingFor, setStandingFor] = useState<{
    organizationId: string;
    subdomain: string;
    organizationType: InvitableOrganizationType;
    act: 'deactivate' | 'reactivate';
  } | null>(null);
  const [standingReason, setStandingReason] = useState('');
  const [standingBusy, setStandingBusy] = useState(false);
  const [standingError, setStandingError] = useState<string | null>(null);

  /* 🔴 WALK FINDING O7 — see `submitStanding`. Message and token, per `Toast`'s contract. */
  const [toast, setToast] = useState<string | null>(null);
  const [toastToken, setToastToken] = useState(0);

  /*
   * 🔴 WALK FINDING O7 — «لا يسمّي المكتب». The panel's heading needs the office's name, and
   * `standingFor` carries only its id, subdomain and type. ⟶ Resolved from the loaded list
   * through `legalDisplayName`, the SAME helper the row and the invite form use.
   *
   * ⚠️ AND THE FALLBACK IS THE SUBDOMAIN, not an empty string: a heading reading «تعطيل — » for
   * an office that has just left the list is worse than one naming it by the label the provider
   * typed to find it.
   */
  const standingForName = standingFor
    ? (() => {
        const row = offices?.find(
          (o) => o.organizationId === standingFor.organizationId,
        );
        return row ? legalDisplayName(row, language) : standingFor.subdomain;
      })()
    : '';

  const submitStanding = useCallback(async () => {
    if (!standingFor) return;
    setStandingBusy(true);
    setStandingError(null);
    try {
      await setOrganizationStanding(
        standingFor.organizationType,
        standingFor.organizationId,
        standingFor.act,
        standingReason,
      );
      /*
       * 🔴 WALK FINDING O7 — «ولا رسالة نجاح بعد التعطيل ولا بعد إعادة التفعيل».
       *
       * The office WAS deactivated and the screen said nothing: the form vanished and a status
       * cell somewhere down the table changed. ⟶ The sentence names WHICH ACT happened, because
       * one control performs two opposite ones and «تمّ» after either is a sentence that cannot
       * be checked against what the reader meant to do.
       *
       * ⛔ AND IT CARRIES NO OFFICE NAME. The toast floats over a list the office's own row is in,
       * and `legalDisplayName` is the resolver that row already uses — a second rendering of the
       * same name beside it is decision 153 ruling 1's two copies.
       */
      const acted = standingFor.act;
      setStandingFor(null);
      setStandingReason('');
      setToast(
        acted === 'deactivate'
          ? t('providerOfficesDeactivatedToast')
          : t('providerOfficesReactivatedToast'),
      );
      setToastToken((n) => n + 1);
      await load();
    } catch (err) {
      setStandingError(actionErrorText(err, t, 'providerOfficesLoadError'));
    } finally {
      setStandingBusy(false);
    }
  }, [standingFor, standingReason, load, t]);

  const openInvite = useCallback((organization: ProviderOfficeState) => {
    setInviteFor(organization);
    setEmail('');
    setFullName('');
    setReason('');
    setInviteError(null);
    setInviteDone(null);
  }, []);

  // «دعوة المسؤول الأول» on the page that follows a registration leads here with the organization named.
  const invited = useSearchParams().get('invite');
  const [arrivedFor, setArrivedFor] = useState<string | null>(null);
  useEffect(() => {
    if (!invited || arrivedFor === invited || !offices) return;
    const office = offices.find((o) => o.organizationId === invited);
    void (async () => {
      await Promise.resolve();
      setArrivedFor(invited);
      if (office && office.users === 0) openInvite(office);
    })();
  }, [invited, arrivedFor, offices, openInvite]);

  /*
   * THE REASON FLOOR IS CHECKED HERE TOO, and that is not duplication for its own sake: the server
   * refuses below ten characters with a 400, and a screen that sends a request it already knows
   * will be refused teaches the reader that the system is unreliable. The server stays the
   * authority — this only stops the pointless round trip.
   */
  const reasonTooShort = reason.trim().length < 10;

  const submitInvite = useCallback(
    async (organization: ProviderOfficeState) => {
      setSending(true);
      setInviteError(null);
      setInviteDone(null);
      setInviteNotSent(null);
      setDevLink(null);
      try {
        const result = await inviteOrganizationAdministrator(
          organization.organizationType as InvitableOrganizationType,
          organization.organizationId,
          { email: email.trim(), fullName: fullName.trim(), reason: reason.trim() },
        );
        /*
         * THE OUTCOME DECIDES WHICH SENTENCE EXISTS, and `SENT` is the only branch that can produce
         * the success wording. `OutboundEmailService`'s rule — a message that was not sent is never
         * reported as sent — reaches the screen here, where a reader acts on it.
         */
        const params = {
          email: ltrIsolate(result.email),
          roleName: result.roleName,
        };
        if (result.invitation.outcome === 'SENT') {
          setInviteDone(t('providerOfficesInviteDone', params));
        } else {
          setInviteNotSent(
            t(
              result.invitation.outcome === 'NOT_CONFIGURED'
                ? 'providerOfficesInviteNotSentNoMailbox'
                : result.invitation.outcome === 'CREDENTIAL_REJECTED'
                  ? 'providerOfficesInviteNotSentRejected'
                  : 'providerOfficesInviteNotSentFailed',
              params,
            ),
          );
        }
        /*
         * The walk has to be possible with no mailbox configured at all, so the api returns the raw
         * token under `ENABLE_DEV_RESET_TOKEN` with `NODE_ENV !== 'production'` as a hard override —
         * the SAME double gate `forgotPassword` uses, and the same thing the forgot-password screen
         * does with `devResetToken`. In production the field is absent, so this is null and nothing
         * renders.
         */
        setDevLink(
          result.invitation.devInvitationToken
            ? `/reset-password?token=${encodeURIComponent(result.invitation.devInvitationToken)}`
            : null,
        );
        setInviteFor(null);
        // The row's own account count is what the reader came to change, so the table is re-read
        // rather than patched in place: a hand-incremented count would disagree with the server the
        // moment anything else about that organization moved.
        await load();
      } catch (err) {
        setInviteError(
          actionErrorText(err, t, 'providerOfficesInviteFailed'),
        );
      } finally {
        setSending(false);
      }
    },
    [email, fullName, reason, t, load],
  );

  useEffect(() => {
    if (!user || !canRead) return;
    // The house async-IIFE form. `void load()` inside an effect is a lint ERROR here — everything
    // the effect does has to settle on a promise before any state is set, which is the
    // cascading-render rule this repo has already been caught by twice.
    void (async () => {
      await load();
    })();
  }, [user, canRead, load]);

  if (isLoading || !user) return null;

  // A reader without the code sees the refusal and no table. The sentence names the act and the
  // code through the one shared shape — never a hand-written "forbidden".
  if (!canRead) {
    return (
      <main style={pageStackStyle}>
        <h1>{t('providerOfficesHeading')}</h1>
        <p role="alert" style={errorStyle} data-provider-refusal="">
          {permissionRefusal(
            t,
            'providerOfficesRefusalAct',
            'provider.office-state.read',
          )}
        </p>
      </main>
    );
  }

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('providerOfficesHeading')}
        /*
         * ⛔ NO `description`. Decision 169 ruling 2 made this slot omittable for exactly this
         * case — what this screen owes its reader first is not a sentence about itself but the
         * CROSS-OFFICE caveat below, which is a `role="note"` and not a page intro.
         */
        /*
         * ⛔ NO CREATE CONTROL HERE. An office is created by the registration form at
         * `/provider-register-office`, which is DECLARED in `section-5-worklist.py` as a form
         * rather than a board — and that form carries its own success state and pack, so a
         * side panel would be the wrong container for it.
         */
        createAction={null}
        above={
          <>
          {/* Said BEFORE the first row. A cross-office table that looks like every other screen is the
              kind of thing somebody shares without thinking about whose data it is. */}
          <p style={bannerStyle} role="note" data-provider-cross-office="">
            {t('providerOfficesCrossOfficeNote')}
          </p>
          <section data-provider-declared-act-total="">
            <h2 style={providerAggregateHeadingStyle}>
              {t('providerDeclaredActTotalHeading')}
            </h2>
            {totalLoadError !== null ? (
              <p role="status" style={warningStyle} data-provider-total-error="">
                {totalLoadError}
              </p>
            ) : declaredActTotal === null ? (
              <p role="status">{t('providerOfficesLoading')}</p>
            ) : (
              <>
                <p data-provider-total-figures="">
                  {formatNumber(declaredActTotal.declarations, language)}{' '}
                  {t('providerDeclaredActTotalDeclarations')} ·{' '}
                  {formatNumber(declaredActTotal.acts, language)}{' '}
                  {t('providerDeclaredActTotalActs')} ·{' '}
                  {formatNumber(declaredActTotal.offices, language)}{' '}
                  {t('providerDeclaredActTotalOffices')}
                </p>
                <p style={bannerStyle} role="note" data-provider-total-note="">
                  {t('providerDeclaredActTotalNote')}
                </p>
              </>
            )}
          </section>
          </>
        }
        list={{
          stages: [],
          selected: PIPELINE_ALL_OPEN,
          onSelectStage: () => undefined,
          columns: [
            t('providerOfficesColType'),
            t('providerOfficesColStatus'),
            t('providerOfficesColLicence'),
            t('providerOfficesColExpiry'),
            t('providerOfficesColStanding'),
            t('providerOfficesColBranches'),
            t('providerOfficesColUsers'),
            t('providerOfficesColLastUsed'),
            t('providerOfficesColAdministrator'),
          ],
          rows:
            offices?.map((office) => {
                // depend on it, and three separate comparisons are three chances to disagree.
                const isOffice = office.organizationType === 'BROKERAGE_OFFICE';
                const canInvite =
                  !!user &&
                  hasPermission(
                    user,
                    invitePermissionFor(
                      office.organizationType as InvitableOrganizationType,
                    ),
                  );
              return {
                /*
                 * ⚠️ THE SUBDOMAIN, NOT THE `organizationId`, AND THAT IS A TEST-HOOK DECISION
                 * MADE DELIBERATELY. The `<tr>` this replaces carried `data-office={subdomain}` and
                 * `Pipeline` renders its row key as `data-pipeline-row` — so keying on the
                 * subdomain keeps every existing selector addressing the same row by the same
                 * value. ⛔ It is still not an identifier a reader sees: a subdomain is how an
                 * office is ADDRESSED, which this screen prints in its own column anyway.
                 */
                id: office.subdomain,
                /*
                 * 🔴 ITEM 10 — through the ONE helper. This cell hand-rolled the rule, and so
                 * did the invitation panel below: a second and third home for «choose the
                 * Arabic name where there is one», each free to stop agreeing with
                 * `legalDisplayName`. ⚠️ `legalNameAr` is NULLABLE on an Organization (unlike
                 * `Customer.legalNameAr`), and the helper checks it for CONTENT rather than
                 * presence — a whitespace-only name is a blank cell, which the hand-rolled
                 * `??` would have printed.
                 */
                name: legalDisplayName(office, language),
                cells: [
                  <div key={0}>

                    {t(
                    isOffice
                    ? 'providerOfficesTypeBrokerageOffice'
                    : 'providerOfficesTypeInsuranceCompany',
                    )}
                  </div>,
                  <div key={1}>

                    {t(ORGANIZATION_STATUS_LABEL[office.organizationStatus])}
                  </div>,
                  <div key={2}>

                    {isOffice
                    ? (
                      <LtrOr
                        value={office.licenseNumber}
                        fallback={t('providerOfficesNoLicence')}
                      />
                    )
                    : '—'}
                  </div>,
                  <div key={3}>
                    {isOffice ? day(office.licenseExpiresAt, language) : '—'}
                  </div>,
                  <div key={4} data-standing={office.subdomain}>

                    {/*
                    🔴 THE FULL WALK §A ITEM 10 / DECISION 167/17 — THE SAME STANDING WORD THE
                    LICENCE SCREEN PRINTS, FROM THE SAME FUNCTION.

                    This read a four-way branch over `isCurrentlyLapsed`, the DATE-ONLY lapse, and
                    named its negation «ساري». Past expiry that boolean is `!renewalFiledOnTime`,
                    so `false` covered FOUR renewal states — NO_PROOF, AWAITING_DECLARATION,
                    ENDED_BY_ACT and UNDER_STUDY — and three of those are EXPIRED with
                    `mayPractise: false`. Measured on the owner's database 2026-11-28: office B's
                    licence expired 2025-12-31 and this cell read «ساري» while
                    `/regulatory-compliance` read «قيدَ التجديد».

                    `compliance-risk.ts` states the rule decision 128 set, and it is quoted there:
                    «ساري» belongs to a term INSIDE its printed dates and to nothing else.

                    An INSURANCE COMPANY still takes NONE of the states — a company has no broker
                    licence by nature, so rendering them would report a registered company as being
                    in regulatory default, the false finding the view's old BROKERAGE_OFFICE filter
                    existed to prevent. And `standing == null` is LOOSE on purpose, the lesson
                    `/regulatory-compliance`'s own cell paid for: a field the api stopped sending
                    arrives as `undefined`, and a strict `=== null` would send it into the label map
                    and take the whole table down.
                    */}
                    {!isOffice
                    ? t('providerOfficesLicenceNotApplicable')
                    : office.standing == null
                    ? t('providerOfficesNoTermOnRecord')
                    : t(PROVIDER_STANDING_LABEL[office.standing.status])}
                    {/*
                    THE ONE REGULATORY FACT — register entry 97, closed. *This office may not
                    issue.*

                    BESIDE the standing rather than folded into it, and that is the decision: the
                    standing is derived from the TERM and its renewal, and this is a REGULATOR'S
                    ACT. Collapsing them would make a suspension on a perfectly current licence
                    read as an expiry, which is a false statement about why the office is stopped.

                    ⚠️ AND IT IS THE ONLY WAY THAT HALF CAN BE REPORTED HERE. The provider's
                    standing is derived with NO ACTS — register entry 97 — so `standing.status`
                    can never be SUSPENDED or CANCELLED however suspended the office is. This line
                    is the one bit the owner granted for it.

                    Nothing behind it is here, and nothing should be: not the decision reference,
                    the basis, the dates, the letter or the kind. The provider neither corrects a
                    sanction nor is bound by any deadline it carries (decision 92) — it needs to
                    KNOW there is a bar, which is this one line.

                    Rendered for a COMPANY too, deliberately, unlike the term states above: the view
                    computes it from recorded regulatory acts rather than from a broker licence, so
                    it carries no false implication about a company having one. It is simply false
                    for every company today, because nothing records an act against one.
                    */}
                    {office.mayNotIssue ? (
                    <strong
                    style={{ display: 'block' }}
                    data-may-not-issue={office.subdomain}
                    >
                    {t('providerOfficesMayNotIssue')}
                    </strong>
                    ) : null}
                  </div>,
                  <div key={5} data-branches={office.subdomain}>

                    {/* The dormant figure beside the total, never instead of it: "3 dormant" means
                    nothing without knowing of how many. Blank for a company: these count the
                    BROKER licence's scope lines, and "0 (0 with no business)" would read as a
                    finding about a company that cannot have any. */}
                    {isOffice
                    ? t('providerOfficesBranchesValue', {
                    total: String(office.licensedBranches),
                    dormant: String(office.dormantLicensedBranches),
                    })
                    : '—'}
                  </div>,
                  <div key={6}>

                    {t('providerOfficesUsersValue', {
                    active: String(office.activeUsers),
                    total: String(office.users),
                    })}
                  </div>,
                  <div key={7}>

                    {/* An OFFICE-level maximum. Never a person's sign-in — the view cannot express
                    one, and the column heading says "office", not "user". */}
                    {office.lastActivityAt === null
                    ? t('providerOfficesNeverUsed')
                    : day(office.lastActivityAt, language)}
                  </div>,
                  <div key={8} data-administrator={office.subdomain}>

                    {/*
                    THE INVITATION STATE, which was previously answerable only by querying the
                    database.

                    🔴 THE FULL WALK §A ITEM 11 — THIS TESTED `users > 0`, AND THE COMMENT
                    EXPLAINING WHY HAD STOPPED BEING TRUE.

                    It said «`users > 0` is the honest test: the invite route itself refuses once the
                    organization has ANY account, so ‘has an account’ and ‘cannot be invited’ are the
                    same fact». They are not, and have not been since `resolveInvitationTarget`
                    gained its REINVITE branch: the route refuses once somebody has ENTERED.

                    So the state a missing provider mailbox leaves — account created, invitation
                    never delivered, nobody able to sign in — read «له حساب» with NO control, while
                    the api would have accepted the re-invite its own error message recommends
                    («أعد الدعوة — تُصدر رابطاً جديداً ولا تُنشئ حساباً ثانياً»). Measured on the
                    owner's dev database 2026-11-28: one office sits in exactly that state.

                    ⟶ THREE STATES NOW, and the middle one is keyed on the ROUTE'S OWN PREDICATE
                    (`enteredUsers`), so the control cannot be a 403. ⛔ `lastActivityAt === null`
                    would NOT do: it is a session MAX and is null for somebody who set their
                    password through the link and never signed in, which the route counts as
                    entered.

                    ⛔ NOT ONE NEW WORD. The column takes `providerOfficesInviteFailed`
                    («لم تُرسل الدعوة» / «The invitation was not sent»), which already ships as a
                    standalone phrase for exactly this fact, and the control keeps
                    `providerOfficesInviteOpen` — the SAME label, because it is the same act on the
                    same route, inviting the first administrator, and that account is still the first
                    administrator. ⚠️ «إعادة إرسال الدعوة» itself ships NOWHERE; a label that
                    distinguishes a repeat from a first attempt is hers to give.
                    */}
                    {office.users > 0 ? (
                    <>
                    <span data-has-administrator={office.subdomain}>
                    {t('providerOfficesHasAdministrator')}
                    </span>
                    {/*
                    🔴 THE WAY BACK IN, AND THE COLUMN'S WORD IS UNCHANGED — THE FULL WALK
                    §A ITEM 11.

                    ⚠️ MY FIRST VERSION OF THIS PRINTED «لم تُرسل الدعوة» HERE AND THAT WAS A
                    FACT THE SCREEN DOES NOT KNOW. `enteredUsers === 0` means nobody has used
                    the account — which is equally true of an invitation that ARRIVED and has
                    not been opened yet. `invitation.outcome` is returned by the POST and shown
                    in the banner; it is stored nowhere and is not on this list's payload, so a
                    row cannot say whether delivery failed. The existing test caught it: the
                    row stopped saying «has an account» for an office that has one.

                    ⟶ So the column says the thing that IS known — an account exists — and
                    the «last used» column two cells to the left already reads «lم يُستخدم
                    بعد» / «never used» for exactly these offices. What was missing was never
                    the sentence; it was the CONTROL.

                    ⚠️ AND A SENTENCE FOR «an account exists and nobody has entered it» IS AN
                    EMPTY ARABIC CELL, reported rather than composed. So is
                    «إعادة إرسال الدعوة»: the control keeps `providerOfficesInviteOpen`, which is
                    the same act on the same route — that account IS still the first
                    administrator — and a label distinguishing a repeat from a first attempt is
                    hers to give.

                    ⛔ `office.users === 1` AS WELL AS `canInvite`, matching the route's branch
                    exactly rather than nearly: `resolveInvitationTarget` returns REINVITE only
                    for EXACTLY ONE never-entered account and refuses with two or more, because
                    «choosing WHICH of several to keep is not a decision this route can make».
                    Offered on `enteredUsers === 0` alone it could only 409.
                    */}
                    {canInvite &&
                    office.enteredUsers === 0 &&
                    office.users === 1 ? (
                    <>
                    {' '}
                    <button
                    type="button"
                    data-invite-open={office.subdomain}
                    onClick={() =>
                    inviteFor?.organizationId ===
                    office.organizationId
                    ? setInviteFor(null)
                    : openInvite(office)
                    }
                    >
                    {inviteFor?.organizationId ===
                    office.organizationId
                    ? t('providerOfficesInviteCancel')
                    : t('providerOfficesInviteOpen')}
                    </button>
                    </>
                    ) : null}
                    </>
                    ) : (
                    <>
                    <span data-no-account={office.subdomain}>
                    {t('providerOfficesNoAccountYet')}
                    </span>
                    {/* A control a reader cannot use does not exist on their screen. */}
                    {canInvite ? (
                    <>
                    {' '}
                    <button
                    type="button"
                    data-invite-open={office.subdomain}
                    onClick={() =>
                    inviteFor?.organizationId === office.organizationId
                    ? setInviteFor(null)
                    : openInvite(office)
                    }
                    >
                    {inviteFor?.organizationId === office.organizationId
                    ? t('providerOfficesInviteCancel')
                    : t('providerOfficesInviteOpen')}
                    </button>
                    </>
                    ) : null}
                    </>
                    )}
                    {/*
                    🔴 OWNER DECISION 168 — «تعطيل» / «إعادة تفعيل».
                    ⛔ A control a reader cannot use does not exist on their screen, and ⛔ the row
                    offers exactly ONE of the two: the act the organization's current status
                    admits. Offering both would put a button there that can only ever be refused
                    as a no-op.
                    */}
                    {canSetStanding ? (
                    <>
                    {' '}
                    <button
                    type="button"
                    data-standing-open={office.subdomain}
                    onClick={() =>
                    standingFor?.organizationId === office.organizationId
                    ? setStandingFor(null)
                    : (setStandingReason(''),
                    setStandingError(null),
                    setStandingFor({
                    organizationId: office.organizationId,
                    subdomain: office.subdomain,
                    organizationType:
                    office.organizationType as InvitableOrganizationType,
                    act:
                    office.organizationStatus === 'ACTIVE'
                    ? 'deactivate'
                    : 'reactivate',
                    }))
                    }
                    >
                    {/*
                      🔴 WALK FINDING O7 — «والزرّ ينقلب إلى «إلغاء الدعوة» (كلمة خاطئة)».
                      `providerOfficesInviteCancel` belongs to the INVITE form one section down;
                      pressing «تعطيل» here opened a standing form and relabelled the button
                      «cancel the invitation», which names an act that is not happening and an
                      object that is not on screen. ⟶ `commonCancel`, which is what closing a form
                      without submitting it is called everywhere else in this product.
                    */}
                    {standingFor?.organizationId === office.organizationId
                    ? t('commonCancel')
                    : office.organizationStatus === 'ACTIVE'
                    ? t('providerOfficesDeactivate')
                    : t('providerOfficesReactivate')}
                    </button>
                    </>
                    ) : null}
                  </div>,
                ],
              };
            }) ?? null,
          loadError,
          page: 0,
          pageSize: offices?.length ?? 0,
          total: offices?.length ?? 0,
          onPageChange: () => undefined,
          labels: {
            name: t('providerOfficesColOffice'),
            /*
             * ⚠️ AN EMPTY STATE RATHER THAN AN EMPTY TABLE — the screen's own comment already
             * said why: «no offices» on a platform dashboard is a wrong-answer state, not a
             * quiet nothing.
             */
            empty: t('providerOfficesEmpty'),
            stripLabel: t('providerOfficesHeading'),
            terminalStripLabel: t('providerOfficesHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('providerOfficesLoading'),
          },
          testId: 'provider-offices',
        }}
      />

      {inviteDone ? (
        <p role="status" style={bannerStyle} data-invite-done="">
          {inviteDone}
        </p>
      ) : null}

      {/* The honest-failure half. `role="alert"` because the organization is unreachable until
          somebody acts, which is not a status a reader may scroll past. */}
      {inviteNotSent ? (
        <div style={bannerStyle} data-invite-not-sent="">
          <strong>{t('providerOfficesInviteNotSentHeading')}</strong>
          <ErrorState title={inviteNotSent} />
        </div>
      ) : null}

      {devLink ? (
        <div style={bannerStyle} data-invite-dev-link="">
          <p role="note">{t('providerOfficesInviteDevLinkNote')}</p>
          <p>
            <a href={devLink}>{t('providerOfficesInviteDevLinkLabel')}</a>
          </p>
        </div>
      ) : null}

      {/*
        🔴 OWNER DECISION 168 — «بسبب مكتوب». THE FIELD IS THE CONFIRMATION.

        ⛔ The submit is disabled until the reason meets the same ten-character floor the server
        enforces, so the refusal a reader meets is the one they can act on rather than a 400 about
        a length. ⚠️ And the floor is READ from the shared constant, not written here: one number,
        stated once (decision 129 section 5).
      */}
      {standingFor ? (
        /*
         * 🔴 WALK FINDING O7's FIRST TWO CLAUSES — «لا شيء يظهر عند الضغط؛ النموذج ينفتح تحت
         * الجدول خارج المرأى، لا يسمّي المكتب».
         *
         * This was a `<section>` after the table. A provider pressing «تعطيل» on a row saw
         * nothing: the form opened below everything, off the screen, and when it was found it did
         * not say WHICH office it was about. That is pattern ن١, «ما ينفتح أو يُقال يقع خارج
         * المرأى», and it is the same defect A25 had one screen over.
         *
         * ⟶ `SidePanel`: it docks below the top bar over a scrim, so it cannot be off-screen, and
         *   its heading NAMES THE RECORD — which answers the second clause with the same change.
         *
         * ⛔ AND THE HEADING IS BUILT FROM `legalDisplayName`, the resolver the row beside it and
         * the invite form already use. A second way of writing an office's name on one screen is
         * how two spellings of one office appear in one viewport.
         */
        <SidePanel
          open
          onClose={() => setStandingFor(null)}
          heading={`${
            standingFor.act === 'deactivate'
              ? t('providerOfficesDeactivate')
              : t('providerOfficesReactivate')
          } — ${standingForName}`}
          closeLabel={t('commonClose')}
          testId={`standing-panel-${standingFor.subdomain}`}
        >
          {/*
            🔴 WALK 2 ROW 14 — a raw `<button disabled={…short reason…}>` on the one act that
            closes an office. ⟶ `ActForm`: the button works, the box earns «{الخانة} مطلوبة.»
            and the `ORGANIZATION_STANDING_REASON_MIN_LENGTH` floor moves to `minLength`, where
            the browser reads it.
          */}
          <ActForm
            labels={{ reason: t('commonReasonLabel') }}
            onValidSubmit={() => void submitStanding()}
            submitLabel={
              standingFor.act === 'deactivate'
                ? t('providerOfficesDeactivate')
                : t('providerOfficesReactivate')
            }
            busy={standingBusy}
            data-standing-form={standingFor.subdomain}
            submitTestId={`standing-submit-${standingFor.subdomain}`}
            /* ⛔ THE SHIPPED HOOK, KEPT — see `ActForm.submitAttributes`. Two live acts name
               `data-standing-submit`, and it belonged to the raw button this conversion removed. */
            submitAttributes={{ 'data-standing-submit': standingFor.subdomain }}
          >
            {standingFor.act === 'deactivate' ? (
              <AffectedByStanding
                organizationType={standingFor.organizationType}
                organizationId={standingFor.organizationId}
              />
            ) : null}
            <p>
              <label htmlFor="standing-reason">{t('commonReasonLabel')}</label>
            </p>
            <textarea
              id="standing-reason"
              data-standing-reason=""
              name="reason"
              required
              minLength={ORGANIZATION_STANDING_REASON_MIN_LENGTH}
              rows={3}
              value={standingReason}
              onChange={(e) => setStandingReason(e.target.value)}
            />
            <p>{t('providerOfficesStandingReasonHint')}</p>
            {standingError ? <ErrorState title={standingError} /> : null}
          </ActForm>
        </SidePanel>
      ) : null}

      {inviteFor ? (
        <section data-invite-form={inviteFor.subdomain} style={bannerStyle}>
          <h2>{t('providerOfficesInviteHeading')}</h2>
          <p>
            {/* ITEM 10 — the same one helper. */}
            <bdi>{legalDisplayName(inviteFor, language)}</bdi>
          </p>

          {/*
            THE LINE OF HONESTY, and it is shown BEFORE the fields rather than after the button.
            An invited insurance-company administrator can reach `/company-record` and the one
            destination shared with a brokerage office, and nothing else — no RFQ inbox, no pricing,
            no issuance, because those are the gateway and the gateway is a separate module that is
            not built. Saying so at the point of inviting is the difference between a provider who
            knows what they are handing over and one who finds out from the company.
          */}
          {inviteFor.organizationType === 'INSURANCE_COMPANY' ? (
            <p role="note" style={warningStyle} data-invite-company-limit="">
              {t('providerOfficesInviteCompanyLimitNote')}
            </p>
          ) : null}

          {/*
            DECISION 25 — THE CHANNEL, DECLARED BEFORE THE ACT RATHER THAN DISCOVERED AFTER IT.
            Unconditional on purpose: "the invitation leaves from the provider's own mailbox, and
            if none is connected the account is created and nothing is sent" is true whether or not
            a mailbox happens to be connected right now, and a reader who learns it only from a
            failure has already created an account they thought was reachable.
          */}
          <p role="note" style={warningStyle} data-invite-channel="">
            {t('providerOfficesInviteChannelNote')}
          </p>

          {/* Two guarantees the reader is entitled to see before typing a colleague's name into a
              form that creates an account in somebody else's organization. */}
          <p role="note" style={warningStyle} data-invite-no-password="">
            {t('providerOfficesInviteNoPasswordNote')}
          </p>
          <p role="note" style={warningStyle} data-invite-not-licensing="">
            {t('providerOfficesInviteNotLicensingNote')}
          </p>

          <Form
            labels={{
              email: t('providerOfficesInviteEmailLabel'),
              fullName: t('providerOfficesInviteNameLabel'),
              reason: t('providerOfficesInviteReasonLabel'),
            }}
            onValidSubmit={(e) => {
              e.preventDefault();
              void (async () => {
                await submitInvite(inviteFor);
              })();
            }}
          >
            <p>
              <label>
                <span>{t('providerOfficesInviteEmailLabel')}</span>{' '}
                <input
                  type="email"
                  required
                  value={email}
                  name="email"
                  data-invite-email=""
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
            </p>
            <p>
              <label>
                <span>{t('providerOfficesInviteNameLabel')}</span>{' '}
                <input
                  type="text"
                  required
                  value={fullName}
                  name="fullName"
                  data-invite-name=""
                  onChange={(e) => setFullName(e.target.value)}
                />
              </label>
            </p>
            <p>
              <label>
                <span>{t('providerOfficesInviteReasonLabel')}</span>{' '}
                <textarea
                  required
                  value={reason}
                  name="reason"
                  data-invite-reason=""
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
            </p>
            {reasonTooShort && reason.length > 0 ? (
              <p role="status" data-invite-reason-short="">
                {t('providerOfficesInviteReasonTooShort')}
              </p>
            ) : null}
            <p>
              <button
                type="submit"
                data-invite-submit=""
                disabled={sending || reasonTooShort}
              >
                {sending
                  ? t('providerOfficesInviteSending')
                  : t('providerOfficesInviteSubmit')}
              </button>
            </p>
          </Form>

          {inviteError ? (
            <ErrorState title={inviteError} data-invite-error="" />
          ) : null}
        </section>
      ) : null}
      {/* 🔴 WALK FINDING O7 — mounted last, floating, non-blocking (decision 164 ruling 1). */}
      <Toast
        message={toast}
        token={toastToken}
        onDismiss={() => setToast(null)}
        testId="office-standing-toast"
      />
    </main>
  );
}
