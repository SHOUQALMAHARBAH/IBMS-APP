import { PrismaClient, RoleName } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import {
  OFFICE_ADMINISTRATOR_ROLE,
  ROLES,
  SEEDED_ROLES_ARE_SYSTEM,
} from "./seed-data/roles";
import { PERMISSIONS } from "./seed-data/permissions";
import { INSURANCE_LINES } from "./seed-data/insurance-lines";
import {
  BANKS,
  BUSINESS_MODELS,
  BUSINESS_SIZES,
  CITIES,
  CURRENCIES,
  FINANCIAL_RATINGS,
  DECLINE_REASONS,
  LOSS_CAUSES,
  LEGAL_FORMS,
  LICENSING_AUTHORITIES,
  RATING_AGENCIES,
  type ReferenceSeed,
} from "./seed-data/reference-tables";
/*
 * MESSAGE 74 ROW 7f — the countries are GENERATED from ISO 3166-1 with CLDR's Arabic names.
 *
 * This list held ONE row (Jordan) until 2026-12-15, so the nationality field on the customer
 * wizard and the identifier-correction panel asked a reader to TYPE a two-letter code they had
 * to know. ⛔ The 248 Arabic names are not the engineer's: see `generate-countries.mjs` for
 * where they come from and how the set is derived, and `check:iso-3166-countries` for what
 * refuses a drifted file.
 */
import { ISO_COUNTRIES } from "./seed-data/countries.generated";

/** The eight, paired with the Prisma delegate each one seeds. A tuple list rather than eight
 *  copies of the same loop: the shape is identical by design, and eight near-identical blocks is
 *  eight places for one of them to drift. */
const REFERENCE_TABLES: [
  (
    | "country"
    | "city"
    | "bank"
    | "currency"
    | "licensingAuthority"
    | "ratingAgency"
    | "legalForm"
    | "businessModel"
    /* MESSAGE 74 ROW 7b — the ninth list. ⚠️ Caught by `tsc -p tsconfig.seed.json`, which is
       `@ibms/db`'s SECOND typecheck run and the one that compiles this file: the first run was
       already rc=0 while this union still named eight. */
    | "businessSize"
    /* MESSAGE 74 ROW 7g — the TENTH list. ⚠️ Caught by the FIRST `tsc` run this time,
       where row 7b's ninth was caught by the seed one — `@ibms/db`'s typecheck is two
       runs and either can be the one that speaks. */
    | "lossCause"
    /* MESSAGE 74 ROW 7h — the ELEVENTH list. */
    | "declineReason"
  ),
  ReferenceSeed[],
][] = [
  ["country", ISO_COUNTRIES],
  ["lossCause", LOSS_CAUSES],
  ["declineReason", DECLINE_REASONS],
  ["city", CITIES],
  ["bank", BANKS],
  ["currency", CURRENCIES],
  ["licensingAuthority", LICENSING_AUTHORITIES],
  ["ratingAgency", RATING_AGENCIES],
  ["legalForm", LEGAL_FORMS],
  ["businessModel", BUSINESS_MODELS],
  ["businessSize", BUSINESS_SIZES],
];
import { RETENTION_TEMPLATE_SEED } from "./seed-data/retention-template";
import {
  BROKERAGE_KIND_DESCRIPTIONS,
  INTEGRATION_METHOD_DESCRIPTIONS,
  REGULATORY_ACTION_BASIS_DESCRIPTIONS,
  REGULATORY_ACTION_KIND_DESCRIPTIONS,
} from "./seed-data/enum-descriptions";
import { ensureDefaultOrgUnits } from "../src/default-org-units";
import { ensurePremiumCollectionBarredKinds } from "../src/premium-collection-barred-kinds";
import { plantOfficeForms } from "../src/office-forms";
import { SAMPLE_USERS, SAMPLE_USER_PASSWORD } from "./seed-data/sample-users";
import { validatePasswordPolicy } from "../src/password-policy";
import { SAMPLE_INSURERS } from "./seed-data/insurers";
import { DOCUMENT_TEMPLATES } from "./seed-data/document-templates";
import { SLA_POLICY_SEEDS } from "./seed-data/sla-policies";
import {
  DEEMED_ACCEPTANCE_START_CORRECTION,
  PROVIDER_LEGAL_VALUES,
} from "./seed-data/legal-values";

const prisma = new PrismaClient();

/**
 * Sample/demo data (fictional insurers, login-capable sample users per
 * role) must never land in a production database — same gate convention as
 * `ENABLE_DEV_RESET_TOKEN` (apps/api/.../auth.service.ts) and
 * `securityHeaders()` (apps/api/src/common/security-headers.middleware.ts).
 * Roles, permissions, the retention schedule, and document templates are
 * real configuration data and are seeded in every environment.
 */
const SEED_SAMPLE_DATA = process.env.NODE_ENV !== "production";

/**
 * Well-known service-account email for actions with no human actor (the
 * quarterly access-recertification cron). AuditLogEntry.userId is a real
 * FK to User, so scheduled jobs need a real row to attribute to — this
 * account can never log in (isActive: false, unusable passwordHash).
 * Referenced by its email (not a hardcoded id, which would differ per
 * environment) from
 * apps/api/src/modules/rbac/services/access-recertification.scheduler.ts —
 * keep both in sync if this ever changes.
 */
export const SYSTEM_ACCOUNT_EMAIL = "system@ibms.internal";

/**
 * Multi-tenancy Phase 1 — the single Organization every existing row was
 * backfilled onto.
 *
 * This id is a fixed constant in three places that must agree and cannot read
 * each other: the `@default` on every tenant-scoped `organizationId` column in
 * schema.prisma, the INSERT in migration
 * `20260925100000_add_organization_multitenancy`, and this file. A generated
 * uuid would have made the seed unable to name the row the migration created.
 *
 * Phase 4 replaces "default" with a real per-office subdomain (spec §4.10);
 * for now nothing resolves a tenant, so this row is simply where everything
 * lives.
 */
export const DEFAULT_ORGANIZATION_ID = "00000000-0000-0000-0000-000000000001";

/**
 * Idempotent, and deliberately NOT authoritative over an existing row: an
 * operator who has renamed this Organization to their real brokerage name
 * keeps that name across every subsequent `npm run db:seed`. Only the id is
 * guaranteed.
 *
 * Runs FIRST — every seeded row below is tenant-scoped and its
 * `organizationId` foreign key needs this row to already exist.
 */
async function ensureDefaultOrganization(): Promise<void> {
  const existing = await prisma.organization.findUnique({
    where: { id: DEFAULT_ORGANIZATION_ID },
  });
  if (existing) {
    console.log(
      `Default organization already present (${existing.legalName}) — left unchanged.`,
    );
    return;
  }
  await prisma.organization.create({
    data: {
      id: DEFAULT_ORGANIZATION_ID,
      legalName: "Default Brokerage Office",
      // Arabic is this system's primary language — an office name that exists
      // only in Latin script shows up untranslated in the middle of an Arabic
      // page the moment the UI switches.
      legalNameAr: "مكتب الوساطة الافتراضي",
      subdomain: "default",
      // Brokerage office, not an insurance company. `OrganizationType` carries NO default:
      // neither kind is a safe fallback for the other, so every creator states which it is.
      type: "BROKERAGE_OFFICE",
      // Required for a brokerage office by the `Organization_broker_kind_matches_type`
      // CHECK. The compiler cannot ask for it — a nullable column is optional in
      // Prisma's CreateInput — so the database is what refuses its absence.
      brokerKind: "CORPORATE",
    },
  });

  console.log("Seeded the default organization.");
}

/**
 * MODULE 0 ITEM (j)'s GAP CLOSURE — the PROVIDER organization.
 *
 * ## In the SEED, never in a migration
 *
 * A migration that invents an organization is a migration that invents a tenant: it would arrive in
 * production with no decision behind it. This sits inside `SEED_SAMPLE_DATA` (`NODE_ENV !==
 * "production"`), the same gate the placeholder broker licence uses and for the same reason — a
 * provider organization appearing in production would hand somebody the cross-office dashboard
 * nobody asked to create.
 *
 * ## What it is allowed to hold, stated rather than implied
 *
 * ONE role, holding exactly ONE code: `provider.office-state.read`. No business permission, so every
 * business route answers 403 for this organization — a GRANT-level closure, not a schema-level one,
 * and the report says so. There is no structural refusal that stops a provider administrator
 * granting itself `customer.create`; what there is, is a provider organization that starts with
 * nothing but the dashboard.
 *
 * `brokerKind` is NULL, which `Organization_broker_kind_matches_type` requires for any type that is
 * not BROKERAGE_OFFICE — item (b) wrote that CHECK as the negation, so it covers PROVIDER unchanged.
 *
 * Idempotent: keyed on the fixed id, and the role on `(organizationId, name)`.
 */
export const PROVIDER_ORGANIZATION_ID = "00000000-0000-0000-0000-0000000000f0";

/**
 * THE PROVIDER'S OWN NAME, owner's ruling of 19 October — exactly this spelling, both capital Gs.
 *
 * One home for it, because the branch below upserts it and the create above uses it: two literals
 * would be two answers to what this organization is called, and the copy is the one that drifts.
 *
 * WHAT IT DOES NOT DO, stated so it is not read as more than it is: NOTHING IN THE WEB APP RENDERS
 * THE SIGNED-IN ORGANIZATION'S OWN NAME. Measured — `/auth/me` does not carry it, and every
 * `legalName` render in `apps/web` belongs to a CUSTOMER, an INSURER, or `/company-record`, which is
 * an insurance company's view of its own registry row and is gated on organization TYPE. So this
 * fixes what the database says the organization IS; putting it on screen is a separate change
 * (a field on `/auth/me` plus a render) and is recorded rather than smuggled in here.
 */
const PROVIDER_LEGAL_NAME_EN = "GO Global";
const PROVIDER_LEGAL_NAME_AR = "جو جلوبال";

