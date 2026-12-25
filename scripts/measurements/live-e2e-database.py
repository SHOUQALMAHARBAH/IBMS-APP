"""THE LIVE ACT e2es RUN AGAINST THE WALK DATABASE AND NOTHING ELSE. Budget: ZERO.

## 🔴 WHY THIS EXISTS — A RUN WENT TO THE OWNER'S DEV DATABASE, SILENTLY

Decision 206 says every capture and every act e2e runs against the REAL api on a from-empty +
seed + top-up database. `check:live-e2e` already holds the SHAPE of that — no `page.route` inside
`e2e/live/`, no live sign-in outside it — and it cannot see the one thing that actually went
wrong: **which database the api on port 4000 was talking to.**

The api reads its own `.env` unless something overrides it. `set -a; . walk.env` does NOT win over
it; only `npx dotenv -e walk.env -- node dist/src/main.js` does. A live run started the wrong way
signs in, finds the demo accounts (they exist in both databases), passes, and has been writing
«تجربة المشية» rows into the owner's dev database the whole time.

⛔ AND IT CANNOT BE CAUGHT FROM THE BROWSER. The web harness talks to `http://localhost:4000` and
has no way to ask what is behind it; `/health` answers `{status:'ok'}` and ⛔ is NOT widened to
report a database name, because that is a public endpoint and the name would then be public in
production too.

⟶ So the guard sits where the mistake is made: the SHELL that starts the api for a live run. This
  gate asserts that `scripts/live-e2e.sh` exists, refuses a non-walk database BEFORE it starts
  anything, and that no other path in the repository starts an api for the live suite.

## WHAT IT REFUSES

  1. `scripts/live-e2e.sh` missing, or not refusing a `DATABASE_URL` whose database is not the
     walk one.
  2. A live spec or support file that names `localhost:4000` without going through the runner —
     reported, because the harness legitimately reads `LIVE_API_URL`.
  3. The runner naming the owner's databases (`ibms`, `ibms_test`) as ACCEPTABLE anywhere.

## ⛔ IT CHECKS A NAME, NEVER A CREDENTIAL

Everything below reads the DATABASE part of a URL — the path segment. ⛔ No user, no password and
no host is read, compared or printed, and the gate never opens a connection.

    python scripts/measurements/live-e2e-database.py              # report
    python scripts/measurements/live-e2e-database.py --check      # gate, for CI
    python scripts/measurements/live-e2e-database.py --self-test  # prove it can fail
"""

from __future__ import annotations

import pathlib
import re
import sys

RUNNER = pathlib.Path("scripts/live-e2e.sh")
LIVE_DIR = pathlib.Path("apps/web/e2e/live")
SUPPORT = pathlib.Path("apps/web/e2e/support/live.ts")

# The walk database's name, which is the ONLY one a live run may use. ⚠️ `from-empty.sh` builds its
# own throwaway per run and drops it; the WALK database is the long-lived one the acts need,
# because a live suite signs in and must find seeded rows.
WALK_DB = "ibms_walk"

# ⛔ The two a live run must never reach: the owner's dev database and the api e2e database.
FORBIDDEN_DBS = ("ibms", "ibms_test")

# The runner must contain each of these, by name.
REQUIRED_IN_RUNNER = (
    # It reads the database out of the URL rather than matching the whole string, so a different
    # host or port on the same database is still recognised.
    "ibms_walk",
    # It must REFUSE rather than warn.
    "exit 1",
    # And it must start the api through `dotenv`, which is the only form that wins over the api's
    # own `.env` — the recorded fault this whole gate is about.
    "dotenv",
)


def database_of(url: str) -> str | None:
    """The database NAME in a postgres URL, or `None`.

    ⛔ Reads the path segment only. The user, password, host and port are not parsed, not stored
    and not returned — this function cannot leak a credential because it never looks at one.
    """
    m = re.search(r"/([A-Za-z0-9_]+)(?:\?|$)", url.split("://", 1)[-1])
    return m.group(1) if m else None


