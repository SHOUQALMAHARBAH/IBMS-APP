/*
 * Demo/dummy-data seed script — NOT part of the automated test suite.
 *
 * 🔴 THE BODY OF THIS SCRIPT IS `seed-demo-core.ts`, AND THE SPLIT IS LOAD-BEARING.
 *
 * What is left here is the vitest harness and nothing else: boot the app, run the preflight,
 * seed both offices, write the report, release the logins. Every helper, every pipeline stage
 * and `seedOrganization` itself live in `./seed-demo-core`, with that file's header explaining
 * why — in short, a vitest file cannot be imported without running, and message 69's top-up had
 * to reuse this machinery rather than own a second copy of it.
 *
 * ⟶ Read `./seed-demo-core.ts` for how the seeding works and `README-SEED-DEMO.md` for how to
 * run it. ⛔ Nothing moved between the two files changed behaviour: the move was mechanical.
 *
 * Run it with `npm run seed:demo -w api` and a `DEMO_PASSWORD` in the environment. It writes to
 * the DEV database through the real HTTP API, never to `.env.test`.
 */
import { ensureSystemAccount } from './system-account';
import { raiseDemoHeldPolicyRenewals } from './seed-demo-broker-relations';
import { it } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { prisma as rawPrisma } from '@ibms/db';
import { createTestApp } from '../test/utils/test-app';
import { HALTED_STAGES } from './demo-chain-plan';
import { ensureDemoInsurerCompanies } from './seed-demo-insurer-companies';
import {
  ACTOR_ROLE_DEFS,
  DEMO_ORGS,
  DEMO_PASSWORD,
  NUM,
  ORG_A_ID,
  ORG_A_LEGAL_NAME,
  ORG_A_LEGAL_NAME_AR,
  ORG_A_SLUG,
  ORG_B_ID,
  ORG_B_LEGAL_NAME,
  ORG_B_LEGAL_NAME_AR,
  ORG_B_SLUG,
  ORG_B_SUBDOMAIN,
  assertEveryStepWorked,
  brokenPromises,
  ensureOfficeAdministrator,
  ensureQuoteResponsePeriod,
  ensureDefaultDurations,
  ensureRetentionDefaults,
  expireOfficeLicenceAwaitingDeclaration,
  findLockedDemoActors,
  newTally,
  preflight,
  releaseActorsForHumanLogin,
  seedOrganization,
  verifyBothOfficesCarryTheDemoLicence,
  verifyWalkthroughNamesTheOffices,
  type OrgSeedSummary,
} from './seed-demo-core';

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

