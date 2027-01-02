import { describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * EVERY WIDENED ROUTE IS SPECIFIED BY THE EXACT SET OF ROLES THAT MAY REACH IT — asserted by name.
 *
 * ## THE OWNER'S ACCEPTANCE CRITERION, MADE PERMANENT
 *
 * Her words, 2026-10-17: *"A widening is specified by the EXACT ROLE SET that may reach the route
 * afterwards, asserted BY NAME in a test. It is not specified by which code you add. Before you
 * commit any any-of, measure who else holds the code you are about to name, because the any-of
 * reaches every holder."*
 *
 * And the case she measured to show why: `audit-log.read` looks like the natural partner for a
 * compliance officer and is ALSO held by the security administrator, so naming it would have handed
 * RFQ customer data to a role this project already refused `insurer.create`. **The code can be wrong
 * while the decision is right**, and only the resulting SET can tell you.
 *
 * So this spec is not about codes. For each route below it computes who can actually reach it — the
 * union of the holders of every code the route names, because `PermissionsGuard` is `required.some`
 * — and compares that against a set written out by name. A code swapped for another with different
 * holders fails here even if the count is identical.
 *
 * ## IT READS THE REAL THREE SOURCES AND HOLDS NO COPY OF ANY OF THEM
 *
 *   the route's codes   <- the `@RequirePermissions` decorator in the controller
 *   an office role's codes <- `seed-data/permissions.ts`, the grid, which is the one home
 *   the two provider-side roles <- `PROVIDER_CODES` in the seed and
 *                                  `insurance-company-administrator-grants.ts`
 *
 * A hand-written copy of any of those would be a second home for one fact, and the copy is the one
 * that drifts — which is the argument this repository has made for the `AuditAction` parity guard,
 * the permission grid and the enum descriptions.
 *
 * ## WHY THE PROVIDER-SIDE ROLES ARE READ SEPARATELY, AND THE PROOF THAT MATTERS
 *
 * They are not in the office grid and cannot be: an OFFICE-scoped grid cannot express them. Reading
 * them is also what let this spec state the finding that decided item 1 — that the company
 * administrator's codes were a strict SUBSET of the provider's, so no shared code could separate the
 * two and only a `provider.*` code could.
 *
 * THE SUBSET NO LONGER HOLDS, by owner decision 11 of 2026-10-17: the company administrator was
 * granted `branch.read` and `department.read`, which the provider does not hold. The assertion is
 * RE-STATED rather than deleted — it now pins the direction of the break (exactly those two codes and
 * no others) and asserts the property item 1 actually rests on, which is that every `provider.*` code
 * is PLATFORM-scoped and reaches the provider alone. That is still true, so item 1's code choice
 * stands.
 */

vi.setConfig({ testTimeout: 30_000 });

const API_SRC = join(__dirname, '..', '..');
const REPO = join(API_SRC, '..', '..', '..');
const GRID = join(
  REPO,
  'packages',
  'db',
  'prisma',
  'seed-data',
  'permissions.ts',
);
const SEED = join(REPO, 'packages', 'db', 'prisma', 'seed.ts');
const COMPANY_GRANTS = join(
  API_SRC,
  'modules',
  'provider',
  'insurance-company-administrator-grants.ts',
);

function walk(
  dir: string,
  out: string[] = [],
  suffix = '.controller.ts',
): string[] {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walk(p, out, suffix);
    else if (entry.endsWith(suffix)) out.push(p);
  }
  return out;
}

/**
 * Every exported `const NAME = [ 'a.code', ... ] as const` in the api source, by name.
 *
 * 🔴 WHY THIS EXISTS — THE PARSER WAS BLIND TO AN ENTIRE FAMILY OF ROUTES, AND IT IS THE FAMILY
 *    OWNER DECISION 170 IS ABOUT.
 *
 * `@RequirePermissions` is read off the controller as source text, and the first version matched
 * QUOTED LITERALS inside the decorator and nothing else. But the six (now eight) picker search
 * routes are all declared as a SPREAD — `@RequirePermissions(...POLICY_SEARCH_CODES)` — because the
 * code list is one home in `common/picker-search.config.ts`. A spread carries no quoted literal, so
 * this parser resolved ZERO codes for every one of them, and a `DECIDED` row naming such a route
 * would compare an empty reach set against the decided one.
 *
 * It did not fail silently in a way anybody would notice, because no `DECIDED` row named a picker
 * route — this spec and the picker config grew up separately. It surfaced the moment decision 170's
 * two rows were added: `GET /claims/search names no permission at all, so this row proves nothing`,
 * which is the non-vacuity guard on line below doing exactly its job.
 *
 * ⟶ So a spread is RESOLVED now, against the real declaration, and the eight picker routes become
 *   visible to this guard rather than reading as ungated. ⛔ The lists themselves are not copied here
 *   for the same reason the grid is not: a copy is a second home and the copy is what drifts.
 */
function codeArrays(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const file of walk(API_SRC, [], '.ts')) {
    const src = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    for (const m of src.matchAll(
      /export const ([A-Z][A-Z_0-9]*)\s*(?::[^=]*)?=\s*\[([^\]]*)\]\s*as const/g,
    )) {
      const codes = [
        ...m[2].matchAll(/'([a-z][a-z0-9.-]*\.[a-z0-9.-]+)'/g),
      ].map((x) => x[1]);
      if (codes.length > 0) out.set(m[1], codes);
    }
  }
  return out;
}

/** (VERB /path) -> the codes its `@RequirePermissions` names, read from the controller. */
function routeCodes(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const arrays = codeArrays();
  const token =
    /@RequirePermissions\(([^)]*)\)|@(Get|Post|Patch|Put|Delete)\(\s*(?:'([^']*)')?\s*\)/g;
  for (const file of walk(API_SRC)) {
    const src = readFileSync(file, 'utf8');
    const prefix = /@Controller\(\s*'([^']*)'/.exec(src)?.[1] ?? '';
    let pending: string[] | null = null;
    let m: RegExpExecArray | null;
    token.lastIndex = 0;
    while ((m = token.exec(src)) !== null) {
      if (m[1] !== undefined) {
        const literals = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
        // A SPREAD of a named list, resolved against its declaration. Both forms are collected
        // rather than one or the other, so `@RequirePermissions('a.b', ...LIST)` is read whole.
        const spread = [...m[1].matchAll(/\.\.\.([A-Z][A-Z_0-9]*)/g)].flatMap(
          (x) => arrays.get(x[1]) ?? [],
        );
        pending = [...new Set([...literals, ...spread])];
        continue;
      }
      const path = [prefix, m[3] ?? ''].filter(Boolean).join('/');
      out.set(`${m[2].toUpperCase()} /${path}`, pending ?? []);
      pending = null;
    }
  }
  return out;
}