async function ensureProviderOrganization(): Promise<void> {
  const existing = await prisma.organization.findUnique({
    where: { id: PROVIDER_ORGANIZATION_ID },
  });
  if (!existing) {
    // A second PROVIDER row is refused by the partial unique `Organization_one_provider`, so this
    // also guards against a hand-created provider elsewhere: the create would fail loudly rather
    // than produce two.
    await prisma.organization.create({
      data: {
        id: PROVIDER_ORGANIZATION_ID,
        legalName: PROVIDER_LEGAL_NAME_EN,
        legalNameAr: PROVIDER_LEGAL_NAME_AR,
        subdomain: "provider",
        type: "PROVIDER",
        // NULL, required by the item (b) CHECK for every type that is not a brokerage office.
        brokerKind: null,
      },
    });
  } else if (
    existing.legalName !== PROVIDER_LEGAL_NAME_EN ||
    existing.legalNameAr !== PROVIDER_LEGAL_NAME_AR
  ) {
    /*
     * THE NAME IS UPSERTED, NOT CREATE-ONLY, and that is the whole point of this branch.
     *
     * The seed used to create the row and never touch it again, so changing the literal would have
     * named the organization correctly on a database built from NOTHING and left every existing
     * database reading the old name forever. That is the seed-only asymmetry this repository has
     * now paid for three times: a permission row that reached db-test and not dev, the default
     * branch and department that reached neither, and this.
     *
     * IT TOUCHES THE TWO NAME FIELDS AND NOTHING ELSE. `subdomain` is addressing and `type` is
     * identity; an upsert that reset either would make a hand-correction unrecoverable, which is a
     * different and worse failure than a stale name.
     */
    await prisma.organization.update({
      where: { id: PROVIDER_ORGANIZATION_ID },
      data: {
        legalName: PROVIDER_LEGAL_NAME_EN,
        legalNameAr: PROVIDER_LEGAL_NAME_AR,
      },
    });
    console.log(
      `  provider organization renamed to ${PROVIDER_LEGAL_NAME_EN} (was ${existing.legalName})`,
    );
  }

  /*
   * MODULE 0-ب ITEM (b) — THE PROVIDER ADMINISTERS ITSELF, AND NOTHING ELSE.
   *
   * Item (j) gave this role one code. That left the provider organization unable to add a second
   * operator, change a role, or repair itself from inside the application — the same shape as an
   * office with no administrator, which `office-administrator.e2e-spec.ts` calls a defect in its
   * own failure message.
   *
   * WHAT BOUNDS IT TO ITS OWN ORGANIZATION IS TENANCY, NOT A NEW MECHANISM. `User`, `Role`,
   * `UserRoleAssignment` and `RolePermission` all carry `organizationId` and are therefore in the
   * DMMF-derived `TENANT_SCOPED_MODELS`, so every read and write the provider makes through these
   * codes is filtered to the provider organization before it reaches the database. A provider
   * operator cannot see, let alone change, an office's users or roles — and that is a property of
   * the extension plus RLS rather than of anything written here, which is why the e2e proves it by
   * ASKING FOR an office's role by id and getting a 404.
   *
   * WHAT IS DELIBERATELY ABSENT: every brokerage code. No policy, customer, commission,
   * collection, claim or employee capability. The count check below is what keeps that true.
   *
   * THE DECLARED GAP STAYS DECLARED: nothing structurally stops a provider administrator granting
   * their own role an office-scoped code — they hold `role.update` and the catalogue is global.
   * What bounds it is that the provider starts with exactly this set and a seed check that fails
   * if the set changes. That is a GRANT-level closure, not a schema-level one, and it is stated
   * here and in README § Known gaps rather than left for a reader to assume otherwise.
   */
  const PROVIDER_CODES = [
    // The capabilities the organization exists for.
    "provider.office-state.read",
    // Item (d) — registering a brokerage office. One of the two routes in this product that create
    // a tenant.
    "provider.office.register",
    // Item (e) — registering an insurance company. The other one.
    "provider.insurer.register",
    // Item (f) — giving a registered office its FIRST account. Not a tenant-creating code: this one
    // writes INSIDE a tenant somebody else will run, which is why it is separate from the two above.
    "provider.office.administrator.invite",
    /*
     * 🔴 OWNER DECISION 168, HELD BY THIS ROLE AND BY NOTHING ELSE (decision 180 ruling 7).
     *
     * «المشغّل يعطّل مكتباً أو شركة تأمين ويعيد تفعيلها؛ لا حذف، بسبب مكتوب، ومُدوَّن.» Thirteen
     * codes become FOURTEEN.
     *
     * ⛔ IT IS THE ONE NEW CODE THIS BATCH GRANTS TO ANYTHING, and the grant is hers by name. The
     * standing rule is that a new code lands with no roles; her ruling 7 names the holder, so the
     * holder is named here rather than inferred.
     *
     * ⚠️ AND IT IS A TENANT-REACHING CODE, like the two invitation codes above it and unlike the
     * mailbox pair below: `OrganizationStandingService` writes into another organization's row.
     * That is why the service checks the caller's TYPE as a second lock — the grant alone is not
     * what makes this safe.
     */
    "provider.organization.deactivate",
    // Item (f), the company half — the same act for a registered insurance company. A SEPARATE code
    // rather than a reuse: a code named for an office that also reached a company would promise
    // other than it does, which is the defect class this module measured in two existing codes.
    "provider.insurance-company.administrator.invite",
    /*
     * DECISION 25, BATCH 5 — THE PROVIDER'S OWN MAILBOX. Eleven codes became THIRTEEN, deliberately.
     *
     * MEASURED, and it is why this was authorised rather than convenient: the invitation that is the
     * ONLY door into a brand-new organization leaves from the PROVIDER's own connected mailbox,
     * because the invited organization has none and cannot connect one until somebody is inside it.
     * And the provider held neither email code, so it could not connect a mailbox at all — making
     * the channel real in tests (a seeded integration row) and unreachable in life.
     *
     * THE SENTENCE IN THE CHECK BELOW STAYS TRUE, which is the test of whether this went too far: a
     * mailbox the organization OWNS is self-administration, the same family as `user.manage` and the
     * three role codes item (b) already granted. It is not a brokerage capability — it reads and
     * connects the provider's OWN integration row, which is organization-scoped and carries an RLS
     * policy on top, so it cannot reach another organization's.
     *
     * NOTHING IS MINTED: both codes already exist in the catalogue, held by office roles. The
     * catalogue total is unchanged at 227.
     */
    "email.integration.read",
    "email.integration.manage",
    /*
     * 🔴 OWNER DECISION 135 — «صلاحية منصّة خاصة بالإضافة، مخفية عن مصفوفة المكاتب كبقية
     * `provider.*`», named in that decision's own «ما يُبنى» item 3. FOURTEEN codes become FIFTEEN.
     *
     * ⛔ AND IT IS A CROSS-OFFICE CODE, which is why it is here and nowhere else: the figure it
     * writes has `organizationId IS NULL` and every office reads it. Decision 123 criterion 7
     * («مكتب يحاول إضافة قيمة من قيم التعليمات ⟵ يُرفَض») is enforced in three places and this
     * grant is outside all three — the RLS policy added in `20270102100000` admits the write only
     * from an UNSCOPED session, which no office request can ever be in.
     *
     * ⚠️ IT DOES NOT WIDEN THE PROVIDER'S READING OF ANYTHING. `legal-value.read` stays an office
     * code; the provider's own screen reads through this one.
     */
    "provider.legal-value.declare",
    // Item (b) — self-administration. Its own users, its own roles, bounded by tenancy.
    "user.manage",
    "role.read",
    "role.create",
    "role.update",
    "role.deactivate",
    "permission.read",
  ] as const;

  const permissions = await prisma.permission.findMany({
    where: { code: { in: [...PROVIDER_CODES] } },
    select: { id: true, code: true },
  });
  if (permissions.length !== PROVIDER_CODES.length) {
    const found = new Set(permissions.map((x) => x.code));
    const missing = PROVIDER_CODES.filter((c) => !found.has(c));
    throw new Error(
      `${missing.join(", ")} is not in the permission catalogue, so the provider organization cannot be given the capabilities it needs. Seed the catalogue first.`,
    );
  }

  const role = await prisma.role.upsert({
    where: {
      organizationId_name: {
        organizationId: PROVIDER_ORGANIZATION_ID,
        name: "PLATFORM_OPERATOR",
      },
    },
    update: {},
    create: {
      organizationId: PROVIDER_ORGANIZATION_ID,
      name: "PLATFORM_OPERATOR",
      nameEn: "Platform operator",
      nameAr: "مُشغّل المنصّة",
      description:
        "Reads the cross-office provider dashboard. Holds no brokerage capability at all.",
      isSystem: true,
    },
  });

  const expectedCodes = [...PROVIDER_CODES].sort();

  /*
   * GRANT AND VERIFY IN ONE TRANSACTION, so a failing check UNDOES the grants rather than
   * reporting them.
   *
   * ## This is a repair, and the incident that produced it is worth keeping
   *
   * The first version granted in a loop and then checked. A plant swapping `customer.create` into
   * `PROVIDER_CODES` made the check fire exactly as designed — and the row was already written, so
   * the provider organization really held a brokerage capability in db-test afterwards. The guard
   * REPORTED the state it existed to prevent.
   *
   * That is the difference between a guard and a decoration restated at the level of a write: a
   * check after an unconditional write can only ever describe the damage. Inside a transaction the
   * throw rolls the grants back, so the only states that survive are "exactly the intended set" and
   * "nothing changed".
   *
   * ## MEASURED, not assumed: this role holds EXACTLY these codes and no others
   *
   * The check this replaces demanded exactly ONE and said in its own message: "if that is changing,
   * change this check deliberately." This is that deliberate change — item (b) widened the set from
   * the dashboard alone to the dashboard plus self-administration.
   *
   * It compares the SET and not the COUNT, and that distinction was demonstrated rather than
   * argued: with the check reduced to a count, a swapped-in `customer.create` was accepted and
   * granted. A count is satisfied by any set of that size,
   * including one containing a brokerage capability. (This said "seven" until 2026-10-19; the set is
   * ELEVEN today, and the argument never depended on the number — which is why it no longer states one.)
   */
  await prisma.$transaction(async (tx) => {
    for (const permission of permissions) {
      const alreadyGranted = await tx.rolePermission.findFirst({
        where: { roleId: role.id, permissionId: permission.id },
      });
      if (!alreadyGranted) {
        await tx.rolePermission.create({
          data: {
            organizationId: PROVIDER_ORGANIZATION_ID,
            roleId: role.id,
            permissionId: permission.id,
          },
        });
      }
    }

    const grantedCodes = (
      await tx.rolePermission.findMany({
        where: { roleId: role.id },
        select: { permission: { select: { code: true } } },
      })
    )
      .map((g) => g.permission.code)
      .sort();
    if (grantedCodes.join(",") !== expectedCodes.join(",")) {
      throw new Error(
        `PLATFORM_OPERATOR holds [${grantedCodes.join(", ")}]; it must hold exactly [${expectedCodes.join(", ")}]. The provider administers ITSELF and reads the dashboard — it holds no brokerage capability at all. If that is changing, change this list deliberately. (No grant was written: this check runs inside the same transaction.)`,
      );
    }
  });

  console.log(
    `Seeded the PROVIDER organization and its PLATFORM_OPERATOR role (${PROVIDER_CODES.length} permissions: ${expectedCodes.join(", ")}).`,
  );
  /*
   * ITEM 1 HALF B — the provider gets a default Branch and Department like every other organization.
   *
   * `provision-user.dto.ts` makes both flatly required, so without these rows the provider's own
   * `/settings/users` meets two empty mandatory dropdowns and cannot create a single user. That is
   * the deadlock item 1 is about, and the provider meets it first because on a fresh database it is
   * one of only two organizations that exist.
   *
   * OUTSIDE the `!existing` branch, and that placement is a correction worth keeping: the first
   * version sat inside it, so an ALREADY-SEEDED database never got the rows — which is every
   * database that matters, including the owner's dev. Measured: a re-seed of db-test created nothing
   * and the provider still had zero of each. `ensureDefaultOrgUnits` is idempotent by COUNT, so
   * running it unconditionally creates the defaults exactly where there are none and leaves a
   * renamed or retired structure alone.
   */
  // (Item 1 half B is handled by `ensureDefaultOrgUnitsForEveryOrganization` below, which sweeps
  //  every organization rather than naming two ids. See its header.)
}

/**
 * MODULE 0-ب ITEM (a) — the provider's own sign-in, with NO PASSWORD ANYWHERE.
 *
 * Item (j) created the provider organization and its role and stopped there, so the dashboard had
 * no hand-walkable path at all: nobody could sign in as the operator, and nobody in that
 * organization holds `user.manage`, so no account could be provisioned from inside the application
 * either. This closes that.
 *
 * ## THE PASSWORD DOES NOT EXIST — it is not withheld, it is never created
 *
 * `User.passwordHash` is NOT NULL, so the row needs *something*. It gets the hash of 32 random
 * bytes that are discarded in the same expression: nothing can present the plaintext because
 * nothing ever held it. Not in this file, not in the environment, not in the seed's output.
 *
 * That is stronger than a generated-and-printed password, and it is the owner's instruction: the
 * provider is never handed a password, and sets their own.
 *
 * ## HOW THE PROVIDER ACTUALLY GETS IN, through the EXISTING flow
 *
 * `POST /auth/forgot-password` -> the emailed link -> `POST /auth/reset-password` -> sign in ->
 * enrol TOTP at /settings/security.
 *
 * Measured rather than assumed, because the brief asked for the measurement if the existing path
 * could NOT be reused:
 *
 *   * `forgotPassword` resolves the account with `findByEmailAcrossOrganizations` inside
 *     `runUnscoped("auth-bootstrap")` and then adopts the user's own organization, so a PROVIDER
 *     user is found exactly like any office user — tenancy is no obstacle.
 *   * `resetPassword` looks the token up unscoped too.
 *   * MFA is already FORCED, by nothing more than the schema: `Role.requiresMfaAlways` defaults to
 *     `true` (Phase 2 made both MFA attributes default to the STRICT value), and the
 *     PLATFORM_OPERATOR role carries it.
 *   * `requiresHardwareToken` also defaults true and does NOT block: `mfaPolicySatisfied` returns
 *     `user.mfaEnabled && !requiresHardwareToken`, and its own comment says the flag is surfaced
 *     as a banner because WebAuthn is not implemented. So TOTP enrolment is reachable.
 *
 * So no second enrolment path is built, and none is needed.
 *
 * ## WHY NO RESET LINK IS PRINTED HERE
 *
 * Generating one in the seed would put a live credential-equivalent in script output and in every
 * terminal scrollback that ever ran it, to save one click. The account exists; the owner uses the
 * ordinary "forgot password" path, which is also the path they will use the next time they need it.
 *
 * ## THE ADDRESS IS CONFIGURABLE AND DEFAULTS TO A NON-PERSONAL ONE
 *
 * `PROVIDER_ADMIN_EMAIL` overrides it. The default is deliberately not a real person's address: a
 * personal email committed to a seed file is in git history for good, and this file is public.
 *
 * ## INSIDE `SEED_SAMPLE_DATA`, like the organization it belongs to
 *
 * A seeded operator account on a production database is a credential nobody asked for. The
 * migration that created the type says the same thing in its own words: the dashboard is
 * unreachable until somebody deliberately creates the operator.
 */
