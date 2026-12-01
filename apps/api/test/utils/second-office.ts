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
  await rawPrisma.user.deleteMany({ where: { organizationId: id } });
  /*
   * Roles are office-scoped, and `Role.organizationId` is ON DELETE RESTRICT — leave them and the
   * Organization delete below fails, which is exactly how a crashed run pins an office in place
   * forever. Grants first, then the roles.
   */
  await rawPrisma.rolePermission.deleteMany({ where: { organizationId: id } });
  await rawPrisma.role.deleteMany({ where: { organizationId: id } });
  await rawPrisma.organization.deleteMany({ where: { id } });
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