/** role name -> codes. Office roles from the grid; the two provider-side roles from the seed. */
function roleCodes(): Map<string, Set<string>> {
  /*
   * COMMENTS STRIPPED FIRST, and this is not hygiene — it was a real defect found by this very spec.
   *
   * The grid's entry for `provider.office-state.read` explains IN A COMMENT that the code used to
   * read `roles: [ADMIN]` before the PROVIDER organization type existed. The parser matched that
   * sentence instead of the real `roles: []` four lines below, and attributed a PLATFORM-scoped code
   * to the security administrator. A comment that QUOTES code is the window artefact this repository
   * keeps recording, and here it had reached a measurement's output.
   */
  const grid = readFileSync(GRID, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  const aliases = new Map<string, string>();
  for (const m of grid.matchAll(
    /const\s+([A-Z][A-Z_0-9]*)\s*=\s*RoleName\.([A-Z_]+)\s*;/g,
  )) {
    aliases.set(m[1], m[2]);
  }
  for (const m of grid.matchAll(
    /const\s+([A-Z][A-Z_0-9]*)\s*=\s*["']([A-Z_]+)["']\s*;/g,
  )) {
    aliases.set(m[1], m[2]);
  }
  expect(
    aliases.size,
    'the grid alias parser resolved almost nothing — it has drifted',
  ).toBeGreaterThanOrEqual(10);

  const out = new Map<string, Set<string>>();
  // Split on the entry boundary first, so a `roles:` lookahead can never cross into the next code.
  for (const chunk of grid.split('code:').slice(1)) {
    const code = /^\s*["']([^"']+)["']/.exec(chunk)?.[1];
    const roles = /roles:\s*\[([^\]]*)\]/.exec(chunk)?.[1];
    if (!code || roles === undefined) continue;
    for (const tok of roles.matchAll(/[A-Za-z_]\w*/g)) {
      const name = aliases.get(tok[0]);
      if (!name) continue;
      if (!out.has(name)) out.set(name, new Set());
      out.get(name)!.add(code);
    }
  }

  const seed = readFileSync(SEED, 'utf8');
  const prov = /PROVIDER_CODES[^=]*=\s*\[([\s\S]*?)\]/.exec(seed)?.[1] ?? '';
  out.set(
    'PLATFORM_OPERATOR',
    new Set(
      [...prov.matchAll(/["']([a-z][a-z0-9.-]*\.[a-z0-9.-]+)["']/g)].map(
        (m) => m[1],
      ),
    ),
  );
  const company = readFileSync(COMPANY_GRANTS, 'utf8');
  out.set(
    'INSURANCE_COMPANY_ADMINISTRATOR',
    new Set(
      [...company.matchAll(/["']([a-z][a-z0-9.-]*\.[a-z0-9.-]+)["']/g)].map(
        (m) => m[1],
      ),
    ),
  );
  return out;
}

/**
 * THE DECIDED SETS. One row per route the owner has widened, each carrying her decision and the date.
 *
 * A row is added only with an owner decision, and the SET is what she decided — not the code, which
 * is an implementation detail chosen to produce the set.
 */
const DECIDED: {
  route: string;
  why: string;
  roles: string[];
}[] = [
  {
    route: 'GET /consent-text',
    why:
      'Owner decision 199 ruling 2 item 9. The read was `consent.manage` alone, on the recorded ' +
      'grounds that `consent-text.publish` «reaches NOBODY» — true when written, and decision 196 ' +
      "ended it by granting that code to the office administrator in the two demo offices' seed. " +
      "That role does not hold `consent.manage`, so the one reader who can PUBLISH the office's " +
      "consent text was refused the read of it. Decision 170 ruling 1: the screen's own permission " +
      "opens the screen's own read. ⛔ A ROUTE widening and never a grant — nobody gained a code, " +
      'and the WRITE is still `consent-text.publish` alone.',
    roles: [
      'CLAIMS_OFFICER',
      'DATA_PROTECTION_OFFICER',
      'OFFICE_ADMINISTRATOR',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    ],
  },
  {
    route: 'GET /insurance-lines',
    why:
      'Owner, 2026-10-16/17. The 32 standard lines are a GLOBAL catalogue describing the software, ' +
      'and office additions stay tenant-scoped, so reading it discloses nothing about anybody. The ' +
      'provider needs it to register an office or a company; item 3 extends it to the two roles that ' +
      "set a role's line scope and to Finance reading a commission schedule.",
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'CLAIMS_OFFICER',
      'COMPLIANCE_OFFICER',
      'EXECUTIVE_MANAGEMENT',
      'EXTERNAL_AUDITOR',
      'FINANCE_COLLECTIONS_OFFICER',
      'INSURANCE_COMPANY_ADMINISTRATOR',
      'OFFICE_ADMINISTRATOR',
      'PLACEMENT_TECHNICAL_OFFICER',
      'PLATFORM_OPERATOR',
      'POLICY_CHECKING_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    ],
  },
  {
    route: 'GET /admin/branches',
    why:
      'Owner, 2026-10-17, item 1 half A. Whoever is trusted to PROVISION a user is trusted to read ' +
      'the two lists the provisioning form makes mandatory. The code is NOT `user.manage`, which ' +
      'reaches a fifth role: `provider.office.administrator.invite` yields exactly this set and, ' +
      'being PLATFORM-scoped, cannot be granted to an office role later.',
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'INSURANCE_COMPANY_ADMINISTRATOR',
      'OFFICE_ADMINISTRATOR',
      'PLATFORM_OPERATOR',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    ],
  },
  {
    route: 'GET /admin/departments',
    why:
      'Owner, 2026-10-17, item 1 half A — the same decision as `GET /admin/branches`. Closing stage ' +
      '1: whoever keeps the retention table, the processing register or the data inventory names the ' +
      'department that owns a line (PRIV-STD-02, 6.6; PRIV-STD-03, 6.2). Names only.',
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'COMPLIANCE_OFFICER',
      'DATA_PROTECTION_OFFICER',
      'INSURANCE_COMPANY_ADMINISTRATOR',
      'OFFICE_ADMINISTRATOR',
      'PLATFORM_OPERATOR',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    ],
  },
  {
    route: 'GET /rfqs',
    why:
      'Owner, 2026-10-19, door four completed. The customer-filtered LIST is inside the chain the ' +
      'anchor opens. Safe because this route has NO unfiltered mode — it refuses unless exactly ' +
      'one of opportunityId or customerId is given — so an anchored reader can be handed one ' +
      "customer's chain and never the book. SAME six roles as the detail, because a reader who " +
      'may see an RFQ and not the list it sits in would be a second answer to one question.',
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'COMPLIANCE_OFFICER',
      'DATA_PROTECTION_OFFICER',
      'EXECUTIVE_MANAGEMENT',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    ],
  },
  {
    route: 'GET /rfqs/:id',
    why:
      'Owner, 2026-10-19, door four. An oversight role may read one customer RFQ chain while an ' +
      'OPEN piece of work on that customer is assigned to them — not through a blanket ' +
      '`customer-file.all-owners.read`, which was measured to reach 8 services and 46 routes. This ' +
      'gate is only the FIRST layer: `CustomerFileAnchorService` decides WHOSE file, and neither ' +
      'works alone. SIX roles, not the seven first decided: CLAIMS_OFFICER is deliberately absent ' +
      'because its anchor (a claim ASSIGNED to him) is not expressible — `Claim` has no staff user ' +
      'field — so admitting it would swap an honest 403 for a false 404.',
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'COMPLIANCE_OFFICER',
      'DATA_PROTECTION_OFFICER',
      'EXECUTIVE_MANAGEMENT',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    ],
  },
  {
    route: 'GET /claims/search',
    why:
      'OWNER DECISION 170, 2026-11-28 — and this is the row that shows 170 is not a tidy-up. ' +
      '`/complaints` is gated on `complaint.log` and names the claim a complaint disputes; the ' +
      'claim READ codes alone refuse two of its five holders, COMPLIANCE_OFFICER and ' +
      'FINANCE_COLLECTIONS_OFFICER, which are both roles that log complaints about delayed claims ' +
      'for a living. Admitted set BEFORE the widening was four (BRANCH_DEPARTMENT_MANAGER, ' +
      'CLAIMS_OFFICER, EXECUTIVE_MANAGEMENT, SALES_RELATIONSHIP_OFFICER); adding `complaint.log` ' +
      'takes it to the six below. A ROUTE widening and never a grant (ruling 2) — no role received ' +
      'a code. What keeps it safe is ruling 3: the result is the claim number and the customer name, ' +
      'three fields, pinned by `claim-search-narrowness.inventory.spec.ts`. ' +
      '\u2014 AND `workflow-history.read` ADDED BY OWNER DECISION 197 (message 71 item 6): ' +
      "`/audit-trail`'s workflow-history field asked for a typed claim uuid, and the reason " +
      'recorded against fixing it named `claim.read` rather than that section\u2019s OWN code. ' +
      'Measured, the widening admits EXACTLY ONE further role, EXTERNAL_AUDITOR \u2014 ' +
      'COMPLIANCE_OFFICER already reached this route through `complaint.log`, so the picker was ' +
      'being withheld from a reader who could already reach the route behind it.',
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'CLAIMS_OFFICER',
      'COMPLIANCE_OFFICER',
      'EXECUTIVE_MANAGEMENT',
      'EXTERNAL_AUDITOR',
      'FINANCE_COLLECTIONS_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    ],
  },
  {
    route: 'GET /reference-data/banks',
    why:
      'OWNER DECISION 197, 2026-12-12 (message 71 item 8) — and this route EXISTS because of ' +
      'the widening rather than being widened. `/payment-channels` asks which bank a channel is ' +
      'held at and the field was FREE TEXT; message 70 §6 measured why — the product HAS the ' +
      'register, and `GET /reference-data` carries `provider.office.register`, which is held by ' +
      'ZERO seeded office roles (measured), so a picker there would 403 on every load. ' +
      '⛔ AND IT IS A SECOND, NARROW ROUTE rather than an any-of on the eight-list one: ruling 3 ' +
      'bounds a widened route to what the picker DISPLAYS, and `all()` answers with eight ' +
      'vocabularies where this picker shows one. The gate is the screen’s own three codes, ' +
      'any-of, and ⛔ no code was minted and no role granted anything. Measured, that admits ' +
      'EXACTLY ONE role.',
    roles: ['FINANCE_COLLECTIONS_OFFICER'],
  },
  {
    route: 'GET /reference-data/business-sizes',
    why:
      'MESSAGE 74 ROW 7b, 2026-12-15 — the `GET /reference-data/banks` shape above, and these ' +
      'three rows exist because that one did not have company. Rows 7b, 7c and 7e each added a ' +
      'narrow picker route and NONE of them was pinned here, while the banks route below has ' +
      'been pinned since message 71 and its own controller docblock says in so many words that ' +
      '«`route-role-reach.spec.ts` pins the admitted set BY NAME, because who can read the ' +
      'office\u2019s bank register is the kind of answer a count cannot hold». The same is true ' +
      'of the size bands, the governorates and the currencies; the sentence was written once ' +
      'and then not applied three times. ⟶ All three pinned together, measured 2026-12-15. ' +
      '⛔ NO CODE WAS MINTED AND NO ROLE GRANTED ANYTHING: the route is gated on ' +
      '`/prospects/new`\u2019s OWN two codes as an any-of (decision 170 ruling 1), and ruling 3 ' +
      'is what makes it a second narrow route rather than a wider gate on `all()`, which ' +
      'answers with nine vocabularies where this picker shows one.',
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'EXECUTIVE_MANAGEMENT',
      'SALES_RELATIONSHIP_OFFICER',
    ],
  },
  {
    route: 'GET /reference-data/cities',
    why:
      'MESSAGE 74 ROW 7c, 2026-12-15 — the twelve governorates, for the same screen and therefore ' +
      'gated on the same two codes, so the admitted set is IDENTICAL to the size bands\u2019 by ' +
      'construction. ⚠️ AND IT IS PINNED SEPARATELY ANYWAY rather than noted as «the same as ' +
      'the row above»: the two routes are two decorators, and the day somebody widens one of ' +
      'them the shared row would move for both and this spec would say nothing about which. A ' +
      'set written once for two routes is a count wearing a set\u2019s clothes.',
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'EXECUTIVE_MANAGEMENT',
      'SALES_RELATIONSHIP_OFFICER',
    ],
  },
  {
    route: 'GET /insurance-lines',
    why:
      'MESSAGE 74 ROW 7l, 2026-12-16 — `prospect.create` joined this any-of so the prospect ' +
      'conversion form can offer the office’s own insurance lines instead of a free box. ' +
      '⛔ A WIDENING RATHER THAN A SIXTH NARROW ROUTE, the opposite of what rows 7b, 7c, ' +
      '7e, 7g and 7h did and right for the same reason they were: ruling 3 bounds a widened ' +
      'route to what the picker DISPLAYS, and this one already answers with exactly ONE ' +
      'vocabulary where `/reference-data` answers with eleven. ' +
      '🔴 AND MEASURED, IT ADMITS NOBODY NEW — eleven roles before and the same ' +
      'eleven after, because `SALES_RELATIONSHIP_OFFICER` already reached this route. That is ' +
      'the finding rather than a formality: the picker was being withheld from a reader who ' +
      'could already read the list behind it, which is decision 170’s own defect and the ' +
      'same one message 71 item 6 measured on the policy picker. ' +
      'CLOSING STAGE, 2027-01-01 — the five boards narrowed by type of insurance join it, and two ' +
      'roles are new here: the claims and the policy-checking officers, each on the board of their ' +
      'own work, where the type used to be typed by hand. Names of lines; nobody’s record.',
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'CLAIMS_OFFICER',
      'COMPLIANCE_OFFICER',
      'EXECUTIVE_MANAGEMENT',
      'EXTERNAL_AUDITOR',
      'FINANCE_COLLECTIONS_OFFICER',
      'INSURANCE_COMPANY_ADMINISTRATOR',
      'OFFICE_ADMINISTRATOR',
      'PLACEMENT_TECHNICAL_OFFICER',
      'PLATFORM_OPERATOR',
      'POLICY_CHECKING_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    ],
  },
  {
    route: 'GET /reference-data/rating-scales',
    why:
      'MESSAGE 74 ROW 7i, 2026-12-16 — the four rating agencies WITH their own scales, for ' +
      'the insurer edit panel. ⛔ `insurer.update` ALONE: the two pickers are on that ' +
      'panel, which only a holder of the code is shown, and `insurer.read` would admit every ' +
      'reader of the DIRECTORY to a list nothing on their screen asks for. ' +
      '⚠️ MEASURED, ONE ROLE — `OFFICE_ADMINISTRATOR`, which is the whole ' +
      'reach of `insurer.update` in the seeded grid. That is worth pinning precisely because it ' +
      'is NARROW: the three sibling picker routes in this message admit one, two and three ' +
      'roles respectively over gates that look alike, and a count would have said nothing about ' +
      'which of them this is.',
    roles: ['OFFICE_ADMINISTRATOR'],
  },
  {
    route: 'GET /reference-data/decline-reasons',
    why:
      'MESSAGE 74 ROW 7h, 2026-12-16 — why an insurer declined, for the submissions pane on ' +
      '`/rfqs/:id`. ⛔ `rfq.insurer.update` ALONE, the `claim.notify` call one row up: ' +
      'recording what an insurer did is that code’s act and the field exists on no other ' +
      'screen, so a reader who may only LOOK at a quote request never meets it. ' +
      '⚠️ MEASURED, ONE ROLE — and the contrast with the loss causes is the ' +
      'reason to read both rows together: that gate also names a single code and admits TWO, ' +
      'because a broker takes the call when a customer rings about a loss. Same shape, different ' +
      'answer, and only the SET says which.',
    roles: ['PLACEMENT_TECHNICAL_OFFICER'],
  },
  {
    route: 'GET /reference-data/loss-causes',
    why:
      'MESSAGE 74 ROW 7g, 2026-12-16 — the categories a loss is registered under, for the ' +
      'claim notification form. ⛔ GATED ON `claim.notify` ALONE, which is NARROWER than ' +
      'every sibling picker route and deliberately so: the field is on that form and nowhere ' +
      'else, so there is no reader of this list who does not hold the act. Decision 170 ruling 1 ' +
      'opens the list the SCREEN needs — it does not open it to everybody who can read a ' +
      'claim, and `claim.read` would have admitted exactly that. ' +
      '⚠️ MEASURED, IT ADMITS TWO ROLES, AND THE SECOND IS THE REASON THIS ROW IS ' +
      'WORTH READING: `SALES_RELATIONSHIP_OFFICER` holds `claim.notify` because a broker takes ' +
      'the call when a customer rings about a loss. A single-code gate is not the same thing as ' +
      'a single-role gate, and only the SET says which this is.',
    roles: ['CLAIMS_OFFICER', 'SALES_RELATIONSHIP_OFFICER'],
  },
  {
    route: 'GET /reference-data/currencies',
    why:
      'MESSAGE 74 ROW 7e, 2026-12-15 — the currencies a premium may be quoted in, for the capture ' +
      'panel on `/rfqs/:id`. \u26d4 GATED ON THE PANEL\u2019S TWO ACTS AND NOT ON ' +
      '`quotation.read`, and the measurement is what makes that reviewable: the field exists ' +
      'only INSIDE the capture/revise form, which is drawn for a holder of `quotation.capture` ' +
      'or `quotation.negotiate` — so a reader who may only LOOK at quotations never meets the ' +
      'box, and admitting them would widen the route past anything that reads it. ' +
      '\ud83d\udd34 MEASURED, THAT ADMITS EXACTLY ONE SEEDED ROLE, which is also the thing ' +
      'this row is here to make visible: `QuotationsSection`\u2019s own header has recorded ' +
      'since 2026-11-06 that `quotation.capture` and `quotation.negotiate` are granted to ' +
      '[PLACEMENT] alone, so no seeded role can tell the two codes apart and the any-of neither ' +
      'adds nor removes anybody TODAY. An office that defines a role holding one and not the ' +
      'other is what the any-of is for, and this set is what will move when it does. ' +
      'Module 7 item 8 (2026-12-28) adds `receipt.record`: a customer may pay in another currency.',
    roles: ['FINANCE_COLLECTIONS_OFFICER', 'PLACEMENT_TECHNICAL_OFFICER'],
  },
  {
    route: 'GET /policies/search',
    why:
      'OWNER DECISION 197, 2026-12-12 (message 71 item 6) \u2014 and this row exists because the ' +
      'widening changed WHO this route admits for the first time. `/audit-trail`\u2019s ' +
      'workflow-history section asks WHICH record\u2019s history to show and the field was a typed ' +
      'uuid; the reason recorded against fixing it was that «NEITHER role that can read this screen ' +
      'holds `policy.read`, `claim.read` or `lead.list.read`», which is true of those three codes ' +
      'and is the wrong question. Decision 170 ruling 1 is that the SCREEN\u2019S OWN permission ' +
      'opens the search it needs, and that section\u2019s permission is `workflow-history.read`. ' +
      'Admitted set BEFORE: BRANCH_DEPARTMENT_MANAGER, CLAIMS_OFFICER, COMPLIANCE_OFFICER, ' +
      'EXECUTIVE_MANAGEMENT, FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER, ' +
      'POLICY_CHECKING_OFFICER, SALES_RELATIONSHIP_OFFICER (eight). After: those eight plus ' +
      'EXTERNAL_AUDITOR (the nine below). A ROUTE widening and never a grant (ruling 2). ' +
      'What keeps it safe is ruling 3, made structural in ' +
      '`policy-search-narrowness.inventory.spec.ts`, which exists BECAUSE of this widening: the ' +
      'new role holds neither `policy.read` nor `document.read`, so for it this route is the only ' +
      'policy-shaped read it has \u2014 five fields, no premium and no commission. ' +
      '\ud83d\udd34 AND `claim.notify` WAS ADDED 2026-12-22 FOR WALK FINDING K2, which admits ' +
      'NOBODY NEW \u2014 measured: CLAIMS_OFFICER already reached this route through ' +
      '`document.read`, so the nine below are unchanged. \u26a0\ufe0f The code was added anyway, ' +
      'because the route a form needs must be opened by the FORM\u2019S OWN permission rather ' +
      'than by whichever unrelated code its holder happens to also have \u2014 an office that ' +
      'defines a claims role WITHOUT `document.read` would otherwise lose the policy picker, and ' +
      'with it every way of raising a claim. \u26d4 And reaching the route was never the whole of ' +
      'K2: see `POLICY_SEARCH_OFFICE_WIDE_CODES` for the owner filter that made this picker ' +
      'answer the empty set for a role that owns no customers.',
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'CLAIMS_OFFICER',
      'COMPLIANCE_OFFICER',
      'EXECUTIVE_MANAGEMENT',
      'EXTERNAL_AUDITOR',
      'FINANCE_COLLECTIONS_OFFICER',
      'PLACEMENT_TECHNICAL_OFFICER',
      'POLICY_CHECKING_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    ],
  },
  {
    route: 'GET /insured-persons/search',
    why:
      'OWNER DECISION 232 ruling 2, 2026-12-27 — an insured person is chosen by name where ' +
      '`/consent` and `/retention-disposal` asked for the internal id. The gate is each screen’s ' +
      'own code plus `customer.360-view.read`, which already lists a customer’s insured persons. ' +
      'The result is the name and the covering customer, three fields.',
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'CLAIMS_OFFICER',
      'COMPLIANCE_OFFICER',
      'DATA_PROTECTION_OFFICER',
      'EXECUTIVE_MANAGEMENT',
      'EXTERNAL_AUDITOR',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    ],
  },
  {
    route: 'GET /leads/search',
    why:
      'OWNER DECISION 232 ruling 2, 2026-12-27 — `/consent` records a lead’s marketing consent ' +
      'and asked for the lead’s internal id. The result is the name and the stage, never a phone ' +
      'or an e-mail; an officer finds their own leads only.',
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'CLAIMS_OFFICER',
      'DATA_PROTECTION_OFFICER',
      'EXECUTIVE_MANAGEMENT',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    ],
  },
  {
    route: 'GET /legal-holds/choices',
    why:
      'OWNER DECISION 232 ruling 2, 2026-12-27 — whoever extends a retention period cites a hold, ' +
      'and the form asked for its internal id. COMPLIANCE_OFFICER holds `retention.extend` and not ' +
      '`legal-hold.manage`, so it is sent what the hold is and its date, never whose records it covers.',
    roles: ['COMPLIANCE_OFFICER', 'DATA_PROTECTION_OFFICER'],
  },
  {
    route: 'GET /vendors/search',
    why:
      'OWNER DECISION 170, applied in message 60 §2 — the CLEAREST non-no-op of the nine picker ' +
      'routes. `/data-sharing-approvals` asks which vendor a data share is requested WITH and the ' +
      'request form is gated on `data-sharing.request`; measured on the seeded grid, `vendor.read` ' +
      'alone refuses FOUR of that code five holders — CLAIMS_OFFICER, FINANCE_COLLECTIONS_OFFICER, ' +
      'PLACEMENT_TECHNICAL_OFFICER and SALES_RELATIONSHIP_OFFICER — so four of the five roles whose ' +
      'job includes requesting a data share could not open the register the field was asking them ' +
      'to copy an id out of. Admitted set BEFORE the widening was five ' +
      '(BRANCH_DEPARTMENT_MANAGER, COMPLIANCE_OFFICER, DATA_PROTECTION_OFFICER, ' +
      'OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR); adding `data-sharing.request` takes it ' +
      'to the nine below. A ROUTE widening and never a grant (ruling 2) — no role received a code, ' +
      'and decision 131 is untouched. `data-sharing.approve` is deliberately NOT in the list: its ' +
      'one holder (DATA_PROTECTION_OFFICER) already arrives on `vendor.read`, so it could never ' +
      'decide anything. What keeps it safe is ruling 3: the result is the name and the type, three ' +
      'fields, pinned by `vendor-search-narrowness.inventory.spec.ts` — and NOT `riskTier`, the ' +
      'office own risk assessment of a counterparty.',
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'CLAIMS_OFFICER',
      'COMPLIANCE_OFFICER',
      'DATA_PROTECTION_OFFICER',
      'FINANCE_COLLECTIONS_OFFICER',
      'OFFICE_ADMINISTRATOR',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    ],
  },
  {
    route: 'GET /admin/users/search',
    why:
      'OWNER DECISION 170, 2026-11-28 — the same decision as the row above and the OPPOSITE ' +
      'measurement, which is why both rows are here. `/complaints` assigns a complaint to the ' +
      "person who will handle it (the owner's own example: «Laila … must assign it to Samer»), so " +
      '`complaint.log` belongs in `USER_SEARCH_CODES` by ruling 1 — and on the seeded grid it ' +
      'WIDENS THE ROUTE TO NOBODY: all five of its holders already reach this route, each by a ' +
      'different code (manager via `dashboard.sales.view`, claims via `consent.manage`, compliance ' +
      'via three, finance via `payment-channel.read`, sales via two). The set below is therefore ' +
      'IDENTICAL before and after, and that is the assertion worth having: it is what would fail if ' +
      'somebody ever reasoned from "the screen was refused at the gate" here, which is false. The ' +
      'gap it really closes is a CUSTOM office role holding `complaint.log` alone, which decision ' +
      '131 makes the ordinary case and which no seeded row can express.',
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'CLAIMS_OFFICER',
      'COMPLIANCE_OFFICER',
      'DATA_PROTECTION_OFFICER',
      'EXECUTIVE_MANAGEMENT',
      'FINANCE_COLLECTIONS_OFFICER',
      'INSURANCE_COMPANY_ADMINISTRATOR',
      'OFFICE_ADMINISTRATOR',
      'PLACEMENT_TECHNICAL_OFFICER',
      'PLATFORM_OPERATOR',
      'SALES_RELATIONSHIP_OFFICER',
      'SYSTEM_SECURITY_ADMINISTRATOR',
    ],
  },
  {
    route: 'GET /rfqs/:id/communications',
    why:
      'Owner, 2026-10-19, door four — THE SAME gate as the RFQ itself, deliberately. A reader who ' +
      'may see the RFQ and not its correspondence, or the reverse, would be a second answer to one ' +
      'question. The write (`POST`) keeps `rfq.communication.log` and is untouched.',
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'COMPLIANCE_OFFICER',
      'DATA_PROTECTION_OFFICER',
      'EXECUTIVE_MANAGEMENT',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    ],
  },
  {
    route: 'GET /insurers/:insurerId/agreement',
    why:
      'Owner decision 211 answer 6 (module 5): «read for the manager, placement, finance and ' +
      'compliance», in the two demo offices and in NO real office — neither code is in the ' +
      "new-office template. The any-of is the read code and the manage code, and the manager's " +
      'manage code adds nobody the read code does not already admit. ⛔ OFFICE_ADMINISTRATOR is ' +
      'ABSENT on purpose: that is her answer 6 differing from the recommendation put to her.',
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'COMPLIANCE_OFFICER',
      'FINANCE_COLLECTIONS_OFFICER',
      'PLACEMENT_TECHNICAL_OFFICER',
    ],
  },
  {
    route: 'POST /insurers/:insurerId/agreement',
    why:
      'Owner decision 211 answer 6 (module 5): «manage for the office manager», in the two demo ' +
      'offices and nowhere else. One role, by name.',
    roles: ['BRANCH_DEPARTMENT_MANAGER'],
  },
  {
    route: 'GET /insurers',
    why:
      'Owner decision 211 answer 6 (module 5), applied through decision 170 ruling 1. The agreement ' +
      "is the fourth tab of the insurer's file, and she decided who reads it in the two demo offices: " +
      'manager, placement, finance, compliance. MEASURED 2026-12-24: finance does not hold ' +
      '`insurer.read`, so the route admits the two agreement codes beside it. The set is the seven ' +
      'holders of `insurer.read` plus FINANCE_COLLECTIONS_OFFICER, and nobody else. ⛔ A route ' +
      'widening and never a grant: nobody gained `insurer.read`, and no write is widened.',
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'COMPLIANCE_OFFICER',
      'EXECUTIVE_MANAGEMENT',
      'EXTERNAL_AUDITOR',
      'FINANCE_COLLECTIONS_OFFICER',
      'OFFICE_ADMINISTRATOR',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    ],
  },
  {
    route: 'GET /insurers/:id',
    why:
      'Owner decision 211 answer 6 (module 5), applied through decision 170 ruling 1. The agreement ' +
      "is the fourth tab of the insurer's file, and she decided who reads it in the two demo offices: " +
      'manager, placement, finance, compliance. MEASURED 2026-12-24: finance does not hold ' +
      '`insurer.read`, so the route admits the two agreement codes beside it. The set is the seven ' +
      'holders of `insurer.read` plus FINANCE_COLLECTIONS_OFFICER, and nobody else. ⛔ A route ' +
      'widening and never a grant: nobody gained `insurer.read`, and no write is widened.',
    roles: [
      'BRANCH_DEPARTMENT_MANAGER',
      'COMPLIANCE_OFFICER',
      'EXECUTIVE_MANAGEMENT',
      'EXTERNAL_AUDITOR',
      'FINANCE_COLLECTIONS_OFFICER',
      'OFFICE_ADMINISTRATOR',
      'PLACEMENT_TECHNICAL_OFFICER',
      'SALES_RELATIONSHIP_OFFICER',
    ],
  },
];