/**
 * 🔴 THE PROVIDER OPERATOR'S DISPLAYED NAME — WALK FINDING O1, PATTERN ن٦.
 *
 *   > «الشريط العلوي يكتب «Platform Operator» و«PO» بالإنجليزي في الواجهة العربية.»
 *
 * And the screen was right: that WAS the account's name. `AppNavbar` renders `user.fullName` and
 * derives the avatar's initials from it, so a row seeded «Platform Operator» puts English in the
 * top bar of every provider screen and «PO» in the circle beside it — in an Arabic-first product,
 * on the one account the platform's own staff sign in to.
 *
 * ⛔ AND THE WORDS ARE NOT WRITTEN HERE. «مشغّل المنصّة» already ships, in `company.ts`'s own
 * sentence about this very referent — *«هذه هي البيانات التي سجّلها مشغّل المنصّة عن شركتكم»* — so
 * this is a shipped phrase used for the thing it already names, which is what decision 180
 * ruling 1 leaves the engineer. ⚠️ It is also exactly what the English said: the account's name
 * IS its role, in both languages now.
 *
 * ⛔ AND IT IS THE PROVIDER ORGANIZATION ONLY. No brokerage office has such an account, so
 * decision 131 is untouched and no grant moves.
 */
const PROVIDER_OPERATOR_DISPLAY_NAME = "مشغّل المنصّة";

/** What the seed used to write, and the ONLY value the correction below will overwrite. */
const PROVIDER_OPERATOR_LEGACY_NAME = "Platform Operator";

async function ensureProviderAdminUser(): Promise<void> {
  const email = process.env.PROVIDER_ADMIN_EMAIL ?? "operator@ibms.local";

  const existing = await prisma.user.findUnique({
    where: {
      organizationId_email: {
        organizationId: PROVIDER_ORGANIZATION_ID,
        email,
      },
    },
  });

  // IDEMPOTENT, and the branch matters: re-running the seed must never reset a password the owner
  // has already chosen. An upsert with a fresh random hash in its `update` would silently lock
  // them out on every re-seed.
  if (existing) {
    /*
     * ⚠️ ONE NARROW CORRECTION, AND IT FIRES ONLY WHILE THE STORED NAME IS STILL OURS.
     *
     * A database seeded before walk finding O1 holds «Platform Operator», which this seed wrote.
     * ⛔ The branch is keyed on that EXACT value, so a name the owner or an operator has since
     * chosen is never touched — the same shape message 77's `legalBasis` correction uses, and
     * for the same reason: a seed that overwrote a human's edit would be worse than the defect.
     *
     * ⛔ AND THE PASSWORD IS STILL UNTOUCHED. The sentence below said so and still has to be
     * true; nothing here reads, writes or resets a credential.
     */
    if (existing.fullName === PROVIDER_OPERATOR_LEGACY_NAME) {
      await prisma.user.update({
        where: { id: existing.id },
        data: { fullName: PROVIDER_OPERATOR_DISPLAY_NAME },
      });
      console.log(
        `Provider operator ${email} — display name corrected to Arabic (walk finding O1). Password untouched.`,
      );
      return;
    }
    console.log(
      `Provider operator ${email} already exists — password untouched.`,
    );
    return;
  }

  // 32 random bytes, hashed, and the plaintext is discarded in the same expression. There is no
  // variable holding it and no way to recover it: the account is unusable until the owner sets
  // their own password through the reset flow.
  const unusablePassword = randomBytes(32).toString("hex");
  const passwordHash = await bcrypt.hash(unusablePassword, 12);

  const role = await prisma.role.findUnique({
    where: {
      organizationId_name: {
        organizationId: PROVIDER_ORGANIZATION_ID,
        name: "PLATFORM_OPERATOR",
      },
    },
  });
  if (!role) {
    throw new Error(
      "PLATFORM_OPERATOR does not exist, so the provider operator cannot be given the one role it needs. ensureProviderOrganization() must run first.",
    );
  }

  const user = await prisma.user.create({
    data: {
      organizationId: PROVIDER_ORGANIZATION_ID,
      email,
      fullName: PROVIDER_OPERATOR_DISPLAY_NAME,
      passwordHash,
      // FALSE on purpose. `mustChangePassword` is for an administrator who HANDED somebody a
      // password and wants it changed on first use. Nobody was handed anything here — the account
      // has no usable password at all, so the forced-change prompt would be a second gate in front
      // of a door that is already locked.
      mustChangePassword: false,
      languagePreference: "AR",
    },
  });

  await prisma.userRoleAssignment.create({
    data: {
      organizationId: PROVIDER_ORGANIZATION_ID,
      userId: user.id,
      roleId: role.id,
    },
  });

  console.log(
    `Seeded the provider operator ${email} with NO usable password. ` +
      `Sign in by requesting a password reset for that address — nothing here knows a password, ` +
      `and MFA is forced by the PLATFORM_OPERATOR role.`,
  );
}

async function ensureSystemAccount(): Promise<void> {
  // `User.email` is unique per organization now, not globally (spec §3.2), so
  // the upsert keys on the compound constraint rather than on email alone.
  await prisma.user.upsert({
    where: {
      organizationId_email: {
        organizationId: DEFAULT_ORGANIZATION_ID,
        email: SYSTEM_ACCOUNT_EMAIL,
      },
    },
    update: {},
    create: {
      organizationId: DEFAULT_ORGANIZATION_ID,
      /*
       * 🔴 OWNER DECISION 214, ANSWER 15 — THE SYSTEM ACCOUNT'S NAME, IN ARABIC.
       *
       * It read «IBMS System (scheduled jobs)» and appears in the «المستخدِم» column beside
       * every line a scheduled job writes — so an Arabic reader of the audit trail met an
       * English name on rows nobody can edit. ⛔ Her words, not a translation of mine.
       */
      fullName: "حساب النظام (المهام التلقائية)",
      email: SYSTEM_ACCOUNT_EMAIL,
      passwordHash: "disabled-service-account-no-password-login",
      isActive: false,
    },
  });
  console.log("Seeded system service account.");
}

/**
 * Backlog A.2 — the BOOTSTRAP ADMINISTRATOR.
 *
 * `ensureSampleUsers()` below seats one login-capable account per role, but
 * it is gated on `NODE_ENV !== 'production'`. A production seed therefore
 * produced a database with the full 11-role catalogue and permission grid and
 * NOT ONE user able to use it — and since role assignment is itself gated by
 * `user.manage` (SYSTEM_SECURITY_ADMINISTRATOR only), there was no way in.
 *
 * This closes that: when `BOOTSTRAP_ADMIN_EMAIL` and
 * `BOOTSTRAP_ADMIN_PASSWORD` are both set, seed a single
 * SYSTEM_SECURITY_ADMINISTRATOR who can then provision everyone else through
 * `POST /admin/users`. Deliberately opt-in via environment rather than a
 * hardcoded default account — a well-known admin credential shipped in a
 * repo is exactly the finding `sensitive-data-handling.md` exists to prevent.
 *
 * Idempotent: an existing account keeps its current password (this never
 * resets a live credential), and its existing role grant is left exactly as
 * it is. A grant that has been REVOKED is NOT restored — the seed throws
 * instead, because re-granting it would silently undo an offboarding on the
 * next routine deploy. See the check below.
 *
 * NOTE: the account is created with `mfaEnabled` at its schema default. A
 * break-glass administrator should enrol MFA immediately after first login.
 */
async function ensureBootstrapAdmin(
  roleIdByName: Map<string, string>,
): Promise<void> {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!email || !password) {
    if (!SEED_SAMPLE_DATA) {
      console.warn(
        "No BOOTSTRAP_ADMIN_EMAIL/BOOTSTRAP_ADMIN_PASSWORD set and sample users are skipped outside dev — this database will have NO user able to sign in. Set both and re-run `npm run db:seed`.",
      );
    }
    return;
  }

  const violations = validatePasswordPolicy(password);
  if (violations.length > 0) {
    throw new Error(
      `BOOTSTRAP_ADMIN_PASSWORD does not satisfy the Part 10.1 password policy: ${violations.join("; ")}`,
    );
  }

  const roleId = roleIdByName.get(RoleName.SYSTEM_SECURITY_ADMINISTRATOR);
  if (!roleId) {
    throw new Error(
      "SYSTEM_SECURITY_ADMINISTRATOR role was not seeded — is it missing from seed-data/roles.ts?",
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);
  // Per-organization uniqueness (spec §3.2) — see ensureSystemAccount().
  const existing = await prisma.user.findUnique({
    where: {
      organizationId_email: {
        organizationId: DEFAULT_ORGANIZATION_ID,
        email,
      },
    },
  });
  const user = existing
    ? existing
    : await prisma.user.create({
        data: {
          organizationId: DEFAULT_ORGANIZATION_ID,
          /* 🔴 OWNER DECISION 214, ANSWER 15 — «حساب التأسيس» for the bootstrap administrator. */
          fullName: "حساب التأسيس",
          email,
          passwordHash,
          passwordUpdatedAt: new Date(),
        },
      });

  // The grant is created ONLY for a new account, and a REVOKED grant on an
  // existing one is refused loudly rather than quietly restored.
  //
  // This used to `upsert(..., update: { revokedAt: null })` on every seed run.
  // BOOTSTRAP_ADMIN_EMAIL/PASSWORD normally stay set in the deployment
  // environment and `npm run db:seed` is a routine step alongside migrations,
  // so an operator who offboarded the shared break-glass account by revoking
  // its SYSTEM_SECURITY_ADMINISTRATOR grant got it SILENTLY re-granted on the
  // next deploy — with no AuditLogEntry, because the seed writes Prisma
  // directly. A revocation that undoes itself is not a revocation.
  // Newest grant first: with the partial UNIQUE a (user, role) pair may now
  // carry a history of revoked rows alongside at most one active one.
  const grant = await prisma.userRoleAssignment.findFirst({
    where: { userId: user.id, roleId },
    orderBy: { grantedAt: "desc" },
  });

  if (grant?.revokedAt) {
    throw new Error(
      `Bootstrap administrator ${email} exists but its SYSTEM_SECURITY_ADMINISTRATOR grant was REVOKED on ${grant.revokedAt.toISOString()}. Refusing to silently restore it — that would undo a deliberate offboarding. Either unset BOOTSTRAP_ADMIN_EMAIL/BOOTSTRAP_ADMIN_PASSWORD, or re-grant the role deliberately through POST /admin/users/:id/roles so the action is audited.`,
    );
  }

  if (!grant) {
    await prisma.userRoleAssignment.create({
      data: {
        organizationId: DEFAULT_ORGANIZATION_ID,
        userId: user.id,
        roleId,
      },
    });
  }

  console.log(
    existing
      ? `Bootstrap administrator ${email} already exists — password left unchanged, existing role grant untouched.`
      : `Seeded bootstrap administrator ${email}.`,
  );
}

/**
 * MODULE 0-ب — THE SHIPPED RETENTION TEMPLATE, across EVERY brokerage office.
 *
 * ## IT IS A SWEEP NOW, AND THAT IS A RECORDED RULE RATHER THAN A PREFERENCE
 *
 * This wrote to `DEFAULT_ORGANIZATION_ID` alone. That is the defect class this repository has paid
 * for twice: *the seed grants to the DEFAULT office only, so anything added after an office was
 * created never reaches that office* — which is how office B's administrator role sat four grants
 * behind with nothing warning about it. The template SHIPS, so it reaches every office, and the
 * shape is `organization.findMany()` the way `ensureDefaultOrgUnitsForEveryOrganization` and
 * `ensureJordanFixedHolidays` already do it.
 *
 * NOT inside an `if (!existing)` branch, for the same recorded reason: that is exactly why item 1
 * half (b) produced zero branches and zero departments for days while nothing failed.
 *
 * ## WHAT IT WILL AND WILL NOT OVERWRITE — the half that matters
 *
 * The CREATE writes the template. The UPDATE writes **nothing at all**.
 *
 * An office's retention period is its own compliance decision, often confirmed by its own lawyer.
 * Upserting the template over it on the next seed run would silently replace a confirmed period
 * with our blank — destroying a legal decision and leaving the category inert, which is the worst
 * available outcome for a control whose whole purpose is to be trustworthy. The template is a
 * STARTING POINT (decision 80: the office grants, edits and revokes freely), not a thing we keep
 * re-asserting.
 *
 * The consequence is stated rather than left implicit: a category added to the template later does
 * reach existing offices (the create fires for a name they do not have), and a WORDING change to an
 * existing row's `legalBasis` does NOT. That is the right trade — the first is a new capability, the
 * second would be us editing the office's own record.
 */
