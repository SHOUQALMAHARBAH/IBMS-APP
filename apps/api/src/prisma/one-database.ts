/**
 * 🔴 THE TWO CONNECTIONS MUST NAME ONE DATABASE — AND A WALK RUN IS WHAT ASKED FOR THIS.
 *
 * ## WHAT HAPPENED, MEASURED ON 25 DECEMBER
 *
 * A live walk was started with a `walk.env` that declared `DATABASE_URL` (the throwaway
 * `ibms_walk`) and NOT `APP_DATABASE_URL`. `AppModule` imports
 * `ConfigModule.forRoot({ envFilePath: ['../../.env', '.env'] })`, and `@nestjs/config` fills in
 * every key not already set — so the api's ORDINARY connection took the repository `.env`'s value,
 * **which names a different database on a different port**.
 *
 * ⚠️ AND IT DID NOT LOOK LIKE A WRONG DATABASE. The demo seeder wrote 41 users into the walk
 * database and every actor login then answered **500**: the user LOOKUP runs inside
 * `runUnscoped('auth-bootstrap')`, which routes to the OWNER connection and FOUND the row, while
 * the refresh-token write that follows runs on the APP connection — in the other database, where
 * that user does not exist. ⟶ `Foreign key constraint violated: RefreshToken_userId_fkey`, 22
 * times, read for twenty minutes as a seeding defect; the seeder's own closing complaint was about
 * two licence numbers.
 *
 * ## ⛔ WHY THE SCRIPTS' GUARD IS NOT ENOUGH
 *
 * `scripts/rebuild-walk.sh` and `scripts/live-e2e.sh` now refuse a walk env that declares no
 * `APP_DATABASE_URL`. That closes the harness and nothing else: **a hosted server can make the
 * same mistake**, from a deployment template, a secret store, or a copied unit file — and there
 * the symptom is not a red test, it is reads answering from one database and writes landing in
 * another until a foreign key happens to object.
 *
 * ⟶ So the PRODUCT refuses at boot. A process that cannot agree with itself about which database
 *   it is on must not serve a request.
 *
 * ## ⛔ IT NAMES THE VARIABLES, NEVER THEIR VALUES
 *
 * A connection string carries a password. The refusal says WHICH of the two variables disagree
 * and WHICH component differs — host, port or database name — and nothing else, because a boot
 * refusal is the one message most likely to be pasted into a ticket.
 *
 * ⚠️ AND THE ROLE IS *EXPECTED* TO DIFFER. That is the whole design: `APP_DATABASE_URL` connects
 * as the non-owner `ibms_app` precisely so row-level security applies to it, which Postgres
 * exempts a table's owner from. ⟶ So the user, the password and every query parameter are OUTSIDE
 * this comparison: two roles on one database is the correct configuration and must start.
 */

/** Which part of the two URLs disagreed. ⛔ Never the value — see the header. */
export type DatabaseMismatch = 'host' | 'port' | 'database';

export class DatabaseUrlMismatchError extends Error {
  constructor(readonly part: DatabaseMismatch) {
    super(
      `DATABASE_URL and APP_DATABASE_URL name a different ${part}, so this process would read ` +
        'from one database and write to another. Reads resolved through the auth bootstrap would ' +
        'answer from the first and every ordinary write would land in the second, which surfaces ' +
        'as a foreign key violation on whichever row happens to be checked first. ' +
        'The two must name the SAME database; only the ROLE may differ — that is what makes ' +
        'row-level security apply to the application connection. ' +
        '(No value from either variable is printed: a connection string carries a password.)',
    );
    this.name = 'DatabaseUrlMismatchError';
  }
}

/**
 * The host, port and database of a Postgres URL.
 *
 * ⚠️ RETURNS `null` RATHER THAN THROWING on something unparseable: a malformed URL is Prisma's own
 * refusal to make, with its own message, and a second one from here would mask it.
 */
function partsOf(
  url: string,
): { host: string; port: string; database: string } | null {
  try {
    const parsed = new URL(url.trim());
    return {
      host: parsed.hostname.toLowerCase(),
      /*
       * ⚠️ THE DEFAULT IS WRITTEN OUT. An empty `port` means 5432, so `…@host/db` and
       * `…@host:5432/db` are the SAME database — and reporting those as a mismatch would refuse a
       * correct configuration, which is worse than the defect this exists for.
       */
      port: parsed.port === '' ? '5432' : parsed.port,
      database: parsed.pathname.replace(/^\//, ''),
    };
  } catch {
    return null;
  }
}

/**
 * Refuses when the two URLs name different databases. Returns the mismatch rather than throwing so
 * the caller decides — `PrismaService` throws, and a test can read the answer.
 *
 * ⛔ A MISSING `APP_DATABASE_URL` IS NOT THIS FUNCTION'S BUSINESS: `PrismaService` already falls
 * back to the owner connection and logs its own loud error for that case, and the two are
 * different facts. This one is about two values that disagree.
 */
export function databaseMismatch(
  ownerUrl: string | undefined,
  appUrl: string | undefined,
): DatabaseMismatch | null {
  if (!ownerUrl?.trim() || !appUrl?.trim()) return null;
  const owner = partsOf(ownerUrl);
  const app = partsOf(appUrl);
  if (owner === null || app === null) return null;
  if (owner.host !== app.host) return 'host';
  if (owner.port !== app.port) return 'port';
  if (owner.database !== app.database) return 'database';
  return null;
}

/** Throws `DatabaseUrlMismatchError` when the two disagree. */
export function assertOneDatabase(
  ownerUrl: string | undefined,
  appUrl: string | undefined,
): void {
  const part = databaseMismatch(ownerUrl, appUrl);
  if (part !== null) throw new DatabaseUrlMismatchError(part);
}
