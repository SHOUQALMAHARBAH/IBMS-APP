import { ensureOfficeAdministratorFor, rawPrisma } from '../tenant-prisma';

/**
 * STANDING UP A SECOND OFFICE IN db-test, AND TAKING IT BACK DOWN — the protocol
 * `tenant-isolation.e2e-spec.ts` arrived at, extracted so a cross-office spec does not have to
 * rediscover it.
 *
 * ## 🔴 THE RULE THIS EXISTS FOR: db-test MUST HOLD EXACTLY ONE Organization
 *
 * `createTestApp()` REFUSES TO BOOT while two exist, and `POST /auth/signup` refuses to guess
 * which office a new account belongs to — so a second Organization left behind by one spec file
 * breaks **every spec that provisions a user** for the rest of the run, with no visible connection
 * to the file that caused it.
 *
 * MEASURED, because this was learned the expensive way: owner message 65's two new cross-office
 * specs stood up a second office and did not remove it. **154 e2e tests failed across a dozen
 * unrelated files**, every one reporting «2 Organizations exist in the database "ibms_test" …, so
 * POST /auth/signup will refuse with a bare 500», and one of them stating the contract outright:
 * *«this suite depends on db-test holding exactly one brokerage office»*.
 *
 * ## THE ORDER, WHICH IS THE WHOLE INTERFACE
 *
 *   1. `removeSecondOffice(id)` **FIRST, BEFORE `createTestApp()`** — self-heals a leftover from a
 *      crashed run. With the calls the other way round the boot guard fires before the sweep can
 *      run, and the suite cannot recover from its own mess.
 *   2. `createTestApp()`.
 *   3. Provision every account the spec needs, **while exactly one Organization exists**.
 *   4. `standUpSecondOffice(id, label)` — only now.
 *   5. `removeSecondOffice(id)` in `afterAll`, after `app.close()`.
 *
 * ⚠️ AND THE ID MUST BE A CONSTANT, NEVER TIMESTAMPED. A timestamped id cannot be swept by step 1,
 *   so a crashed run leaves an office nothing will ever clean up — which is the failure mode this
 *   helper exists to prevent, reintroduced through the door marked «avoid collisions».
 */

/**
 * A second `BROKERAGE_OFFICE`, with the office administrator a real office gets.
 *
 * ⚠️ Written as the OWNER with `organizationId` spelled out by every caller: the column's default
 *   is `dbgenerated()` reading `app.current_org_id`, and the owner connection sets no tenant
 *   context, so a row written without it lands nowhere useful.
 */
export async function standUpSecondOffice(
  id: string,
  label: string,
): Promise<void> {
  await rawPrisma.organization.create({
    data: {
      id,
      legalName: `${label} (e2e second office)`,
      legalNameAr: 'مكتب ثانٍ للاختبار',
      subdomain: id,
      // `OrganizationType` carries NO default: neither kind is a safe fallback for the other, so
      // every creator states which it is.
      type: 'BROKERAGE_OFFICE',
      // Required for a brokerage office by the `Organization_broker_kind_matches_type` CHECK. The
      // compiler cannot ask for it — a nullable column is optional in Prisma's CreateInput — so
      // the DATABASE is what refuses its absence.
      brokerKind: 'CORPORATE',
    },
  });
  // Every office needs a route to user administration. A fixture office that skipped it would be
  // modelling an office nobody could provision a user in.
  await ensureOfficeAdministratorFor(id);
}

/**
 * Remove it — every tenant-scoped row, then the Organization.
 *
 * ⚠️ A leftover child row's foreign key pins the Organization in place and defeats the self-heal
 *   entirely. The first three versions of this handled that by ORDERING the deletes and learned
 *   the order from CI one table per twenty-minute run; this one suspends referential integrity for
 *   the transaction instead, which makes order irrelevant. ⛔ Still scoped to one
 *   `organizationId`, never a table sweep.
 */