/**
 * 🔴 THE OPENINGS OF EVERY `legalBasis` THIS FILE HAS EVER SHIPPED — walk finding M16.
 *
 * A stored basis starting with one of these has never been edited by the office, so correcting it
 * corrects OUR OWN TEXT. ⛔ Prefixes rather than whole strings: the English notes were hundreds of
 * characters and pasting them here would make this list the second home for text we are removing.
 *
 * ⚠️ THE ARABIC OPENINGS ARE IN IT TOO, which is what makes the correction IDEMPOTENT: a row this
 * branch has already fixed starts with «يحكم هذه الفئة» or «لا حدَّ قانونيّاً» and is rewritten to
 * the same value, so a second seed run is a no-op rather than a row it declines to touch.
 */
const SHIPPED_LEGAL_BASIS_PREFIXES: readonly string[] = [
  "A STATUTORY FLOOR GOVERNS THIS CATEGORY",
  "NO STATUTORY FLOOR IS DECIDED FOR THIS CATEGORY",
  "DRAFT, UNCONFIRMED",
  "يحكم هذه الفئة",
  "لا حدَّ قانونيّاً",
  "لم تُحدَّد",
];

/** The figure `AuditLogEntry` shipped with and that no article supports. ⛔ Named, not written as
 *  120 at the comparison, so the one place it appears is the one place it means something. */
const UNSOURCED_AUDIT_LOG_MONTHS = 120;

async function ensureRetentionSchedule(): Promise<void> {
  const offices = await prisma.organization.findMany({
    where: { type: "BROKERAGE_OFFICE" },
    select: { id: true, subdomain: true },
  });
  let created = 0;
  let kept = 0;
  let corrected = 0;
  for (const office of offices) {
    for (const item of RETENTION_TEMPLATE_SEED) {
      const existing = await prisma.retentionScheduleItem.findUnique({
        where: {
          organizationId_recordCategory: {
            organizationId: office.id,
            recordCategory: item.recordCategory,
          },
        },
        select: { id: true },
      });
      if (existing) {
        /*
         * 🔴 ONE NARROW CORRECTION, AND IT IS THE ONLY THING THIS SEED EVER WRITES OVER AN
         * EXISTING ROW — WALK FINDING M16, 22 DECEMBER 2026.
         *
         * ## Why the rule above had to be bent exactly this far
         *
         * The paragraph over this function says a wording change to an existing `legalBasis` does
         * NOT reach an office, and calls that «the right trade — the second would be us editing
         * the office's own record». That reasoning holds for a basis an OFFICE wrote. It does not
         * hold for one WE shipped: the coordinator read our own English engineer note on the
         * owner's screen —
         *
         *     DRAFT, UNCONFIRMED — no specific figure is cited anywhere in ibms-brain/meta…
         *
         * — and without this branch she re-seeds, the note stays, and the repair reaches only
         * offices created after it. ⛔ A fix that lands on nobody's database is not a fix.
         *
         * ## ⚠️ IT TOUCHES A ROW ONLY WHILE THE ROW IS STILL OURS
         *
         * `SHIPPED_LEGAL_BASIS_PREFIXES` are the openings of the strings THIS FILE used to write.
         * A row whose basis still starts with one of them has never been edited by the office, so
         * replacing it replaces our own text. ⛔ A row the office has written is left exactly as
         * it is — and that is checked by the prefix, not by a timestamp, because an office may
         * legitimately have confirmed a period without touching the basis.
         *
         * ## ⛔ AND THE PERIOD MOVES ONLY FOR THE ONE UNSOURCED FIGURE
         *
         * `AuditLogEntry` shipped with **120 months** and no article supporting it. The owner's
         * answer on 22 December: «لا مصدر معتمَد. تبقى غير محدَّدة». It is cleared only while it
         * is still exactly 120 AND nobody has confirmed it — a confirmed period is a legal
         * decision somebody made and this seed does not undo one.
         */
        const stale = await prisma.retentionScheduleItem.findUnique({
          where: { id: existing.id },
          select: {
            legalBasis: true,
            retentionPeriodMonths: true,
            confirmedByLegalCounselAt: true,
          },
        });
        /* ⚠️ `!== item.legalBasis` IS PART OF THE CONDITION, not a nicety: without it every run
           reports «18 corrected» while writing the values that were already there, and a count
           that never falls to zero is a count nobody reads. */
        const basisIsStillOurs =
          stale !== null &&
          stale.legalBasis !== null &&
          stale.legalBasis !== item.legalBasis &&
          SHIPPED_LEGAL_BASIS_PREFIXES.some((prefix) =>
            stale.legalBasis!.startsWith(prefix),
          );
        const unsourcedFigureStands =
          stale !== null &&
          item.recordCategory === "AuditLogEntry" &&
          stale.retentionPeriodMonths === UNSOURCED_AUDIT_LOG_MONTHS &&
          stale.confirmedByLegalCounselAt === null;
        if (basisIsStillOurs || unsourcedFigureStands) {
          await prisma.retentionScheduleItem.update({
            where: { id: existing.id },
            data: {
              ...(basisIsStillOurs ? { legalBasis: item.legalBasis } : {}),
              ...(unsourcedFigureStands
                ? { retentionPeriodMonths: item.retentionPeriodMonths }
                : {}),
            },
          });
          corrected += 1;
          continue;
        }
        kept += 1;
        continue;
      }
      await prisma.retentionScheduleItem.create({
        data: {
          organizationId: office.id,
          recordCategory: item.recordCategory,
          retentionPeriodMonths: item.retentionPeriodMonths,
          legalBasis: item.legalBasis,
        },
      });
      created += 1;
    }
  }
  const floored = RETENTION_TEMPLATE_SEED.filter(
    (i) => i.retentionPeriodMonths === null,
  ).length;
  console.log(
    `Seeded ${created} retention schedule item(s) across ${offices.length} brokerage office(s) ` +
      `(${kept} already present and LEFT UNTOUCHED — an office's period is its own decision; ` +
      `${corrected} corrected, which is ONLY ever our own shipped wording or the one unsourced ` +
      `AuditLogEntry figure — walk finding M16). ` +
      `${floored} of ${RETENTION_TEMPLATE_SEED.length} template categories ship with NO period ` +
      `because a statutory floor governs them: the office sets its own above the floor.`,
  );
}

/**
 * Part B / Part 11.2 — bilingual document templates (quotation comparison,
 * proposal forms, ...). `DocumentTemplate` has no unique constraint on
 * `templateType` (a future version-history use might want more than one row
 * per type), so this upserts by hand via findFirst, same as
 * `ensureRetentionSchedule()`.
 */
async function ensureDocumentTemplates(): Promise<void> {
  for (const template of DOCUMENT_TEMPLATES) {
    const existing = await prisma.documentTemplate.findFirst({
      where: { templateType: template.templateType },
    });
    if (existing) {
      await prisma.documentTemplate.update({
        where: { id: existing.id },
        data: {
          nameEn: template.nameEn,
          nameAr: template.nameAr,
          bodyEn: template.bodyEn,
          bodyAr: template.bodyAr,
        },
      });
    } else {
      await prisma.documentTemplate.create({
        data: { organizationId: DEFAULT_ORGANIZATION_ID, ...template },
      });
    }
  }
  console.log(`Seeded ${DOCUMENT_TEMPLATES.length} document template(s).`);
}

/**
 * Part B — "sample insurers". Dev/demo-only fictional insurer master data
 * (see seed-data/insurers.ts). Skipped entirely once created — `Insurer`
 * has no unique key to upsert nested `products`/`agreements` against
 * without either duplicating them or hand-rolling per-child reconciliation,
 * neither of which is worth it for sample data.
 *
 * Part I §5 (Phase 3 step 10): the company's IDENTITY is now global
 * (`InsurerMaster`, shared by every office) and only this office's
 * relationship with it is tenant-scoped. The master is upserted on its unique
 * legal name — a second office seeded later must attach to the SAME master,
 * not mint a rival copy of the same company, which is the whole point of the
 * split.
 */
async function ensureSampleInsurers(): Promise<void> {
  let created = 0;
  for (const insurer of SAMPLE_INSURERS) {
    const master = await prisma.insurerMaster.upsert({
      where: { legalName: insurer.name },
      update: {},
      create: {
        legalName: insurer.name,
        legalNameAr: insurer.nameAr,
        linesOffered: [
          ...new Set(insurer.products.map((p) => p.insuranceLine)),
        ].sort(),
      },
    });
    const existing = await prisma.insurer.findFirst({
      where: {
        organizationId: DEFAULT_ORGANIZATION_ID,
        insurerMasterId: master.id,
      },
    });
    if (existing) {
      /*
       * MODULE 0-ب ITEM (e) — THE ONE FIELD THIS SEED UPDATES ON AN EXISTING ROW, and why.
       *
       * `Insurer_rating_carries_its_date` is `NOT VALID` because the three sample insurers already
       * carried a rating when the date column was added. Leaving them that way ships a declared rule
       * with three standing exceptions; a migration backfilling a date would invent an unsourceable
       * fact. Giving a SAMPLE row a sample date invents nothing — its rating says "(sample rating)" in
       * its own value — so the repair belongs here, and the `VALIDATE CONSTRAINT` migration that
       * follows can then hold for every row.
       *
       * Scoped to the one field deliberately: this branch must not become a general "refresh the
       * sample insurers" path, which would overwrite whatever an office has since recorded about a
       * counterparty it genuinely uses.
       */
      if (existing.financialStrengthRatingAsOf === null) {
        await prisma.insurer.update({
          where: { id: existing.id },
          data: {
            financialStrengthRating: insurer.financialStrengthRating,
            financialStrengthRatingAsOf: new Date(
              `${insurer.financialStrengthRatingAsOf}T00:00:00.000Z`,
            ),
          },
        });
      }
      continue;
    }
    await prisma.insurer.create({
      data: {
        organizationId: DEFAULT_ORGANIZATION_ID,
        insurerMasterId: master.id,
        // Part I §10.2 — three distinct contacts, not one generic one. The
        // sample data carries an address for each.
        rfqContactEmail: insurer.contactEmail,
        rfqContactPhone: insurer.contactPhone,
        claimsContactEmail: insurer.claimsContact,
        underwriterContact: insurer.underwriterContact,
        creditTermsDays: insurer.creditTermsDays,
        financialStrengthRating: insurer.financialStrengthRating,
        // THE PAIR, because `Insurer_rating_carries_its_date` refuses either half alone. Writing the
        // rating without it here would make a fresh seed fail on its own constraint — and the field
        // is OPTIONAL in Prisma's input type, so the compiler cannot ask for it. Caught by reading
        // the create path after patching the update path, not by a failing typecheck.
        financialStrengthRatingAsOf: new Date(
          `${insurer.financialStrengthRatingAsOf}T00:00:00.000Z`,
        ),
        // InsurerProduct and InsurerAgreement are tenant-scoped in their
        // own right (spec §3.2 — so RLS can enforce them independently in
        // Phase 2, not only transitively through the parent Insurer).
        products: {
          create: insurer.products.map((product) => ({
            organizationId: DEFAULT_ORGANIZATION_ID,
            ...product,
          })),
        },
        /*
         * MODULE 5 — `InsurerSlaAgreement` was retired into `InsurerAgreement` (migration
         * `20270120120000`). The sample's quote-response figure is the ONE term seeded, because
         * it is the one the retired table held that anything read; ⛔ no remittance period, credit
         * ceiling or settlement cycle is seeded for a sample company («ولا تُزرَع ٣٠ يوماً»).
         */
        agreements: {
          create: [
            {
              organizationId: DEFAULT_ORGANIZATION_ID,
              quoteResponseDays: insurer.quoteResponseDays,
              changeNote: "Sample figure, seeded.",
            },
          ],
        },
      },
    });
    created += 1;
  }
  console.log(
    `Seeded ${created} sample insurer(s) (${SAMPLE_INSURERS.length - created} already present).`,
  );
}