it(
  'seeds demo data for two Organizations through the real API',
  async () => {
    const tally = newTally();
    // Two offices are the POINT of this script, so the one-Organization guard in
    // `createTestApp` does not apply to it — see `CreateTestAppOptions`. Passing this is what
    // makes the run repeatable: before it, the first run created Office B and every later run
    // was refused before reaching a single line of seeding logic.
    const app = await createTestApp({ multipleOrganizationsAreExpected: true });
    // Captured rather than allowed to propagate, so the release below still runs
    // and can never replace the error that actually caused it.
    let fatal: Error | undefined;
    try {
      console.log('Running preflight checks...');
      await preflight();

      console.log('Ensuring Office B exists...');
      const existingOrgB = await rawPrisma.organization.findUnique({
        where: { id: ORG_B_ID },
      });
      if (!existingOrgB) {
        await rawPrisma.organization.create({
          data: {
            id: ORG_B_ID,
            legalName: ORG_B_LEGAL_NAME,
            legalNameAr: ORG_B_LEGAL_NAME_AR,
            subdomain: ORG_B_SUBDOMAIN,
            // Brokerage office, not an insurance company. `OrganizationType` carries NO default:
            // neither kind is a safe fallback for the other, so every creator states which it is.
            type: 'BROKERAGE_OFFICE',
            // Required for a brokerage office by the `Organization_broker_kind_matches_type`
            // CHECK. The compiler cannot ask for it — a nullable column is optional in
            // Prisma's CreateInput — so the database is what refuses its absence.
            brokerKind: 'CORPORATE',
          },
        });
      }
      // The new-office rule. Runs on every pass, not just on creation, so an
      // Office B created by an earlier version of this script also ends up with
      // one — the same reason every other step here is idempotent.
      for (const orgId of [ORG_A_ID, ORG_B_ID]) {
        await ensureOfficeAdministrator(orgId);
        await ensureSystemAccount(orgId);
        // Module 5: office B's quote-response period, mirrored from office A's (a no-op for A).
        await ensureQuoteResponsePeriod(orgId);
        await ensureDefaultDurations(orgId);
        await ensureRetentionDefaults(orgId);
      }

      /*
       * Both demo offices take the owner's names (decision 150 ruling 6). Idempotent and
       * unconditional: office A already existed under the base seed's placeholder, so this is a
       * rename rather than a creation, and it must run on every pass for the same reason every
       * other step here does.
       */
      for (const [orgId, legalName, legalNameAr] of [
        [ORG_A_ID, ORG_A_LEGAL_NAME, ORG_A_LEGAL_NAME_AR],
        [ORG_B_ID, ORG_B_LEGAL_NAME, ORG_B_LEGAL_NAME_AR],
      ] as const) {
        await rawPrisma.organization.update({
          where: { id: orgId },
          data: { legalName, legalNameAr },
        });
      }
      verifyWalkthroughNamesTheOffices();
      const orgAName = ORG_A_LEGAL_NAME;

      // Each Organization is seeded independently — a hard failure in Office A
      // (e.g. its actor accounts could not be provisioned) must not prevent
      // Office B from being attempted, and vice versa.
      const summaries: OrgSeedSummary[] = [];
      for (const [orgId, orgSlug, orgLabel] of [
        [ORG_A_ID, ORG_A_SLUG, orgAName],
        [ORG_B_ID, ORG_B_SLUG, ORG_B_LEGAL_NAME],
      ] as const) {
        try {
          summaries.push(
            await seedOrganization(app, orgId, orgSlug, orgLabel, tally),
          );
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          console.error(`\n!!! ${orgLabel} FAILED entirely: ${message}\n`);
          tally.errors.push(`[org:${orgSlug}] ${message}`);
        }
      }

      // Module 13 — the held-policy renewal sweep, once, so a policy held through another broker
      // that ends inside the renewal window already shows its opportunity in the demo.
      try {
        await raiseDemoHeldPolicyRenewals(app);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        tally.errors.push(`[heldPolicyRenewals] ${message}`);
      }

      // Module 19 part 1 — the two demo insurance companies of the portal, their accounts, and
      // an insurer record linked to each in both demo offices. Its own file; see its header.
      try {
        const portal = await ensureDemoInsurerCompanies(
          [ORG_A_ID, ORG_B_ID],
          DEMO_PASSWORD,
        );
        for (const company of portal.companies) {
          console.log(
            `- demo insurance company ${company.slug}: ${company.accounts.length} accounts, linked in ${company.linkedInOffices} offices`,
          );
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`\n!!! demo insurance companies FAILED: ${message}\n`);
        tally.errors.push(`[demo-insurance-companies] ${message}`);
      }

      /*
       * MESSAGE 46 §2.2 — office B's licence goes past expiry LAST, once everything it was going
       * to produce has been produced. See `expireOfficeLicenceAwaitingDeclaration`'s header for
       * why the order is load-bearing and why office A keeps a valid term.
       */
      const officeB = summaries.find((s) => s.orgSlug === ORG_B_SLUG);
      if (officeB) {
        console.log(
          "Putting Office B's licence past expiry, awaiting its declaration...",
        );
        await expireOfficeLicenceAwaitingDeclaration(app, officeB, tally);
      }

      // ------------------------------------------------------------------
      // Report
      // ------------------------------------------------------------------
      const totalCreated = Object.values(tally.created).reduce(
        (a, b) => a + b,
        0,
      );
      const totalFailed = Object.values(tally.failed).reduce(
        (a, b) => a + b,
        0,
      );

      console.log('\n================ DEMO SEED SUMMARY ================');
      for (const summary of summaries) {
        console.log(`\n${summary.orgLabel}:`);
        console.log(
          `  customers: ${summary.customersCreated} (of which ${summary.leadFunnelCustomers} came through the lead funnel)`,
        );
        console.log(
          `  full pipelines completed (ACTIVE-track policies): ${summary.fullPipelinesCompleted}`,
        );
        console.log(
          `  invoices: ${summary.invoicesCreated} (${summary.receiptsRecorded} collected), ` +
            `claims: ${summary.claimsCreated} (${summary.claimsSettled} settled)`,
        );
        // Message 53 §2 item 1 — printed against the policy count, because what matters is
        // whether EVERY placement earned one: a short figure names how many were refused.
        console.log(
          `  commission ledger entries: ${summary.commissionRecorded} of ` +
            `${summary.fullPipelinesCompleted} issued policies`,
        );
        /*
         * 🔴 WHICH CUSTOMER SITS AT WHICH STAGE — message 46 §2.1 asks for this by name.
         *
         * A presenter needs to be able to FIND the half-finished work, and a count cannot tell
         * them where to click. Customer names are seed data (generated here, from this script's
         * own pools) so printing them discloses nothing about anybody.
         */
        console.log('  chains halted on purpose:');
        for (const stage of HALTED_STAGES) {
          const at = summary.haltedChains.filter((c) => c.halted === stage);
          if (at.length === 0) {
            console.log(
              `    ${stage.padEnd(28)} NONE — the presenter has nothing to open at this stage`,
            );
            continue;
          }
          for (const chain of at) {
            const extra =
              chain.halted === 'rfqIssuedAwaitingEvidence'
                ? `  (${chain.insurerCount} insurer(s), evidence waiting: ${chain.evidenceWaiting ? 'yes' : 'NO'})`
                : '';
            console.log(
              `    ${stage.padEnd(28)} ${chain.customerLabel}${extra}`,
            );
          }
        }
        console.log(`  demo login (password for all: ${DEMO_PASSWORD}):`);
        for (const actor of Object.values(summary.actors)) {
          console.log(`    ${actor.label.padEnd(32)} ${actor.email}`);
        }
      }
      console.log(
        `\nRows created: ${totalCreated}  |  Failed attempts: ${totalFailed}`,
      );
      if (totalFailed > 0) {
        console.log(
          '\nFirst 20 failures (everything else above still got created; this run ends with an error):',
        );
        for (const line of tally.errors.slice(0, 20))
          console.log(`  - ${line}`);
        if (tally.errors.length > 20)
          console.log(
            `  ... and ${tally.errors.length - 20} more (see the full report file).`,
          );
      }
      console.log('=====================================================\n');

      await verifyBothOfficesCarryTheDemoLicence();

      const reportPath = path.join(__dirname, 'seed-demo-report.json');
      fs.writeFileSync(
        reportPath,
        JSON.stringify(
          {
            generatedAt: new Date().toISOString(),
            config: NUM,
            // The password is deliberately NOT written here. This file is gitignored, but "not
            // committed" is not the same as "not on disk": the whole point of taking the password
            // from the environment is that it stops existing in a file anybody can open, and a
            // report that helpfully records it puts it straight back. Whoever set DEMO_PASSWORD for
            // the run is the one who knows it.
            passwordRecorded: false,
            totals: {
              created: tally.created,
              failed: tally.failed,
              expected: tally.expected,
            },
            errors: tally.errors,
            organizations: summaries.map((s) => ({
              orgId: s.orgId,
              orgLabel: s.orgLabel,
              customersCreated: s.customersCreated,
              leadFunnelCustomers: s.leadFunnelCustomers,
              fullPipelinesCompleted: s.fullPipelinesCompleted,
              invoicesCreated: s.invoicesCreated,
              claimsCreated: s.claimsCreated,
              receiptsRecorded: s.receiptsRecorded,
              claimsSettled: s.claimsSettled,
              commissionRecorded: s.commissionRecorded,
              /*
               * 🔴 THE STAGE TABLE GOES IN THE FILE, NOT ONLY IN THE CONSOLE — message 46 §2.1
               * asks for the run to name which customer sits at which stage.
               *
               * Measured 2026-11-18: vitest SWALLOWS the seeder's `console.log` output, so the
               * summary printed at the end of a successful run reaches nobody. The report file is
               * what a presenter can actually open — and it is the one place the stage table is
               * guaranteed to survive the runner.
               *
               * Customer names are seed data, generated by this script's own pools, so writing
               * them here discloses nothing about anybody.
               */
              haltedChains: s.haltedChains.map((c) => ({
                stage: c.halted,
                customer: c.customerLabel,
                ...(c.halted === 'rfqIssuedAwaitingEvidence'
                  ? {
                      rfqId: c.rfqId,
                      insurerCount: c.insurerCount,
                      evidenceWaiting: c.evidenceWaiting,
                    }
                  : {}),
              })),
              actors: Object.fromEntries(
                Object.entries(s.actors).map(([key, actor]) => [
                  key,
                  { email: actor.email, label: actor.label },
                ]),
              ),
            })),
          },
          null,
          2,
        ),
      );
      console.log(`Full report written to ${reportPath}`);
    } catch (err) {
      fatal = err instanceof Error ? err : new Error(String(err));
    }

    // Reached on every path — the catch above swallows anything the body threw.
    // Deliberately not a `finally`: throwing out of one is `no-unsafe-finally`,
    // and it would swallow the real error on its way past.
    console.log('');
    console.log('Releasing actor logins for human sign-in (MFA reset)...');
    await releaseActorsForHumanLogin();
    const stillLocked = await findLockedDemoActors();
    const totalActors = DEMO_ORGS.length * ACTOR_ROLE_DEFS.length;
    console.log(
      stillLocked.length === 0
        ? `All ${totalActors} demo accounts released — password-only sign-in, ` +
            'MFA enrolment on first login.'
        : `!!! ${stillLocked.length} demo account(s) STILL LOCKED.`,
    );

    await app.close();
    await rawPrisma.$disconnect();

    if (fatal) throw fatal;
    if (brokenPromises.length > 0) {
      throw new Error(
        `Seeding finished and the data is in place, but ${brokenPromises.length} promise(s) that ` +
          `docs/first-run.md makes to its reader could NOT be confirmed against this run:\n  - ` +
          `${brokenPromises.join('\n  - ')}\n` +
          'The environment is usable; the DOCUMENT is wrong until that is fixed.',
      );
    }
    if (stillLocked.length > 0) {
      throw new Error(
        `Seeding finished, but ${stillLocked.length} demo account(s) are still ` +
          `behind a six-digit prompt nobody can answer: ` +
          `${stillLocked.join(', ')}. Their TOTP secret was generated in this ` +
          `process and never shown to anyone. Clear MfaCredential and set ` +
          `mfaEnabled = false for them before demoing.`,
      );
    }
    // Last: the accounts are open and the guide was checked, so nothing is lost by failing here.
    assertEveryStepWorked(tally);
  },
  30 * 60_000,
);