export async function removeSecondOffice(id: string): Promise<void> {
  /*
   * 🔴 EVERY TABLE THAT CARRIES `organizationId`, DISCOVERED RATHER THAN LISTED — and the three
   * CI rounds it took to get here are the argument for it.
   *
   * The hand-written version deleted the tables I could think of. Round 4 failed on
   * `User`'s RESTRICT foreign keys; round 5 added the four auth artefacts I could name
   * (`UserSession`, `MfaCredential`, `TrustedDevice`, `PasswordHistoryEntry`) and failed on
   * **`RefreshToken_userId_fkey`**; and `RefreshToken` is one of **23** models carrying both
   * `organizationId` and a `User` relation, several of which reference each other. ⚠️ **Each
   * round costs a twenty-minute e2e job to learn ONE table name**, and the list would go stale
   * the next time somebody adds a model.
   *
   * ⟶ So the sweep asks the DATABASE which tables are tenant-scoped, and deletes from all of
   *   them. `information_schema` is the one source that cannot drift from the schema.
   *
   * ## WHY `session_replication_role = replica` COVERS THE ORDERING TOO
   *
   * In replica mode Postgres does not fire user triggers — which is what gets `AuditLogEntry`'s
   * Part 10.3 immutability trigger out of the way — **and referential-integrity triggers are
   * among them**, so foreign keys are not enforced inside this transaction. That makes the sweep
   * ORDER-INDEPENDENT in a single pass, which is the whole reason the hand-written version kept
   * needing another round: it was a topological sort maintained by failure.
   *
   * ⛔ It needs the OWNER connection: `ibms_app` is NOSUPERUSER and genuinely cannot do this,
   *   which is the point of that role existing.
   *
   * ⚠️ AND IT IS SCOPED TO ONE `organizationId`, NEVER A TABLE SWEEP. The id is always a fixture
   *   office this helper created; `Organization` itself carries `id` and not `organizationId`, so
   *   it is untouched by the loop and removed explicitly below.
   */
  await rawPrisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = replica`);

    const tables = await tx.$queryRawUnsafe<{ table_name: string }[]>(
      `SELECT c.table_name
         FROM information_schema.columns c
         JOIN information_schema.tables t
           ON t.table_schema = c.table_schema AND t.table_name = c.table_name
        WHERE c.table_schema = 'public'
          AND c.column_name = 'organizationId'
          AND t.table_type = 'BASE TABLE'`,
    );
    /*
     * ⚠️ NON-VACUITY, INSIDE THE TEARDOWN. A query that returns nothing would make this function
     * a no-op that reports success, and the office would be left standing with the two-Organization
     * cascade following it — the exact failure this helper exists to prevent, arrived at by the
     * quietest possible route.
     */
    if (tables.length < 50) {
      throw new Error(
        `second-office teardown read only ${tables.length} tenant-scoped tables from ` +
          'information_schema, which cannot be right — refusing to report a clean sweep',
      );
    }

    for (const { table_name } of tables) {
      // The identifier comes from `information_schema`, not from a caller, and the VALUE is bound.
      await tx.$executeRawUnsafe(
        `DELETE FROM "${table_name}" WHERE "organizationId" = $1`,
        id,
      );
    }
  });

  /*
   * Roles are office-scoped and `Role.organizationId` is ON DELETE RESTRICT, so they are already
   * gone with the loop above. The Organization itself is addressed by `id` and is not in it.
   */
  await rawPrisma.organization.deleteMany({ where: { id } });

  /*
   * ⛔ AND IT PROVES THE OFFICE IS GONE, WHICH IS WHAT TURNS A CASCADE INTO ONE FAILURE.
   *
   * Every way this teardown can fall short ends the same way: the Organization survives, and the
   * NEXT spec file — and the dozens after it — report «2 Organizations exist in the database
   * "ibms_test"» with nothing pointing back here. Measured on this branch: 154 tests, then 35,
   * then 35 again.
   *
   * ⚠️ A `deleteMany` that matches nothing is SILENT, so «I called delete» is not evidence that
   *   anything was deleted.
   */
  const survivor = await rawPrisma.organization.count({ where: { id } });
  if (survivor !== 0) {
    throw new Error(
      `second office ${id} is still in db-test after its teardown — something references it from ` +
        'a table that does NOT carry an `organizationId` column, which this sweep cannot see. ' +
        'Left standing it breaks every later spec that provisions a user, so this fails HERE ' +
        'instead of in the next dozen files.',
    );
  }
}

export async function brokerageOfficeCount(): Promise<number> {
  return rawPrisma.organization.count({ where: { type: 'BROKERAGE_OFFICE' } });
}