/**
 * Part B — "a sample user per role". Dev/demo-only login-capable accounts,
 * one per `RoleName` (see seed-data/sample-users.ts). Requires
 * `roleIdByName` from the roles seeded earlier in `main()`.
 */
async function ensureSampleUsers(
  roleIdByName: Map<string, string>,
): Promise<void> {
  const passwordHash = await bcrypt.hash(SAMPLE_USER_PASSWORD, 12);

  for (const sampleUser of SAMPLE_USERS) {
    const user = await prisma.user.upsert({
      where: {
        organizationId_email: {
          organizationId: DEFAULT_ORGANIZATION_ID,
          email: sampleUser.email,
        },
      },
      update: { fullName: sampleUser.fullName },
      create: {
        organizationId: DEFAULT_ORGANIZATION_ID,
        fullName: sampleUser.fullName,
        email: sampleUser.email,
        passwordHash,
      },
    });

    const roleId = roleIdByName.get(sampleUser.role);
    if (!roleId) {
      throw new Error(
        `Sample user "${sampleUser.email}" references role "${sampleUser.role}", which was not seeded — is it missing from seed-data/roles.ts?`,
      );
    }
    const activeGrant = await prisma.userRoleAssignment.findFirst({
      where: { userId: user.id, roleId, revokedAt: null },
    });
    if (!activeGrant) {
      await prisma.userRoleAssignment.create({
        data: {
          organizationId: DEFAULT_ORGANIZATION_ID,
          userId: user.id,
          roleId,
        },
      });
    }
  }
  console.log(`Seeded ${SAMPLE_USERS.length} sample user(s), one per role.`);
}

/**
 * Part B — "Seed data: the 11 roles + the full permission grid". Idempotent
 * (upsert-based) so it's safe to re-run in CI/dev without duplicating rows
 * or clobbering roles/permissions added by hand since the last run.
 */
/**
 * Seeds the configurable SLA policies that replace the hard-coded
 * `SLA_REGISTRY` as the runtime source of every deadline.
 *
 * Seeded ACTIVE, because the values are the ones the system has been using all
 * along — this is a migration of where they LIVE, not a change to what they
 * are. A deployment that seeds and changes nothing behaves exactly as before.
 *
 * IDEMPOTENT AND NON-DESTRUCTIVE. An existing policy is left completely
 * untouched: once Compliance has edited a duration or re-cited a source, a
 * later `npm run db:seed` (a routine step alongside migrations) must not
 * silently revert it. That is the same failure the bootstrap-administrator
 * grant had — a change that undoes itself on the next deploy is not a change.
 * Only genuinely NEW policy codes are inserted.
 *
 * The five entries whose registry citation reads "DRAFT, UNSOURCED" seed as
 * INTERNAL_POLICY, and three business-process targets as OPERATIONAL. Only
 * figures traceable to a governing document section seed as REGULATORY — and
 * the DB CHECK refuses that classification without a named instrument, so this
 * cannot drift into over-claiming.
 */
async function ensureSlaPolicies(): Promise<void> {
  // The scheduled-jobs service account owns the seeded baseline — these
  // policies were not authored by any human operator, and attributing them to
  // one would be a small lie in an audit-relevant field.
  const systemUser = await prisma.user.findUnique({
    where: {
      organizationId_email: {
        organizationId: DEFAULT_ORGANIZATION_ID,
        email: SYSTEM_ACCOUNT_EMAIL,
      },
    },
    select: { id: true },
  });
  if (!systemUser) {
    throw new Error(
      "System service account missing — ensureSystemAccount() must run before ensureSlaPolicies().",
    );
  }

  const existing = new Set(
    (
      await prisma.slaPolicy.findMany({
        // THIS office's rows: a code another office already holds must not hide it from this one.
        // Without the filter a migration that gave the registered offices a new duration left the
        // seeded office with none, and its first mandate was refused for having no period.
        where: { organizationId: DEFAULT_ORGANIZATION_ID },
        select: { policyCode: true },
      })
    ).map((p) => p.policyCode),
  );

  let created = 0;
  for (const seed of SLA_POLICY_SEEDS) {
    if (existing.has(seed.policyCode)) continue;
    await prisma.slaPolicy.create({
      data: {
        organizationId: DEFAULT_ORGANIZATION_ID,
        policyCode: seed.policyCode,
        policyName: seed.policyName,
        processType: seed.processType,
        description: seed.description,
        durationValue: seed.durationValue,
        durationUnit: seed.durationUnit,
        calendarType: seed.calendarType,
        /*
         * 🔴 WHOSE DAYS THIS DEADLINE COUNTS ON — owner decision 200 ruling 4, message 73 row 12.
         *
         * `SlaPolicy.calendarOwner` has **no column default**, deliberately: a default would answer
         * the question on the office's behalf, which is the state that row was fixing. ⟶ So every
         * writer has to answer it, and this seed is a writer — it created twenty policies and named
         * nobody, so `tsc -p tsconfig.seed.json` refused the file and **the seed could not run at
         * all**. CI read that as four failed steps and a `/rbac/roles` 403, because the role grid
         * is seeded by the script that would not compile.
         *
         * ⚠️ AND THE RULE IS THE MIGRATION'S, DERIVED RATHER THAN RETYPED.
         * `20270107100000_module_2_organisation_calendars` back-filled the existing rows with
         * exactly this expression (`CONTINUOUS_24_7` → `CALENDAR_DAYS`, everything else → `OFFICE`).
         * Writing a per-row list here instead would be a second home for one rule, free to drift —
         * which is the «a migration and a seed that disagree about one table» defect this same
         * message already recorded for the holiday rows, where each half was correct on its own.
         *
         * ⛔ AND NOTHING IS SEEDED `COUNTERPARTY`, for the migration's own stated reason: that is a
         * statement about whose deadline it is, and neither a migration nor a seed has standing to
         * make it. It is set by a person, on the durations screen.
         */
        /*
         * ⚠️ ONE ROW IS `COUNTERPARTY`, AND IT HAS A DECISION BEHIND IT (module 5, 2026-12-24).
         * `rfq_quote_response` is the insurer's answer to a request for quotes, which decision 200
         * ruling 2 settles by name — «ومهلةُ ردِّها تُعَدُّ على أيامِها هي لا أيامِ المكتب» — and
         * which the RFQ follow-up has counted on the insurer's week since module 2. So this is the
         * row stating what the code already does, not a seed deciding whose deadline something is.
         * Migration `20270120130000` writes the same value for every office that predates it.
         */
        calendarOwner:
          seed.processType === "rfq_quote_response"
            ? "COUNTERPARTY"
            : seed.calendarType === "CONTINUOUS_24_7"
              ? "CALENDAR_DAYS"
              : "OFFICE",
        sourceType: seed.sourceType,
        sourceReference: seed.sourceReference,
        sourceDocument: seed.sourceDocument,
        sourceSection: seed.sourceSection,
        status: "ACTIVE",
        createdByUserId: systemUser.id,
        escalations: {
          create: seed.escalations.map((e) => ({
            // Tenant-scoped in its own right, so RLS can enforce it
            // independently in Phase 2 — not only through the parent policy.
            organizationId: DEFAULT_ORGANIZATION_ID,
            stageOrder: e.stageOrder,
            offsetValue: e.offsetValue,
            offsetUnit: e.offsetUnit,
            escalateTo: e.escalateTo,
          })),
        },
      },
    });
    created += 1;
  }

  const byType = SLA_POLICY_SEEDS.reduce<Record<string, number>>((acc, s) => {
    acc[s.sourceType] = (acc[s.sourceType] ?? 0) + 1;
    return acc;
  }, {});
  console.log(
    `Seeded ${created} new SLA policy/policies (${SLA_POLICY_SEEDS.length} defined, ${existing.size} already present and left untouched). ` +
      `Provenance: ${Object.entries(byType)
        .map(([k, v]) => `${v} ${k}`)
        .join(", ")}.`,
  );
}

/**
 * THE LEGAL-VALUES TABLE's PROVIDER ROWS — OWNER DECISION 123, third form.
 *
 * `organizationId` is left UNSET, so the column default
 * `current_setting('app.current_org_id', true)` yields NULL here: the seed has no office, and NULL
 * is what makes the row the PROVIDER's. The RLS policy granted to the migration/seed role is what
 * permits the write — `FORCE ROW LEVEL SECURITY` makes the table owner subject to its own
 * policies, and `ibms` is neither a superuser nor `BYPASSRLS` (measured), so without that policy
 * this function could not insert a single row.
 *
 * ## IT CREATES AND NEVER UPDATES, WHICH IS THE WHOLE POINT OF THE TABLE
 *
 * A value that MOVED is a NEW row with a new `effectiveFrom`, and the row it supersedes gets an
 * `effectiveTo` — never an edit in place, because criterion 3 is that an old transaction computes
 * at the value in force on ITS day. So a code already present is left exactly as it is, and the
 * figures below changing is a MIGRATION's job, not a re-seed's. Re-running the seed is therefore
 * safe and is a no-op on an existing database, which is what `from-empty.sh` relies on.
 */
async function ensureLegalValues(): Promise<void> {
  const existing = new Set(
    (
      await prisma.legalValue.findMany({
        where: { organizationId: null },
        select: { code: true },
      })
    ).map((v) => v.code),
  );

  let created = 0;
  let rewritten = 0;
  let corrected = 0;
  for (const entry of PROVIDER_LEGAL_VALUES) {
    if (existing.has(entry.code)) {
      /*
       * 🔴 ONE NARROW CORRECTION TO A ROW THAT IS ALREADY THERE — WALK FINDING O4, 22 December
       * 2026. «والمادة «art. 14/c» بالإنجليزي.»
       *
       * ## Why the rule above had to be bent exactly this far
       *
       * This step is idempotent BY CODE and its own line says why: «a value that MOVES is a new
       * row, never an edit». That is right about the FIGURE, and it is not what is being changed.
       * An article REFERENCE is our own transcription of the same article — «art. 14/c» and
       * «المادة ١٤/ج» name one thing — and the Latin spelling was reaching an Arabic reader on the
       * provider's own screen. ⛔ Without this branch the repair lands only on offices created
       * after it, and the owner's own database keeps the English.
       *
       * ## ⚠️ IT TOUCHES A ROW ONLY WHILE THE ROW IS STILL OURS
       *
       * The `art. ` prefix is the opening THIS FILE used to write. A reference somebody has since
       * edited does not start with it and is left exactly as it is. ⛔ And the figure, the
       * instrument, the printed page and both dates are not read, let alone written: this
       * statement names one column.
       */
      if (entry.code === DEEMED_ACCEPTANCE_START_CORRECTION.code) {
        corrected += await correctDeemedAcceptanceStart(entry);
      }
      const stale = await prisma.legalValue.findFirst({
        where: {
          organizationId: null,
          code: entry.code,
          sourceArticle: { startsWith: "art. " },
        },
        select: { id: true },
      });
      if (stale !== null) {
        await prisma.legalValue.update({
          where: { id: stale.id },
          data: { sourceArticle: entry.article },
        });
        rewritten += 1;
      }
      continue;
    }
    if (entry.value === null) {
      // Unreachable: `PROVIDER_LEGAL_VALUES` filters on `owner === "PROVIDER"` and a CHECK
      // constraint refuses a provider row with no figure. Thrown rather than skipped so a
      // catalogue edit that broke the invariant says so instead of seeding fewer rows quietly.
      throw new Error(
        `Legal value "${entry.code}" is PROVIDER-owned with no value. A provider row states a ` +
          `figure the instrument states; a row with no figure belongs to the office.`,
      );
    }
    await prisma.legalValue.create({
      data: {
        code: entry.code,
        name: entry.name,
        kind: entry.kind,
        // One column per shape, and the CHECK refuses the wrong one. The DATE kind is the
        // instrument's own commencement.
        numericValue: entry.kind === "DATE" ? null : entry.value,
        dateValue: entry.kind === "DATE" ? new Date(entry.value) : null,
        sourceType: "INSTRUMENT",
        sourceInstrument: entry.instrument,
        sourceArticle: entry.article,
        sourcePrintedPage: entry.printedPage,
        // Filled only for the one row whose page was not recorded: it says where the figure
        // was read instead, and the CHECK accepts a page-less provider row on that condition.
        sourceReference: entry.sourceReference ?? null,
        // Every CBJ-instrument figure was in force from the day the instrument came into force.
        // The instrument's own commencement row says which day that is, and it is the same date.
        // A figure from another instrument states its own date.
        effectiveFrom: new Date(entry.effectiveFrom ?? "2026-06-24"),
        note: entry.note,
      },
    });
    created += 1;
  }

  console.log(
    `Seeded ${created} new legal value(s) (${PROVIDER_LEGAL_VALUES.length} provider-owned figures defined, ` +
      `${existing.size} already present and left untouched -- a value that MOVES is a new row, ` +
      `never an edit; ${rewritten} had an English article REFERENCE rewritten in Arabic, which is ` +
      `our own transcription of the same article and not a figure -- walk finding O4; ` +
      `${corrected} start date(s) corrected as a RECORDED correction, the wrong row kept and marked).`,
  );
}

