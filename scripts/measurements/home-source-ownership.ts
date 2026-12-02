/**
 * DOES «MINE» MEAN ANYTHING FOR THE FIVE SOURCES OWNER MESSAGE 66 §8 ADDS?
 *
 * §8's rule is: *«"mine" through `Customer.ownerUserId` where the record hangs from a customer,
 * office-wide otherwise.»* All five records DO carry `customerId` — so read literally, all five
 * are mine-scoped.
 *
 * 🔴 BUT THE READER OF EACH IS A **FUNCTION OFFICER**, NOT A CUSTOMER'S OWNER. A claim is filed on
 * a customer whose responsible employee is a sales officer; the CLAIMS officer handles it. A
 * policy's quality check exists precisely so that somebody OTHER than the person who placed it
 * reads it (`maker-checker-segregation.md`). If those readers own no customers, a mine-scoped
 * count is **guaranteed zero for the only people who hold the code** — which is decision 170's
 * empty-beneath-its-own-gate defect, arriving as a figure instead of a control.
 *
 * ⟶ So this measures it rather than reasoning about it: for each of the five permission codes,
 *   how many customers are owned by a user who holds it, and how many of the five records hang
 *   off those customers.
 *
 * Run: `npx dotenv -e .env -- npx tsx scripts/measurements/home-source-ownership.ts` (dev DB).
 * ⛔ Read-only: no write, no upsert, no delete.
 */
import { PrismaClient } from '@ibms/db';

const prisma = new PrismaClient();

/** The five sources, with the ANY-OF code set each one's own screen is gated on. */
const SOURCES = [
  { label: 'open claims', screen: '/claims', codes: ['claim.read'] },
  { label: 'open complaints', screen: '/complaints', codes: ['complaint.log'] },
  {
    label: 'data-subject requests',
    screen: '/dsr',
    codes: ['dsr.handle', 'dsr.close', 'dsr.log'],
  },
  {
    label: 'policies awaiting checking',
    screen: '/policies',
    codes: ['policy.check'],
  },
  {
    label: 'overdue collections',
    screen: '/invoices',
    codes: ['client-accounting.read', 'receipt.record'],
  },
] as const;

async function main(): Promise<void> {
  const totalCustomers = await prisma.customer.count();
  const ownedCustomers = await prisma.customer.groupBy({
    by: ['ownerUserId'],
    _count: { _all: true },
  });
  const ownerIds = new Set(
    ownedCustomers.map((r) => r.ownerUserId).filter((id): id is string => id !== null),
  );

  console.log('');
  console.log('  DOES «MINE» MEAN ANYTHING FOR §8’s FIVE SOURCES?');
  console.log('');
  console.log(`  customers on this database          ${String(totalCustomers).padStart(5)}`);
  console.log(`  distinct customer OWNERS            ${String(ownerIds.size).padStart(5)}`);
  console.log('');

  for (const source of SOURCES) {
    /*
     * Who holds any of the codes, BY ROLE ID — never by role name. Two offices may each define a
     * role of the same name with different grants (`PermissionRepository.findCodesForRoles`).
     */
    const grants = await prisma.rolePermission.findMany({
      where: { permission: { code: { in: [...source.codes] } } },
      select: { roleId: true },
    });
    const roleIds = [...new Set(grants.map((g) => g.roleId))];

    const assignments = await prisma.userRoleAssignment.findMany({
      where: { roleId: { in: roleIds } },
      select: { userId: true },
    });
    const holders = [...new Set(assignments.map((a) => a.userId))];
    const holdersWhoOwn = holders.filter((id) => ownerIds.has(id));

    const customersOfHolders =
      holders.length === 0
        ? 0
        : await prisma.customer.count({ where: { ownerUserId: { in: holders } } });

    console.log(`  ${source.label}  (${source.screen})`);
    console.log(`    roles holding any of the code(s)  ${String(roleIds.length).padStart(5)}`);
    console.log(`    users holding any of them         ${String(holders.length).padStart(5)}`);
    console.log(`    …of whom OWN a customer           ${String(holdersWhoOwn.length).padStart(5)}`);
    console.log(`    customers owned by a holder       ${String(customersOfHolders).padStart(5)}`);
    console.log(
      `    ⟶ a MINE-scoped count would be ${
        customersOfHolders === 0 ? 'ZERO FOR EVERY HOLDER' : 'meaningful'
      }`,
    );
    console.log('');
  }

  /*
   * AND THE RECORD COUNTS THEMSELVES, so the figures above can be read against a population. An
   * office-wide count of zero and a mine-scoped count of zero look identical in a payload.
   */
  const [claims, complaints, dsrs, policies, invoices] = await Promise.all([
    prisma.claim.count(),
    prisma.complaint.count(),
    prisma.dataSubjectRequest.count(),
    prisma.policy.count(),
    prisma.invoice.count(),
  ]);
  const dsrsWithNoCustomer = await prisma.dataSubjectRequest.count({
    where: { customerId: null },
  });
  console.log('  the populations, so a zero can be read');
  console.log(`    claims ${claims} · complaints ${complaints} · DSRs ${dsrs} (${dsrsWithNoCustomer} with NO customer) · policies ${policies} · invoices ${invoices}`);
  console.log('');
}

main()
  .catch((e: unknown) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