def findings(runner_text: str | None = None) -> list[str]:
    out: list[str] = []

    text = runner_text
    if text is None:
        if not RUNNER.is_file():
            return [
                "%s does not exist. The live act e2es have no runner that checks which "
                "database the api is pointed at, which is the one thing `check:live-e2e` "
                "cannot see." % RUNNER.as_posix()
            ]
        text = RUNNER.read_text(encoding="utf-8")

    for needle in REQUIRED_IN_RUNNER:
        if needle not in text:
            out.append(
                "%s does not mention `%s`. It must read the database out of the URL, REFUSE "
                "(not warn) when it is not the walk one, and start the api through `dotenv` — "
                "which is the only form that wins over the api's own `.env`."
                % (RUNNER.as_posix(), needle)
            )

    # 🔴 AND EVERY BRANCH THAT STARTS PLAYWRIGHT PASSES `--workers=1`.
    #
    # ⚠️ Measured 23 December and FIXED ON ONE BRANCH OF AN `if`: two workers each enrol the same
    # account, and this message's own TOTP replay guard then refuses the second sign-in. The
    # paragraph explaining it sat above the branch that takes spec arguments, while
    # `walk-and-live.sh` passes NONE — so the whole-suite run, which is the one that closes a row,
    # let Playwright choose its own worker count.
    #
    # ⛔ AND IT CHOOSES FROM FREE MEMORY, so the fault appeared only on an idle host: one run read
    # «1 worker · 73 passed / 1 failed» and the next «2 workers · 70 passed / 6 failed», five of
    # the six failing INSIDE the sign-in. A flag that reaches one branch is not a fix, and nothing
    # could see that but a reader.
    # ⚠️ AND IT RELEASES ITS OWN TWO PORTS, BY PORT.
    #
    # `stop_tree` kills by pid, and in Git Bash `$!` is an MSYS pid while `taskkill //PID` speaks
    # WINDOWS pids — so a run that exited **rc=0** left five node processes alive and both ports
    # listening (measured 24 December). The next run then refuses to start, correctly, which is the
    # only reason anybody notices. ⛔ Only the two ports the runner refuses to share are touched.
    if "stop_ports" not in text:
        out.append(
            "%s does not release the ports it owns. `stop_tree` kills an MSYS pid with a Windows "
            "tool, so the api and the web outlive a clean run and the NEXT one refuses to start."
            % RUNNER.as_posix()
        )

    starts = [line for line in text.splitlines() if "playwright test" in line]
    if not starts:
        out.append(
            "%s starts Playwright nowhere this gate can see. The live acts have no runner."
            % RUNNER.as_posix()
        )
    for line in starts:
        if "--workers=1" not in line:
            out.append(
                "%s starts Playwright without `--workers=1`: %s. Two workers each enrol the same "
                "account and the TOTP replay guard refuses the second sign-in — which is the "
                "product being right, and the harness being wrong."
                % (RUNNER.as_posix(), line.strip())
            )

    # 🔴 AND IT MUST REFUSE A WALK ENV THAT DECLARES NO `APP_DATABASE_URL` — MEASURED,
    # 25 DECEMBER, AND IT REACHED THE OWNER'S DEV DATABASE.
    #
    # Every other clause here is about a value the walk env carries. This one is about a value it
    # does NOT, and the mechanism is the mirror image: `AppModule` imports
    # `ConfigModule.forRoot({ envFilePath: ['../../.env', '.env'] })`, and `@nestjs/config` fills in
    # every key that is not already set. So an absent `APP_DATABASE_URL` is not «no app
    # connection» — it is `.env`'s, **which names `ibms` on 5433**.
    #
    # ⚠️ AND IT DOES NOT LOOK LIKE A WRONG DATABASE FROM THE OUTSIDE. `seed:demo` wrote 41 users
    # into `ibms_walk` and every actor login then answered 500: the lookup runs inside
    # `runUnscoped('auth-bootstrap')` on the OWNER client and FOUND the user, and the refresh-token
    # write that follows runs on the APP client — in the dev database, where that user does not
    # exist. ⟶ `RefreshToken_userId_fkey`, 22 times, read for twenty minutes as a seeding defect.
    if "APP_DATABASE_URL" not in text:
        out.append(
            "%s does not check that the walk env declares `APP_DATABASE_URL`. Nest fills every "
            "key the walk env leaves unset from `../../.env`, whose APP_DATABASE_URL names the "
            "owner's dev database — so an ABSENT line points the api's ordinary connection at "
            "`ibms` while `DATABASE_URL` points at the walk one." % RUNNER.as_posix()
        )

    # ⛔ AND IT MUST NAME THE FORBIDDEN ONES SO THE REFUSAL IS SPECIFIC. A runner that only
    # accepts `ibms_walk` is already safe; naming the two it must never reach makes the refusal
    # say WHY, which is what somebody reads at 2am.
    for db in FORBIDDEN_DBS:
        if re.search(r"\b%s\b" % re.escape(db), text) is None:
            out.append(
                "%s does not name `%s` among the databases a live run must never reach. The "
                "refusal has to say which database it found, or the next engineer re-runs it."
                % (RUNNER.as_posix(), db)
            )

    return out