/**
 * 🔴 MODULE 19 PART 1 «WHAT IS LEFT» ITEM 3 — THE 14 WORKING DAYS STARTED ON THE DAY THE LAW WAS
 * PUBLISHED (6/5/2026) AND THE LAW APPLIES NINETY DAYS LATER (ARTICLE 1: 4/8/2026).
 *
 * «Correct it as a correction, not a silent edit.» So this is decision 135's correction, done the
 * way `LegalValueRepository.correctInstrumentValue` does it: the wrong row STAYS and is marked
 * (when · by whom · the name as shown), and a new row takes its place pointing back at it. The
 * one difference is the reason for the correction itself — there the FIGURE was mistyped and the
 * start is kept; here the START is what was wrong, so the new row carries the right one.
 *
 * ## ⚠️ IT TOUCHES A ROW ONLY WHILE THE ROW IS STILL OURS
 *
 * The row must be the provider's, uncorrected, and still start on the exact day this repository
 * wrote. A row the operator has since corrected or superseded is left exactly as it is. Run
 * twice, the second run finds nothing: the wrong row is marked and the right one starts on
 * another day.
 *
 * The author is the SYSTEM ACCOUNT, by the name the owner gave it (decision 214 answer 15) —
 * nobody typed this correction on a screen, and the mark must be whole (CHECK
 * `LegalValue_correction_mark_is_whole`).
 */
async function correctDeemedAcceptanceStart(
  entry: (typeof PROVIDER_LEGAL_VALUES)[number],
): Promise<number> {
  const wrong = await prisma.legalValue.findFirst({
    where: {
      organizationId: null,
      code: DEEMED_ACCEPTANCE_START_CORRECTION.code,
      correctedAt: null,
      effectiveTo: null,
      effectiveFrom: new Date(DEEMED_ACCEPTANCE_START_CORRECTION.wrongEffectiveFrom),
    },
  });
  if (wrong === null) return 0;
  const system = await prisma.user.findUnique({
    where: {
      organizationId_email: {
        organizationId: DEFAULT_ORGANIZATION_ID,
        email: SYSTEM_ACCOUNT_EMAIL,
      },
    },
    select: { id: true, fullName: true },
  });
  if (system === null) {
    throw new Error(
      "The system account is missing, so the corrected legal value cannot say who corrected it.",
    );
  }
  await prisma.$transaction(async (tx) => {
    await tx.legalValue.update({
      where: { id: wrong.id },
      data: {
        correctedAt: new Date(),
        correctedByUserId: system.id,
        correctedByNameShown: system.fullName,
        updatedByUserId: system.id,
      },
    });
    await tx.legalValue.create({
      data: {
        organizationId: null,
        code: wrong.code,
        name: wrong.name,
        kind: wrong.kind,
        numericValue: wrong.numericValue,
        dateValue: wrong.dateValue,
        sourceType: wrong.sourceType,
        sourceInstrument: wrong.sourceInstrument,
        sourceArticle: wrong.sourceArticle,
        sourcePrintedPage: wrong.sourcePrintedPage,
        sourceReference: entry.sourceReference ?? wrong.sourceReference,
        effectiveFrom: new Date(DEEMED_ACCEPTANCE_START_CORRECTION.rightEffectiveFrom),
        note: entry.note,
        correctsLegalValueId: wrong.id,
        createdByUserId: system.id,
      },
    });
  });
  return 1;
}