/*
 * ⚠️ «THE TWO DEMO OFFICES» IS THREE SINCE OWNER DECISION 220 (24 December) — AND EVERY
 * SENTENCE BELOW IS STILL TRUE AS WRITTEN, which is why none of them is edited.
 *
 * This spec reads the SEED GRID (`packages/db/prisma/seed-data/permissions.ts`), and the grid
 * seeds the default office's roles, which the demo seeder then mirrors into office B. ⟶ «the
 * two demo offices» is the correct sentence ABOUT THAT MIRROR.
 *
 * Office C's single role is built by `seed-demo-office-c.ts` from the CATALOGUE instead —
 * every code a brokerage office may hold, derived rather than listed, so ruling 3's «يأخذ كل
 * صلاحية جديدة تلقائياً» holds with no grid entry at all. ⛔ Nothing in this file reaches it,
 * and ⛔ no real office and no new-office template gained a code, which is ruling 2.
 */
describe('a widened route is specified by the exact role set that reaches it', () => {
  const routes = routeCodes();
  const roles = roleCodes();

  it('resolved the three sources, so an empty answer cannot read as a clean one', () => {
    // NON-VACUITY. Every assertion below is of the form "this set equals that set", and a parser
    // that resolved nothing makes every one of them compare empty to empty and pass.
    expect(routes.size).toBeGreaterThan(300);
    expect(roles.size).toBeGreaterThanOrEqual(13);
    /*
     * THIRTEEN SINCE THE AUTHORISED MAILBOX WIDENING (decision 25, 2026-10-20) — re-stated
     * deliberately, not relaxed. `PROVIDER_CODES` gained `email.integration.read` and
     * `email.integration.manage` because the invitation that is the only door into a brand-new
     * organization leaves from the PROVIDER's own connected mailbox, and the provider held neither
     * code, so the channel was real in tests and unreachable in life.
     *
     * It is a PIN rather than a floor on purpose: a fourteenth code reaching the provider is a
     * capability decision and must fail here until somebody records it.
     *
     * 🔴 AND IT DID, ON 2026-11-30 — THE GUARD WORKING EXACTLY AS ITS OWN SENTENCE PREDICTED.
     * `provider.organization.deactivate` is the fourteenth: owner decision 168 gives the platform
     * operator «تعطيل» and «إعادة تفعيل» for an office and an insurance company, and decision 180
     * ruling 7 names THIS role as the holder. So the capability decision exists and is cited, and
     * the figure moves with it rather than the pin being relaxed to a floor.
     *
     * ⛔ Still a pin. A FIFTEENTH must fail here too.
     *
     * 🔴 AND IT DID, ON 2026-12-02 — THE SECOND TIME, AND THE SENTENCE ABOVE IS WHY THE FIGURE
     * MOVES RATHER THAN THE PIN BEING RELAXED. `provider.legal-value.declare` is the fifteenth:
     * OWNER DECISION 135's «ما يُبنى» item 3 asks for it in her own words — «صلاحية منصّة خاصة
     * بالإضافة، مخفية عن مصفوفة المكاتب كبقية `provider.*`» — so the capability decision exists,
     * is cited, and names this role as the only place a PLATFORM code belongs.
     *
     * ⚠️ AND IT IS THE THIRD CROSS-OFFICE CODE IN THE SET, which is the part worth re-reading
     * before the sixteenth: the figure it writes carries `organizationId IS NULL` and EVERY office
     * reads it. What keeps that safe is NOT this grant — it is
     * `LegalValue_provider_rows_writable_by_the_provider`, which joins `app.current_org_id` to
     * `Organization.type` in the database and is proven by attempting the write as `ibms_app`
     * inside migration `20270102110000`.
     *
     * ⛔ Still a pin. A SIXTEENTH must fail here too.
     */
    expect(roles.get('PLATFORM_OPERATOR')?.size).toBe(15);
    /*
     * EIGHT SINCE OWNER DECISION 11, 2026-10-17 — re-stated deliberately, not relaxed.
     *
     * It was six. `branch.read` and `department.read` were added because a role trusted to provision
     * users must be able to read the two lists the provisioning form makes mandatory. A pinned SIZE
     * is the point: it is the thing that refuses a NINTH code arriving without a decision, which is
     * the failure mode a tolerant assertion exists to prevent. If this fails, read entry 49 and the
     * grants file's header before changing the number.
     */
    expect(roles.get('INSURANCE_COMPANY_ADMINISTRATOR')?.size).toBe(8);
  });

  it('a CUSTOM office role holding `complaint.log` ALONE reaches both pickers /complaints needs', () => {
    /*
     * 🔴 THE ASSERTION THE SEEDED GRID CANNOT MAKE — OWNER DECISION 170, and the only thing that
     * bites when `complaint.log` is taken out of `USER_SEARCH_CODES`.
     *
     * Measured: adding that code to the USER list widens the route to NOBODY on the seeded grid, because
     * all five of its holders already arrive by some other code. So the `GET /admin/users/search` row
     * above is IDENTICAL before and after the widening, and removing the code again would leave it
     * GREEN — a plant that fails to bite, which reads exactly like a guard that works.
     *
     * The gap the widening really closes is a role holding `complaint.log` and NOTHING ELSE. Decision
     * 131 makes that the ordinary case rather than a contrivance: a new office starts with the
     * office-administrator role alone and DEFINES the rest itself, so "Complaints Officer" with one
     * code is what an office writes on its first afternoon. No seeded row can express it — every
     * seeded holder of the code holds more — which is why this is asserted against the route's own
     * CODE LIST instead of against the grid.
     *
     * ⛔ It is NOT a grant. No role receives a code here; the set is constructed in this test and says
     *   so (ruling 2).
     */
    const customRole = new Set(['complaint.log']);
    for (const route of ['GET /admin/users/search', 'GET /claims/search']) {
      const codes = routes.get(route);
      expect(codes, `${route} is not a route in any controller`).toBeDefined();
      expect(
        codes!.some((c) => customRole.has(c)),
        `${route} refuses a role holding \`complaint.log\` alone. /complaints is gated on that code ` +
          'and needs this picker to do its job, so decision 170 ruling 1 puts the code in the route ' +
          'any-of. On the SEEDED grid removing it changes nothing — this is the assertion that ' +
          'notices.',
      ).toBe(true);
    }

    /*
     * AND THE OPPOSITE DIRECTION, so this does not become "every route admits everybody". A role
     * holding `complaint.log` alone must NOT reach a picker whose screens it has no business on.
     */
    for (const route of [
      'GET /employees/search',
      'GET /documents/search',
      'GET /insurers/search',
    ]) {
      expect(
        routes.get(route)!.some((c) => customRole.has(c)),
        `${route} admits a role holding \`complaint.log\` alone. Decision 170 opens the pickers a ` +
          'SCREEN needs, not every picker in the product.',
      ).toBe(false);
    }
  });

  it('a CUSTOM office role holding `data-sharing.request` ALONE reaches the vendor picker', () => {
    /*
     * 🔴 THE NEW-OFFICE HALF OF DECISION 170, FOR THE VENDOR ROUTE — message 60 §2.
     *
     * Decision 131: a new office starts with the OFFICE_ADMINISTRATOR role and nothing else, and
     * defines the rest itself. So the ordinary shape of a real office is a role carrying exactly the
     * codes one job needs — here, a data-sharing requester who was never given the vendor register's
     * read code, because reading the register is not their job. On the seeded grid four such roles
     * already exist (CLAIMS_OFFICER, FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER,
     * SALES_RELATIONSHIP_OFFICER), and this asserts the SINGLE-code case they generalise.
     */
    const customRole = new Set(['data-sharing.request']);
    const codes = routes.get('GET /vendors/search');
    expect(
      codes,
      'GET /vendors/search is not a route in any controller',
    ).toBeDefined();
    expect(
      codes!.some((c) => customRole.has(c)),
      'GET /vendors/search refuses a role holding `data-sharing.request` alone. ' +
        '/data-sharing-approvals is gated on that code and needs this picker to name the vendor a ' +
        'share is requested with, so decision 170 ruling 1 puts the code in the route any-of.',
    ).toBe(true);

    /*
     * AND THE OPPOSITE DIRECTION, so this does not become "every route admits everybody".
     */
    for (const route of [
      'GET /employees/search',
      'GET /claims/search',
      'GET /admin/branches/search',
    ]) {
      expect(
        routes.get(route)!.some((c) => customRole.has(c)),
        `${route} admits a role holding \`data-sharing.request\` alone. Decision 170 opens the ` +
          'pickers a SCREEN needs, not every picker in the product.',
      ).toBe(false);
    }
  });

  it('a REAL NEW OFFICE reaches the vendor picker on the register own read code', () => {
    /*
     * The other end of decision 131: the ONE role a brand-new office is given. It holds
     * `vendor.read` and NOT `data-sharing.request`, so it reaches this route by the register's own
     * code and the widening is invisible there — which is correct rather than a gap: an office that
     * has not yet defined a data-sharing role has nobody to be stuck.
     *
     * ⚠️ Pinned in BOTH directions, because the second half is the one that would quietly change:
     * if the office-administrator role were ever given `data-sharing.request`, this route would stop
     * being the clean illustration of "a route widening reaches nobody in a new office" and the
     * comment in `picker-search.config.ts` would be wrong.
     */
    const officeAdmin = roles.get('OFFICE_ADMINISTRATOR');
    expect(
      officeAdmin,
      'OFFICE_ADMINISTRATOR is not a seeded role',
    ).toBeDefined();
    expect(officeAdmin!.has('vendor.read')).toBe(true);
    expect(
      officeAdmin!.has('data-sharing.request'),
      'OFFICE_ADMINISTRATOR now holds `data-sharing.request`. The vendor route is documented in ' +
        '`picker-search.config.ts` as invisible in a real new office on that basis; update both.',
    ).toBe(false);
  });

  it('resolves a SPREAD of a named code list, which is how every picker route is declared', () => {
    /*
     * THE MECHANISM, PINNED RATHER THAN INCIDENTALLY EXERCISED.
     *
     * The two decision-170 rows above would fail loudly if spread resolution broke — that is how the
     * blindness was found in the first place. But they would fail for a reason that reads like a
     * wrong role set rather than like a parser fault, so the parser is asserted on its own.
     *
     * All NINE picker routes are checked, not only the ones a decision touched: every one is
     * declared `@RequirePermissions(...X_SEARCH_CODES)`, and before this parser understood a spread
     * each of them resolved to zero codes and therefore read as reachable by nobody.
     */
    for (const route of [
      'GET /customers/search',
      'GET /employees/search',
      'GET /insurers/search',
      'GET /policies/search',
      'GET /admin/users/search',
      'GET /admin/branches/search',
      'GET /documents/search',
      'GET /claims/search',
      'GET /vendors/search',
    ]) {
      expect(
        routes.get(route)?.length ?? 0,
        `${route} resolved to no permission codes. Every picker route is declared as a SPREAD of a ` +
          'named list in `common/picker-search.config.ts`, so a parser that reads only quoted ' +
          'literals inside the decorator sees an ungated route — which is what this spec did until ' +
          'decision 170 added a row naming one.',
      ).toBeGreaterThan(0);
    }
  });

  describe.each(DECIDED)('$route', ({ route, roles: decided }) => {
    it('names codes that exist and is actually declared on a route', () => {
      const codes = routes.get(route);
      expect(codes, `${route} is not a route in any controller`).toBeDefined();
      expect(
        codes!.length,
        `${route} names no permission at all, so this row proves nothing`,
      ).toBeGreaterThan(0);
    });

    it('is reachable by EXACTLY the decided roles, and by no others', () => {
      const codes = routes.get(route)!;
      // ANY-OF, because `PermissionsGuard` is `required.some`. The union, not the intersection.
      const reach = [...roles.entries()]
        .filter(([, held]) => codes.some((c) => held.has(c)))
        .map(([name]) => name)
        .sort();
      /*
       * AN EXACT SET. A count would survive a substitution — eleven roles could become eleven
       * different roles — which is the assertion class this project spent a module correcting, and
       * the owner restated it here as "a count is not a set".
       */
      expect(reach).toEqual([...decided].sort());
    });
  });

  it("RE-STATED: the subset no longer holds, and item 1's code choice survives anyway", () => {
    /*
     * OWNER DECISION 11, 2026-10-17 — AND THIS TEST BREAKING IS WHAT IT WAS BUILT FOR.
     *
     * The previous assertion was that the company administrator's codes are a strict SUBSET of the
     * provider's, which is what proved that no shared code could separate the two and therefore why
     * item 1 named `provider.office.administrator.invite` rather than `user.manage`. The owner then
     * granted the company administrator `branch.read` and `department.read`, which the provider does
     * NOT hold — so the subset is gone, by decision.
     *
     * Her instruction was explicit: "RE-STATE it, deliberately and in writing; do not delete it and
     * do not relax it." So the replacement says what is now true and why item 1 is unaffected:
     *
     *   1. The subset is BROKEN, and this test asserts the direction of the break — exactly the two
     *      org-unit reads and nothing else. A third code appearing on the company administrator that
     *      the provider lacks fails here, because that would be a capability decision nobody recorded.
     *
     *   2. Item 1's choice survives, and the reason is that it never depended on the subset. It
     *      depended on `provider.*` codes being PLATFORM-scoped and held by `PLATFORM_OPERATOR`
     *      alone, which is still true and is asserted below. A PLATFORM-scoped code still separates
     *      the provider from every office role.
     *
     * What DID change is the asserted role SET for the two widened routes, which is now five — and
     * that is pinned by name in `DECIDED` above rather than inferred here.
     */
    const prov = roles.get('PLATFORM_OPERATOR')!;
    const comp = roles.get('INSURANCE_COMPANY_ADMINISTRATOR')!;

    // The break, by name and in one direction only.
    expect([...comp].filter((c) => !prov.has(c)).sort()).toEqual([
      'branch.read',
      'department.read',
    ]);

    // Still true, and this is the half item 1 actually rests on: every `provider.*` code is held by
    // the provider alone, so naming one in an any-of reaches no office role and no company.
    const providerOnly = [...prov].filter((c) => c.startsWith('provider.'));
    expect(providerOnly.length).toBeGreaterThan(0);
    for (const code of providerOnly) {
      for (const [name, held] of roles) {
        if (name === 'PLATFORM_OPERATOR') continue;
        expect(
          held.has(code),
          `${name} holds ${code}, which is PLATFORM-scoped and should reach the provider alone — ` +
            "item 1's code choice rests on this and would need re-taking",
        ).toBe(false);
      }
    }
  });

  it('the shared-code asymmetry is EXACTLY these codes, in both directions, by name', () => {
    /*
     * THE SECOND BREAK OF ONE PROPERTY, RE-STATED RATHER THAN RELAXED — the same instruction the
     * sibling test above carries, applied to the other direction.
     *
     * ## What this used to assert, and why it was true
     *
     * The company administrator's codes were a strict SUBSET of the provider's. So any code the
     * provider shared with an office role was necessarily on the company administrator too, and an
     * any-of naming such a code reached all three. Only a `provider.*` code — PLATFORM-scoped and
     * held by `PLATFORM_OPERATOR` alone — could widen a route to the provider without the company
     * administrator coming with it. That is the fact item 1's `GET /admin/branches` choice was
     * made on.
     *
     * ## It is broken in BOTH directions now, and this test is the record of exactly how
     *
     *   * company-but-not-provider: `branch.read`, `department.read` — owner decision 11,
     *     2026-10-17, asserted by name in the sibling test above.
     *   * provider-and-offices-but-not-company: `email.integration.read`,
     *     `email.integration.manage` — the authorised mailbox widening, decision 25, 2026-10-20.
     *
     * ## ITEM 1's CHOICE SURVIVES, and the reason is NOT this property
     *
     * It never rested on the subset. It rested on `provider.*` codes being PLATFORM-scoped and
     * held by `PLATFORM_OPERATOR` alone — still true, and still asserted in the sibling test. What
     * the widening adds is a SECOND class of code that reaches the provider and the offices but not
     * the company. That is a new option nobody has chosen, not a contradiction of a choice already
     * made.
     *
     * So the assertion is now the asymmetry ITSELF, by name and in both directions. A THIRD code
     * appearing in either direction fails here, because that would be a capability change nobody
     * recorded — which is the property this test was built to defend, unchanged in strength.
     */
    const prov = roles.get('PLATFORM_OPERATOR')!;
    const comp = roles.get('INSURANCE_COMPANY_ADMINISTRATOR')!;

    const office = [...roles.entries()].filter(
      ([n]) =>
        n !== 'PLATFORM_OPERATOR' && n !== 'INSURANCE_COMPANY_ADMINISTRATOR',
    );
    const shared = [...prov].filter((c) =>
      office.some(([, held]) => held.has(c)),
    );
    expect(
      shared.length,
      'no code is shared at all — the parser drifted',
    ).toBeGreaterThan(0);

    // Direction one: shared with an office role, and NOT on the company administrator.
    expect(
      shared.filter((c) => !comp.has(c)).sort(),
      'the provider/office-but-not-company set has changed. Two codes are expected and recorded ' +
        '(the mailbox widening, decision 25); a third means a capability moved without a decision',
    ).toEqual(['email.integration.manage', 'email.integration.read']);

    // Direction two: on the company administrator and NOT on the provider. Asserted here as well
    // as in the sibling test on purpose — this file is where a reader comes to ask "what is the
    // relationship between these three role sets", and half an answer sends them to the wrong place.
    expect(
      [...comp].filter((c) => !prov.has(c)).sort(),
      'the company-but-not-provider set has changed (owner decision 11)',
    ).toEqual(['branch.read', 'department.read']);
  });
});
