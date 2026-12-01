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
 * Remove it, children before the rows they point at.
 *
 * ⚠️ A leftover child row's foreign key pins the Organization in place and defeats the self-heal
 *   entirely, so the order here is load-bearing rather than tidy. ⛔ Every delete is scoped by
 *   `organizationId`, never a table sweep.
 */
export async function removeSecondOffice(id: string): Promise<void> {
  /* The commercial chain, which is what a record-file or home spec plants. */
  await rawPrisma.rFQ.deleteMany({ where: { organizationId: id } });
  await rawPrisma.opportunity.deleteMany({ where: { organizationId: id } });
  await rawPrisma.insuranceProgram.deleteMany({
    where: { organizationId: id },
  });
  await rawPrisma.riskProfile.deleteMany({ where: { organizationId: id } });
  await rawPrisma.customer.deleteMany({ where: { organizationId: id } });

  /*
   * `AuditLogEntry` carries a Part 10.3 immutability trigger that rejects every DELETE, so any row
   * written into this office would pin the Organization forever through its foreign key.
   * `SET LOCAL session_replication_role = replica` suspends user triggers for this transaction
   * only and reverts on COMMIT — the documented owner-role bypass the trigger's own migration
   * comment names. It needs the OWNER connection: `ibms_app` is NOSUPERUSER and genuinely cannot
   * do this, which is the point.
   */
  await rawPrisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = replica`);
    await tx.$executeRaw`DELETE FROM "AuditLogEntry" WHERE "organizationId" = ${id}`;
  });

  await rawPrisma.userRoleAssignment.deleteMany({
    where: { organizationId: id },
  });
  /*
   * 🔴 THE AUTH ARTEFACTS, AND THIS IS THE SECOND THING CI HAD TO TEACH THIS FILE.
   *
   * `rawPrisma.user.deleteMany()` failed with «update or delete on table "User" violates RESTRICT
   * setting of foreign key», and **35 spec files** then reported the two-Organization message
   * again, because the office could not come down. ⚠️ `tenant-isolation.e2e-spec.ts` never met
   * this: it writes office B's users RAW and never signs them in, so there was nothing to pin
   * them. A spec that needs a TOKEN for the second office — `home.e2e-spec.ts` does, to prove the
   * read is tenant-scoped — goes through `createUserInOrganization`, which logs in AND enrols
   * MFA, and every one of those writes a row that holds its user in place.
   *
   * ⛔ Scoped by `organizationId`, not by a user-id list: all four carry the column, so a row
   *   written by a path this helper does not know about is still swept.
   */
  await rawPrisma.userSession.deleteMany({ where: { organizationId: id } });
  await rawPrisma.mfaCredential.deleteMany({ where: { organizationId: id } });
  await rawPrisma.trustedDevice.deleteMany({ where: { organizationId: id } });
  await rawPrisma.passwordHistoryEntry.deleteMany({
    where: { organizationId: id },
  });
  await rawPrisma.user.deleteMany({ where: { organizationId: id } });
  /*
   * Roles are office-scoped, and `Role.organizationId` is ON DELETE RESTRICT — leave them and the
   * Organization delete below fails, which is exactly how a crashed run pins an office in place
   * forever. Grants first, then the roles.
   */
  await rawPrisma.rolePermission.deleteMany({ where: { organizationId: id } });
  await rawPrisma.role.deleteMany({ where: { organizationId: id } });
  await rawPrisma.organization.deleteMany({ where: { id } });

  /*
   * ⛔ AND IT PROVES THE OFFICE IS GONE, WHICH IS WHAT TURNS A CASCADE INTO ONE FAILURE.
   *
   * Every way this teardown can fall short ends the same way: the Organization survives, and the
   * NEXT spec file — and the twelve after it — report «2 Organizations exist in the database
   * "ibms_test"» with nothing pointing back here. Measured twice on this branch: 154 tests the
   * first time, 35 the second.
   *
   * ⟶ So the post-condition is asserted at the end of the sweep rather than assumed, and the
   *   message names the office and the shape of the cause. ⚠️ A `deleteMany` that matches nothing
   *   is SILENT, so «I called delete» is not evidence that anything was deleted.
   */
  const survivor = await rawPrisma.organization.count({ where: { id } });
  if (survivor !== 0) {
    throw new Error(
      `second office ${id} is still in db-test after its teardown — something in it holds a ` +
        'foreign key this sweep does not clear (the RESTRICT relations on User are the usual ' +
        'cause: a session, an MFA credential, a trusted device, a password-history entry, or an ' +
        'audit row). Left standing it breaks every later spec that provisions a user, so this ' +
        'fails HERE instead.',
    );
  }
}

/**
 * ⛔ AND THE DATABASE IS BACK TO ONE OFFICE, ASSERTED RATHER THAN ASSUMED.
 *
 * Called at the END of a spec's own run so the file that broke the contract is the file that says
 * so — instead of the next twelve spec files reporting a signup failure each.
 */
export async function brokerageOfficeCount(): Promise<number> {
  return rawPrisma.organization.count({ where: { type: 'BROKERAGE_OFFICE' } });
}