async function main() {
  // MUST be first: every seeded row below carries an organizationId foreign
  // key pointing at this row.
  await ensureDefaultOrganization();
  await ensureSystemAccount();
  await ensureRetentionSchedule();
  await ensureDocumentTemplates();
  await ensureSlaPolicies();
  await ensureLegalValues();

  // Roles are OFFICE-SCOPED now, so every one of these belongs to the default
  // organization and is keyed on `(organizationId, name)` rather than a name
  // that used to be globally unique. This script runs on the RAW client, which
  // nothing tenant-scopes, so the Organization is named explicitly.
  //
  // The legacy eleven are still seeded because they are the DEFAULT office's own
  // roles — the same rows a migrated database already has, so a fresh seed and a
  // migrated database end up indistinguishable. The seed must not start removing
  // them, for the same reason it must not prune grants: people hold them.
  //
  // `OFFICE_ADMINISTRATOR` joins them here, and this is where the rule for a NEW
  // office differs. The approved design gives a brand-new Organization the
  // administrator role and NOTHING ELSE — no business roles at all, its
  // administrator builds whatever the office needs. There is no application path
  // that creates an Organization (verified: the only two writers are this file
  // and `apps/api/scripts/seed-demo.script.ts`), so the rule is encoded as
  // `ensureOfficeAdministrator()` below, called by both writers, plus a test
  // asserting that any Organization without an administrator role is a defect.
  // When org provisioning does land it therefore cannot ship without one.
  for (const role of [...ROLES, OFFICE_ADMINISTRATOR_ROLE]) {
    await prisma.role.upsert({
      where: {
        organizationId_name: {
          organizationId: DEFAULT_ORGANIZATION_ID,
          name: role.name,
        },
      },
      update: {
        description: role.description,
        nameEn: role.nameEn,
        nameAr: role.nameAr,
        // Written on BOTH paths. `Role.requiresMfaAlways`/
        // `requiresHardwareToken` default to the strict value, so a create that
        // omitted them would seed eleven roles that all demand MFA on every
        // login — and an update that omitted them would leave a database
        // migrated before this seed ran disagreeing with a freshly seeded one.
        requiresMfaAlways: role.requiresMfaAlways,
        requiresHardwareToken: role.requiresHardwareToken,
        // Written on the update path too: a database migrated before this seed
        // ran must end up agreeing with a freshly seeded one, and `isSystem`
        // defaults to FALSE on the column (an office's own roles are the common
        // case), so omitting it here would leave the legacy eleven editable on a
        // seeded-from-empty database.
        isSystem: SEEDED_ROLES_ARE_SYSTEM,
      },
      create: {
        organizationId: DEFAULT_ORGANIZATION_ID,
        name: role.name,
        nameEn: role.nameEn,
        nameAr: role.nameAr,
        description: role.description,
        requiresMfaAlways: role.requiresMfaAlways,
        requiresHardwareToken: role.requiresHardwareToken,
        isSystem: SEEDED_ROLES_ARE_SYSTEM,
      },
    });
  }
  console.log(
    `Seeded ${ROLES.length + 1} roles for the default organization (the legacy ${ROLES.length} plus ${OFFICE_ADMINISTRATOR_ROLE.name}).`,
  );

  // Scoped to the default organization for the same reason: on a database that
  // already holds a second office, an unfiltered read would return two roles
  // sharing a name and the Map would silently keep whichever came last.
  const roleIdByName = new Map(
    (
      await prisma.role.findMany({
        where: { organizationId: DEFAULT_ORGANIZATION_ID },
      })
    ).map((r) => [r.name, r.id]),
  );

  for (const permission of PERMISSIONS) {
    const perm = await prisma.permission.upsert({
      where: { code: permission.code },
      update: {
        module: permission.module,
        description: permission.description,
        // Module 0 item (j). On the UPDATE branch too, deliberately: a code whose scope is widened
        // or narrowed in the catalogue must take effect on a re-seed, and a field only written on
        // CREATE is a field that silently keeps its first value forever.
        scope: permission.scope ?? "OFFICE",
        // OWNER DECISION 131. On the UPDATE branch for the same reason, and written as NULL when
        // the catalogue omits it rather than left alone: the catalogue is the authority in BOTH
        // directions, so removing a date here must clear it in the database too. Otherwise a code
        // could carry a mark nobody can find the source of.
        introducedAt: permission.introducedAt
          ? new Date(permission.introducedAt)
          : null,
      },
      create: {
        code: permission.code,
        module: permission.module,
        description: permission.description,
        scope: permission.scope ?? "OFFICE",
        introducedAt: permission.introducedAt
          ? new Date(permission.introducedAt)
          : null,
      },
    });

    for (const roleName of permission.roles) {
      const roleId = roleIdByName.get(roleName);
      if (!roleId) {
        throw new Error(
          `Permission "${permission.code}" references role "${roleName}", which was not seeded — is it missing from seed-data/roles.ts?`,
        );
      }
      // `organizationId` named explicitly: `RolePermission` is tenant-scoped
      // now, and on the raw client the column's default
      // (`current_setting('app.current_org_id', true)`) is NULL, which the
      // composite FK to `Role(id, organizationId)` rejects rather than
      // accepting an unattributed grant. Every `roleId` here came from
      // `roleIdByName`, which is scoped to this same Organization, so the pair
      // always agrees.
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId, permissionId: perm.id } },
        update: {},
        create: {
          organizationId: DEFAULT_ORGANIZATION_ID,
          roleId,
          permissionId: perm.id,
        },
      });
    }
  }
  console.log(`Seeded ${PERMISSIONS.length} permissions.`);

  /*
   * ═══════════════════════════════════════════════════════════════════════════════════════════
   * 🔴 AND A GRANT THE GRID NO LONGER GIVES IS REVOKED — MESSAGE 68 §4, 6 DECEMBER 2026.
   *
   * ## THE DEFECT, MEASURED BY MESSAGE 67-D BEFORE THIS EXISTED
   *
   * Everything above is `upsert`, and until now this file held **zero `deleteMany` and zero
   * `delete`** — a property earlier batches checked deliberately, because it is what makes
   * running the seed against a live office safe. The cost was measured in message 67-D: the
   * role/permission FIXTURE is generated from the DEV database, and it carried
   * `commission-rate.manage` on COMPLIANCE_OFFICER — a grant **owner decision 167/7 removed on
   * 30 November** («الالتزام يرى النسب ولا يغيّرها»). The grid had stopped giving it; the
   * database still held it; and nothing could ever take it back. Dev read **522** grants against
   * a fresh seed's **521**, the difference exactly that one line, and CI's step 29 went red on a
   * fixture that was faithfully reporting a database the seed could not repair.
   *
   * ⟶ So the seed removes a grant that is no longer in the grid. It is the only way a ruling that
   * TAKES a permission away can reach a database that was seeded before it.
   *
   * ## ⛔ AND THE SCOPE IS THE WHOLE OF THE SAFETY, IN FOUR PARTS
   *
   *   1. `organizationId: DEFAULT_ORGANIZATION_ID` — the demo office alone. Another office's
   *      grants are that office's, and decision 131 is explicit that a new office starts with
   *      `OFFICE_ADMINISTRATOR` and whatever it then grants itself.
   *   2. `role.isSystem` AND the role's name in the seeded set — so an office's OWN role is never
   *      touched even inside the demo office. `isSystem` alone would not be enough: the Role
   *      screen cannot set it, but a future seed could, and the name list is what ties the
   *      deletion to THIS file's own grid.
   *   3. ONLY grants whose `(role, code)` couple the grid does not contain. ⛔ Never a sweep of a
   *      role's grants followed by a re-grant: that would delete and recreate 521 rows on every
   *      run, moving every `grantedAt`, and would leave a window in which the office has no
   *      administrator.
   *   4. It REPORTS what it removed, by name. A silent revocation is indistinguishable from a
   *      grant that was never there.
   *
   * ⚠️ AND IT IS NOT A `deleteMany` ON A `where` THAT COULD MATCH TOO MUCH. The couples are
   * computed in memory from the grid and the database, and the delete names the exact row ids —
   * so a bug in the predicate cannot widen into somebody else's office.
   * ═══════════════════════════════════════════════════════════════════════════════════════════
   */
  const grantedByGrid = new Set<string>();
  for (const permission of PERMISSIONS) {
    for (const roleName of permission.roles) {
      grantedByGrid.add(`${roleName}|${permission.code}`);
    }
  }
  const seededRoleNames = new Set<string>([
    ...ROLES.map((r) => r.name as string),
    OFFICE_ADMINISTRATOR_ROLE.name as string,
  ]);
  const liveGrants = await prisma.rolePermission.findMany({
    where: {
      organizationId: DEFAULT_ORGANIZATION_ID,
      role: { isSystem: true, name: { in: [...seededRoleNames] } },
    },
    select: {
      id: true,
      role: { select: { name: true } },
      permission: { select: { code: true } },
    },
  });
  const stale = liveGrants.filter(
    (g) => !grantedByGrid.has(`${g.role.name}|${g.permission.code}`),
  );
  if (stale.length === 0) {
    console.log(
      `No stale grants: all ${liveGrants.length} grants on the ${seededRoleNames.size} seeded roles are in the grid.`,
    );
  } else {
    /*
     * ⚠️ A CEILING, BECAUSE THE DANGEROUS FAILURE IS THIS LIST BEING TOO LONG. If the grid were
     * ever read as empty — a bad import, a renamed export — every one of the 521 grants would
     * look stale and this would strip the demo office bare. A seed that can do that once is a
     * seed nobody can run.
     *
     * 🔴 AND IT IS A TENTH OF THE GRID, NOT A TENTH OF WHAT THE DATABASE HOLDS — WHICH THE PLANT
     * THAT PROVED THIS FOUND. The first version read `liveGrants.length / 10`, so the 54 stale
     * grants planted to trip it RAISED the ceiling to 57 and were all revoked without a word: a
     * database with many stale grants was granted a proportionally higher licence to delete, which
     * is exactly backwards. ⟶ `grantedByGrid.size` is the authoritative figure and cannot be
     * inflated by the thing being measured.
     */
    const ceiling = Math.max(5, Math.floor(grantedByGrid.size / 10));
    if (stale.length > ceiling) {
      throw new Error(
        `REFUSED: ${stale.length} of ${liveGrants.length} grants on the seeded roles are not in ` +
          `the grid, which is above the ceiling of ${ceiling}. A ruling removes a grant or two; ` +
          `this many means the grid was read wrong, and stripping a live office's roles on that ` +
          `basis is not something a seed may do. Investigate before re-running.`,
      );
    }
    for (const g of stale) {
      await prisma.rolePermission.delete({ where: { id: g.id } });
      console.log(
        `Revoked ${g.permission.code} from ${g.role.name} — the grid no longer grants it.`,
      );
    }
    console.log(
      `Revoked ${stale.length} grant(s) the grid no longer gives (the default organization's seeded roles only).`,
    );
  }

  // The standard insurance-line vocabulary. GLOBAL — no Organization column, and
  // this is the ONLY writer of the table anywhere: no service, endpoint or
  // repository writes it, which is what keeps "no code has an effect outside the
  // granting office" true without copying 32 rows into every office.
  //
  // Upserted on `code`, never on the uuid: each database generates its own ids, so a
  // re-seed has to recognise a line by the one value that is stable across all of
  // them. `displayOrder` comes from the array index, so reordering the seed file
  // reorders every picker and nothing else.
  for (const [index, line] of INSURANCE_LINES.entries()) {
    await prisma.insuranceLine.upsert({
      where: { code: line.code },
      update: {
        nameEn: line.nameEn,
        nameAr: line.nameAr,
        category: line.category,
        displayOrder: index,
      },
      create: {
        code: line.code,
        nameEn: line.nameEn,
        nameAr: line.nameAr,
        category: line.category,
        displayOrder: index,
      },
    });
  }
  console.log(`Seeded ${INSURANCE_LINES.length} standard insurance lines.`);

  /*
   * MESSAGE 74 ROW 7i — the financial-strength scales.
   *
   * ⚠️ ITS OWN LOOP RATHER THAN A TWELFTH ENTRY IN `REFERENCE_TABLES`, because the shape is not
   * theirs: no `nameEn`/`nameAr`, no description. A rating symbol has no Arabic, and forcing it
   * into the shared tuple would mean seeding «AA-» as an Arabic name — which
   * `reference-tables.spec.ts` would refuse, correctly.
   */
  for (const rating of FINANCIAL_RATINGS) {
    await prisma.financialRating.upsert({
      where: { code: rating.code },
      update: {
        agencyCode: rating.agencyCode,
        symbol: rating.symbol,
        displayOrder: rating.displayOrder,
      },
      create: {
        code: rating.code,
        agencyCode: rating.agencyCode,
        symbol: rating.symbol,
        displayOrder: rating.displayOrder,
      },
    });
  }
  console.log(
    `Seeded ${FINANCIAL_RATINGS.length} financial-strength grade(s) across the four rating agencies.`,
  );

  // MODULE 0-ب ITEM (c) — the eight provider-maintained reference tables.
  //
  // Same upsert shape as the insurance lines above and for the same reasons: keyed on `code`
  // because each database generates its own uuids, and `displayOrder` taken from the array index
  // so reordering a seed list reorders every picker and nothing else.
  //
  // PLATFORM-SCOPED and therefore seeded OUTSIDE `SEED_SAMPLE_DATA`: an office picks its city and
  // its bank from these on a production database too, and a catalogue that only existed in
  // development would make the registration form unusable where it matters.
  for (const [table, rows] of REFERENCE_TABLES) {
    for (const [index, ref] of rows.entries()) {
      await (
        prisma[table] as {
          upsert: (args: unknown) => Promise<unknown>;
        }
      ).upsert({
        where: { code: ref.code },
        update: {
          nameEn: ref.nameEn,
          nameAr: ref.nameAr,
          displayOrder: index,
          // Written on BOTH paths. On `update` because a re-seed must carry a corrected description
          // through; on `create` because `LegalForm` and `BusinessModel` carry a CHECK requiring
          // one, so a from-empty seed that omitted it would be REFUSED by the database rather than
          // quietly producing rows with no explanation.
          descriptionAr: ref.descriptionAr ?? null,
        },
        create: {
          code: ref.code,
          nameEn: ref.nameEn,
          nameAr: ref.nameAr,
          displayOrder: index,
          descriptionAr: ref.descriptionAr ?? null,
        },
      });
    }
    console.log(`Seeded ${rows.length} ${table} reference row(s).`);
  }

  /*
   * THE ELEVEN ENUM DESCRIPTIONS. Upserted rather than inserted, and that is the point of seeding
   * them at all: migration `20261130100000` already INSERTed these rows, because register entry 33
   * established that data arriving only through the seed never reaches a database nobody reseeds.
   * But an applied migration cannot be edited — its checksum is stored and `db:checksums` fails on
   * drift — so `seed-data/enum-descriptions.ts` is the home a correction is made in, and this loop
   * is what carries that correction to a database that already has the row.
   *
   * `member` is the ENUM TYPE in each table, so a typo here is refused by Postgres rather than
   * stored as a description nothing reads.
   */
  const ENUM_DESCRIPTIONS = [
    ["brokerageKindDescription", BROKERAGE_KIND_DESCRIPTIONS],
    ["regulatoryActionKindDescription", REGULATORY_ACTION_KIND_DESCRIPTIONS],
    ["regulatoryActionBasisDescription", REGULATORY_ACTION_BASIS_DESCRIPTIONS],
    ["integrationMethodDescription", INTEGRATION_METHOD_DESCRIPTIONS],
  ] as const;

  let enumDescriptionCount = 0;
  for (const [model, rows] of ENUM_DESCRIPTIONS) {
    for (const row of rows) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (prisma as any)[model].upsert({
        where: { member: row.member },
        update: { descriptionAr: row.descriptionAr },
        create: { member: row.member, descriptionAr: row.descriptionAr },
      });
      enumDescriptionCount += 1;
    }
  }
  console.log(
    `Seeded ${enumDescriptionCount} enum member description(s) across ${ENUM_DESCRIPTIONS.length} enums.`,
  );

  if (SEED_SAMPLE_DATA) {
    // Module 0 item (j)'s gap closure. BEFORE the sample users, so a future provider user has an
    // organization and a role to be attached to.
    await ensureProviderOrganization();
    // Item (a) — immediately after, because it needs that organization and its role.
    await ensureProviderAdminUser();
    await ensureSampleInsurers();
    await ensureSampleUsers(roleIdByName);
    // AFTER the sample users: the certificate is attributed to a real user of the office, and in a
    // fresh dev database the sample users are the only ones that exist.
    await ensureBrokerLicenseTerms();
  } else {
    console.log(
      "NODE_ENV=production — skipping sample insurers/users and the placeholder broker licence.",
    );
  }

  // Every office, every environment: a business-day deadline counted against an
  // empty calendar lands earlier than the law requires, and the error runs against
  // the brokerage (IMPROVEMENTS § 1.57).
  // BEFORE the holiday sweep and after every organization exists: the provider is created inside
  // `SEED_SAMPLE_DATA` above, so a sweep placed earlier would miss it on a from-empty run.
  await ensureDefaultOrgUnitsForEveryOrganization();
  await ensureWorkingWeekForEveryOrganization();
  await ensurePremiumCollectionBarredKindsForEveryOffice();
  await plantOfficeFormsForEveryOffice();
  await ensureJordanFixedHolidays();

  // Runs in EVERY environment: in dev it is an optional extra alongside the
  // sample users, in production it is the only way anyone gets in at all.
  await ensureBootstrapAdmin(roleIdByName);
}

/**
 * Jordan's four FIXED-DATE public holidays, for every office, for this year and next.
 *
 * Source: Jordan's Ministry of Foreign Affairs,
 * https://www.mfa.gov.jo/content/public-holidays.
 *
 * ## WHY ONLY FOUR, AND WHY ONLY TWO YEARS
 *
 * Jordan also observes the Islamic New Year, the Prophet's Birthday, Eid al-Fitr (four
 * days) and Eid al-Adha (five days) — **and those are deliberately not seeded and must
 * never be computed.** In Jordan the actual date is fixed by official announcement and
 * can differ by a day from any calendar conversion, so a generated Hijri calendar would
 * be wrong most years and nobody would know why: every business-day deadline would
 * simply be off, and the error would look like arithmetic rather than a wrong input. An
 * office enters them from the announcement, and `/sla-policies` tells it which ones a
 * year is still missing.
 *
 * The fixed four are a different matter: 1 January is 1 January, so generating them is
 * not a conversion and carries no risk.
 *
 * TWO YEARS, not ten: a horizon further out is a guess about how long this seed's output
 * stays untouched, and the screen fills any year on demand. This year and next means an
 * office is never looking at an empty calendar for the year it is working in.
 *
 * Idempotent per (office, date) — the table carries a partial unique on an
 * all-calendars entry per date, so a re-run must skip rather than collide.
 */
/**
 * MODULE 8, part 3 item 10 — the eleven kinds of art. 16/ي/٨ for every brokerage office.
 *
 * The migration wrote them for the offices that existed on its day. On a database built from
 * nothing there was none that day — the default office is created by THIS seed — so without this
 * step the first office would hold an empty table and the article would never be shown to it.
 * After the insurance lines, because a kind is tied to the lines of the catalogue that name it.
 *
 * ⚠️ CORRECTED by owner decision 244 (left from module 8): the default office is written by a MIGRATION,
 * so it DID stand on that day, and got its kinds before the catalogue had a line. Its kinds are tied
 * here; a kind a person of the office saved is left as it is.
 */
async function ensurePremiumCollectionBarredKindsForEveryOffice(): Promise<void> {
  const offices = await prisma.organization.findMany({
    where: { type: "BROKERAGE_OFFICE" },
    select: { id: true },
  });
  let written = 0;
  let tied = 0;
  for (const office of offices) {
    const done = await ensurePremiumCollectionBarredKinds(prisma, office.id);
    written += done.written;
    tied += done.tied;
  }
  console.log(
    `Seeded ${written} kind(s) of insurance whose premium the broker does not collect ` +
      `(art. 16/ي/٨) across ${offices.length} brokerage office(s) and tied ${tied} that no line was tied to; ` +
      `a kind an office saved is left as it is.`,
  );
}

/**
 * OWNER DECISION 249 — the owner's fourteen forms in every brokerage office. The default office is
 * written by a migration, before the catalogue of lines has a row, so its four insurance forms are
 * tied to their lines here. What an office changed is left as it is.
 */
async function plantOfficeFormsForEveryOffice(): Promise<void> {
  const offices = await prisma.organization.findMany({
    where: { type: "BROKERAGE_OFFICE" },
    select: { id: true },
  });
  let planted = 0;
  for (const office of offices) planted += await plantOfficeForms(prisma, office.id);
  console.log(
    `Seeded ${planted} default form(s) across ${offices.length} brokerage office(s).`,
  );
}