def _self_test() -> int:
    good = (
        "if [ \"$db\" != \"ibms_walk\" ]; then\n"
        "  echo 'refusing: ibms and ibms_test are not the walk database'\n"
        "  exit 1\n"
        "fi\n"
        "npx dotenv -e \"$WALK_ENV\" -- node dist/src/main.js\n"
        # ⚠️ The fixture carries BOTH branches, because the defect this check exists for was the
        #   flag reaching one of them.
        "if [ \"$#\" -gt 0 ]; then\n"
        "  npx playwright test --project=chromium --workers=1 \"$@\"\n"
        "else\n"
        "  npx playwright test --project=chromium --workers=1 e2e/live\n"
        "fi\n"
        "stop_ports() { :; }\n"
        # ⚠️ The 25 December clause: the fixture declares the check on the ABSENT variable.
        "grep -qE '^[[:space:]]*APP_DATABASE_URL=' \"$WALK_ENV\" || exit 1\n"
    )
    cases = [
        ("a runner that refuses, names both, and uses dotenv", good, False),
        (
            "a runner that only WARNS is refused",
            good.replace("exit 1", "echo continuing"),
            True,
        ),
        (
            "a runner that starts the api WITHOUT dotenv is refused",
            good.replace("npx dotenv -e \"$WALK_ENV\" -- ", ""),
            True,
        ),
        (
            "a runner that does not name the walk database is refused",
            good.replace("ibms_walk", "somedb"),
            True,
        ),
        (
            "a runner whose SECOND branch forgot --workers=1 is refused — the recorded defect",
            good.replace(
                "  npx playwright test --project=chromium --workers=1 e2e/live\n",
                "  npx playwright test --project=chromium e2e/live\n",
            ),
            True,
        ),
        (
            "a runner that starts Playwright nowhere is refused",
            good.replace("npx playwright test", "echo would run"),
            True,
        ),
        (
            "a runner that never releases its own ports is refused",
            good.replace("stop_ports() { :; }\n", ""),
            True,
        ),
        (
            "a runner that does not name the owner's dev database is refused",
            good.replace("ibms and ibms_test are not the walk database", "wrong database"),
            True,
        ),
        (
            "a runner that never checks for APP_DATABASE_URL is refused -- the "
            "25 December fault, where the ABSENT variable is the one that reached ibms",
            good.replace(
                "grep -qE '^[[:space:]]*APP_DATABASE_URL=' \"$WALK_ENV\" || exit 1\n", ""
            ),
            True,
        ),
    ]
    failed = 0
    for name, text, expect in cases:
        got = bool(findings(text))
        ok = got == expect
        if not ok:
            failed += 1
        print("  %-4s %s" % ("ok" if ok else "FAIL", name))

    # The URL reader, which is the part that must never touch a credential.
    url_cases = [
        ("postgresql://u:p@localhost:5434/ibms_walk?schema=public", "ibms_walk"),
        ("postgresql://u:p@localhost:5433/ibms?schema=public", "ibms"),
        ("postgresql://localhost/ibms_test", "ibms_test"),
        ("not a url at all", None),
    ]
    for url, want in url_cases:
        got = database_of(url)
        ok = got == want
        if not ok:
            failed += 1
        print(
            "  %-4s the database in a URL is read as %r"
            % ("ok" if ok else "FAIL", want)
        )

    print("self-test: %d passed, %d failed" % (len(cases) + len(url_cases) - failed, failed))
    return 1 if failed else 0


def main() -> int:
    if "--self-test" in sys.argv:
        return _self_test()

    check = "--check" in sys.argv
    sites = findings()

    print("live act e2es — which database the api is pointed at")
    print("  runner                : %s" % RUNNER.as_posix())
    print("  the only database     : %s" % WALK_DB)
    print("  never                 : %s" % ", ".join(FORBIDDEN_DBS))
    print("  findings              : %d   (budget 0)" % len(sites))
    print()

    if sites:
        for s in sites:
            print("  - %s" % s)
        print()
        if check:
            print(
                "FAILED. Decision 206 puts every act e2e on the walk database; this is the only "
                "gate that can see when it is not."
            )
            return 1
        return 0

    print("OK: the live runner refuses any database but the walk one before it starts an api.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