/**
 * ITEM 1 HALF B — A DEFAULT BRANCH AND A DEFAULT DEPARTMENT FOR EVERY ORGANIZATION.
 *
 * ## WHY A SWEEP AND NOT TWO NAMED IDS
 *
 * It WAS two named ids, and measuring the first seed run is what showed that half of it could
 * never fire: the default office's call sat inside `ensureDefaultOrganization`, which returns
 * EARLY when the organization already exists, so on any database that has ever been seeded the
 * line was unreachable. The provider's had been moved out of its own create-only branch
 * deliberately; the sibling was not, and nothing failed — the office simply had no branch.
 *
 * Measured at that point: provider 1/1, default office 0/0, demo office B 0/0.
 *
 * A sweep cannot have that defect. It also covers the two cases named ids never could: the demo
 * office `seed:demo` creates, and anything hand-created — which is what *every organization*
 * means. `ensureJordanFixedHolidays` below sweeps the same way for the same reason.
 *
 * ## WHAT IT IS NOT
 *
 * It is NOT how a newly registered tenant gets its units. Both routes that create a tenant —
 * `office-registration.service.ts` and `insurance-company-registration.service.ts` — call
 * `ensureDefaultOrgUnits` inside the creating transaction, so a new office has a branch before
 * anybody can open its provisioning form. This sweep is the backfill for organizations that
 * predate that, and it is idempotent by COUNT, so an office that has retired its last branch does
 * not get one invented on the next run.
 */
async function ensureDefaultOrgUnitsForEveryOrganization(): Promise<void> {
  const organizations = await prisma.organization.findMany({
    select: { id: true, legalName: true },
  });
  let branches = 0;
  let departments = 0;
  for (const org of organizations) {
    const result = await ensureDefaultOrgUnits(prisma, org.id);
    if (result.branchCreated) branches += 1;
    if (result.departmentCreated) departments += 1;
  }
  console.log(
    `Seeded ${branches} default branch(es) and ${departments} default department(s) across ` +
      `${organizations.length} organization(s). Idempotent by count: an organization that already ` +
      `has one of either is left alone.`,
  );
}

/**
 * THE FIXED OFFICIAL HOLIDAYS — ONE ROW PER DATE, FOR EVERYBODY. OWNER DECISION 200 RULING 3.
 *
 * *«العُطل الرسمية الثابتة نضعها نحن مرة واحدة للجميع»*.
 *
 * ## 🔴 THIS USED TO WRITE A COPY PER OFFICE, AND THE SEED IS WHERE THE DEFECT SHOWED
 *
 * It created four `SlaHoliday` rows per office per year — 24 on dev, measured, which was the four
 * dates times two years times three organisations. Every copy said the same thing about the same
 * country, and the only thing that could happen to them separately was DRIFT: an office editing
 * «Independence Day» changed Independence Day for itself alone.
 *
 * ⚠️ AND IT WAS FOUND BY RUNNING THE SEED RATHER THAN BY READING IT. Migration
 * `20270107100000` deduplicated those rows into `OfficialHoliday`, and `npm run db:test:seed`
 * then printed «Seeded 16 fixed-date Jordanian public holiday(s) across 2 office(s)» — so the
 * seed would have restored the duplication on the next run of either, on every database. A
 * migration and a seed that disagree about the same table is a defect no gate here can see,
 * because each half is correct on its own.
 *
 * ## ⛔ AND THE ARABIC IS NOT NEW
 *
 * All four names already ship, in `compliance-screening.ts`'s own sentence about these very four
 * dates: *«رأس السنة الميلادية (1 كانون الثاني)، عيد العمال (1 أيار)، عيد الاستقلال (25 أيار)،
 * عيد الميلاد المجيد (25 كانون الأول)»*. Decision 180 ruling 1 says to USE a shipped sentence
 * rather than write a second one, so these are taken verbatim and nothing is registered.
 */
async function ensureJordanFixedHolidays(): Promise<void> {
  // Month is 1-based here and 0-based in `Date.UTC`, which is exactly the kind of
  // off-by-one that silently moves a holiday; the conversion happens once, below.
  const FIXED: {
    month: number;
    day: number;
    nameEn: string;
    nameAr: string;
  }[] = [
    {
      month: 1,
      day: 1,
      nameEn: "New Year's Day",
      nameAr: "رأس السنة الميلادية",
    },
    { month: 5, day: 1, nameEn: "Labour Day", nameAr: "عيد العمال" },
    { month: 5, day: 25, nameEn: "Independence Day", nameAr: "عيد الاستقلال" },
    { month: 12, day: 25, nameEn: "Christmas", nameAr: "عيد الميلاد المجيد" },
  ];

  const thisYear = new Date().getUTCFullYear();
  let created = 0;

  /*
   * ⚠️ THREE YEARS AND NOT TWO. A deadline computed in December can land in January, so a calendar
   * that stops at the end of next year makes 1 January a working day for anything counted across
   * the boundary — the hardest kind of date defect to notice, because it is correct for eleven
   * months of the year.
   */
  for (const year of [thisYear, thisYear + 1, thisYear + 2]) {
    for (const h of FIXED) {
      const observedOn = new Date(Date.UTC(year, h.month - 1, h.day));
      // ⛔ `upsert` on the date, which the table's own `@@unique([observedOn])` makes exact —
      // the reason the old per-office version needed a `findFirst` was a nullable key it could
      // not address, and that key is gone.
      const before = await prisma.officialHoliday.findUnique({
        where: { observedOn },
        select: { id: true },
      });
      await prisma.officialHoliday.upsert({
        where: { observedOn },
        update: {},
        create: { observedOn, nameEn: h.nameEn, nameAr: h.nameAr },
      });
      if (!before) created += 1;
    }
  }

  const total = await prisma.officialHoliday.count();
  console.log(
    `Seeded ${created} fixed-date Jordanian public holiday(s) for ${thisYear}-${thisYear + 2}; ` +
      `${total} official holiday(s) on file, ONE row per date for every office (owner decision 200 ruling 3). ` +
      "The Islamic occasions are NOT seeded — they are set by official announcement and each office enters them.",
  );
}

/**
 * EVERY ORGANISATION HAS A FIRST LINK IN ITS WORKING-WEEK CHAIN — OWNER DECISION 200 RULING 1.
 *
 * ## ⚠️ WHY THE MIGRATION IS NOT ENOUGH
 *
 * `20270107100000` back-filled Friday+Saturday for every organisation that existed when it ran.
 * An office registered AFTERWARDS has no link at all, and `findWeekInForce` then falls back to the
 * same two days — the honest answer, and it leaves the office's chain empty, so its own history
 * screen would open on nothing and the one link explaining why every date before today reads
 * Friday+Saturday would be missing.
 *
 * ⛔ IDEMPOTENT BY READ, not by a flag. An office that has declared its own week keeps it: this
 * writes only where there is no link at all, so running the seed on a live database can never
 * put an office back on a week it moved off.
 *
 * ⚠️ `'system'` IS THE DECLARER, which is the same literal the migration used and is deliberate:
 * nobody declared this, and naming a real user would attribute a decision to somebody who never
 * made one. The column carries no foreign key precisely so this row can say so.
 */
async function ensureWorkingWeekForEveryOrganization(): Promise<void> {
  const organizations = await prisma.organization.findMany({
    select: { id: true },
  });
  let created = 0;
  for (const org of organizations) {
    const existing = await prisma.organizationWorkingWeek.findFirst({
      where: { organizationId: org.id },
      select: { id: true },
    });
    if (existing) continue;
    await prisma.organizationWorkingWeek.create({
      data: {
        organizationId: org.id,
        restDays: [5, 6],
        effectiveFrom: new Date(Date.UTC(1970, 0, 1)),
        declaredByUserId: "system",
        reason:
          "The week every deadline in this database was already computed with, recorded so that nothing moves until this office chooses otherwise.",
      },
    });
    created += 1;
  }
  console.log(
    `Seeded ${created} first working-week link(s) across ${organizations.length} organization(s) ` +
      "(Friday+Saturday, effective from the epoch). Idempotent by read: an office that has declared " +
      "its own week is left alone.",
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

/**
 * A CURRENT LICENCE TERM for every brokerage office that holds none — Module 0 item (c).
 *
 * ## Why the seed has to do this at all
 *
 * Item (c) made the absence of a licence BLOCK new business: practising with none on record is a
 * ground for administrative sanction (CBJ Instructions No. 9 of 2026, art. 21/a/9). Before that,
 * absence passed, which is what let dozens of policy/endorsement/claim/finance specs place a Policy
 * without ever thinking about a licence. Those specs are not wrong — the gate was — so the data
 * they run against now provides what the gate requires.
 *
 * ## DEV AND TEST ONLY, and this gate is load-bearing rather than tidy
 *
 * It sits inside `SEED_SAMPLE_DATA` (`NODE_ENV !== "production"`). A placeholder licence in a
 * production database would hand an office the one thing the new gate exists to withhold, and the
 * gate would then report every unlicensed office as licensed. That is a worse failure than the one
 * item (c) fixed, because it would look like compliance.
 *
 * ## EVERY brokerage office, not the first one
 *
 * Seeding only the default office would reproduce exactly the defect item (c) removed — one licence
 * for the platform — and would hide it from every walkthrough, because the second office would fail
 * to place business for a reason nobody would connect to the seed.
 *
 * The licence number says SEED in it on purpose. Nobody should be able to mistake this for a real
 * CBJ number, and the certificate document says the same in its own filename.
 *
 * Idempotent: an office that already holds a term is skipped, so a re-run never appends a second.
 */
async function ensureBrokerLicenseTerms(): Promise<void> {
  const offices = await prisma.organization.findMany({
    where: { type: "BROKERAGE_OFFICE" },
    select: { id: true, subdomain: true },
    orderBy: { subdomain: "asc" },
  });

  // Three calendar years ending 31 December (art. 10/b), issued at the start of this year. Derived
  // from the current year rather than pinned, so a seed run in 2030 does not produce an expired
  // licence — which would block new business just as thoroughly as no licence at all.
  const year = new Date().getUTCFullYear();
  const issuedAt = new Date(Date.UTC(year, 0, 1));
  const expiresAt = new Date(Date.UTC(year + 2, 11, 31));

  let created = 0;
  let skipped = 0;
  for (const office of offices) {
    const existing = await prisma.brokerLicense.count({
      where: { organizationId: office.id },
    });
    if (existing > 0) {
      skipped += 1;
      continue;
    }

    // `Document.uploadedByUserId` is NOT NULL and no real uploader exists for seeded data. The
    // office's earliest user is a real row rather than an invented id; it is not a claim that this
    // person filed anything, which is why the filename says the document is a placeholder.
    const uploader = await prisma.user.findFirst({
      where: { organizationId: office.id },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true },
    });
    if (!uploader) {
      console.log(
        `  ${office.subdomain}: no user to attribute a certificate to — skipping its licence.`,
      );
      continue;
    }

    // Both rows or neither: a Document with no term pointing at it is an orphaned certificate in
    // the office's records, which is the same reasoning as the repository's createTerm.
    await prisma.$transaction(async (tx) => {
      const certificate = await tx.document.create({
        data: {
          organizationId: office.id,
          category: "BROKER_LICENSE_CERTIFICATE",
          classification: "INTERNAL",
          fileName:
            "seeded-placeholder-licence-certificate--not-a-real-cbj-document.pdf",
          storageRef: `seed:placeholder-licence-certificate:${office.subdomain}`,
          uploadedByUserId: uploader.id,
        },
      });
      await tx.brokerLicense.create({
        data: {
          organizationId: office.id,
          licenseNumber: `CBJ-SEED-${office.subdomain.toUpperCase()}`,
          scopeOfAuthorization:
            "Seeded placeholder — general insurance brokerage",
          issuedAt,
          expiresAt,
          // NO `status` — module 0-ب's licence batch DROPPED that column. It was a two-value
          // marker against the derivation's six states, and the seed writing "active" was asserting
          // a standing that is now derived from the dates plus any recorded `RegulatoryAction`.
          // A seeded placeholder term with no act against it derives as ACTIVE on its own.
          certificateDocumentId: certificate.id,
        },
      });
    });
    created += 1;
  }

  console.log(
    `Seeded ${created} placeholder broker licence term(s) across ${offices.length} brokerage office(s) (${skipped} already held one), each expiring ${expiresAt.toISOString().slice(0, 10)}.`,
  );
}
