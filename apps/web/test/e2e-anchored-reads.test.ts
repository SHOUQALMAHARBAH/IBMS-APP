import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * THE UNANCHORED READ, AS A TEST.
 *
 * Playwright has three reads that do not auto-wait — `count()`, `evaluateAll()` and
 * `allInnerTexts()` — and one assertion that is satisfied by a blank page, `toHaveCount(0)`. Used
 * before the page has rendered, the first three answer "zero" and the fourth passes. Zero is a
 * plausible number and a passing test is a silent one, so the failure mode is a suite that reports
 * green while measuring an unrendered screen.
 *
 * This happened four times in a single session, in four different files, each written by someone who
 * knew about the trap and had written a comment about it. That is the evidence that a comment is not
 * a control. So:
 *
 *   - the three reads are an eslint error inside every e2e spec, and `e2e/support/anchored.ts` is the
 *     only exemption — enforcement at the point of writing;
 *   - this test enforces the property the helper exists for, at the point of running: every absence
 *     assertion has something POSITIVE asserted before it, in the same test.
 *
 * The two overlap deliberately. `npm run lint` on this package takes minutes on a developer machine;
 * this file takes milliseconds, so it is the copy that actually gets run during a change.
 */
const E2E = join(__dirname, "..", "e2e");

/**
 * An anchor is anything that AUTO-WAITS on a real element: a positive assertion, or an action —
 * `click`/`fill`/`check` all wait for actionability, which cannot be satisfied before render.
 */
const ANCHORS = [
  "toBeVisible",
  "toContainText",
  "toHaveText",
  "toHaveValue",
  "toBeChecked",
  "toBeEnabled",
  "toBeDisabled",
  "toHaveAttribute",
  "toBeFocused",
  "toHaveURL",
  "toHaveTitle",
  "not.toHaveCount",
  "toHaveCount(1",
  "toHaveCount(2",
  "toHaveCount(3",
  "toHaveCount(4",
  "toHaveCount(5",
  "waitFor",
  ".click(",
  ".fill(",
  ".check(",
  ".uncheck(",
  ".selectOption(",
  ".press(",
  ".setInputFiles(",
  ".hover(",
  ".dragTo(",
  // The helpers assert their own anchor, which is the whole reason they exist.
  "anchoredCount",
  "anchoredAttributes",
  "anchoredTexts",
  "expectNone",
];

/** `toBeHidden` is deliberately NOT an anchor: it is satisfied by an element that does not exist. */
const ABSENCE = "toHaveCount(0)";

function specs(): string[] {
  return readdirSync(E2E)
    .filter((f) => f.endsWith(".spec.ts"))
    .map((f) => join(E2E, f));
}

/**
 * Only WHOLE-LINE comments are stripped. A trailing `//` cannot be removed safely — every mock in
 * this suite contains `http://localhost:4000`, and cutting at the first `//` would delete the rest
 * of a line that may hold the anchor. Whole-line is also how this codebase writes comments.
 */
function withoutComments(text: string): string {
  return text
    .split("\n")
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .join("\n");
}

/** One entry per `test(...)` block. Block-local is sound here: no `beforeEach` in this suite asserts anything. */
function testBlocks(file: string): { title: string; body: string }[] {
  const code = withoutComments(readFileSync(file, "utf8"));
  return code
    .split(/\ntest(?:\.skip|\.fixme|\.only)?\(/)
    .slice(1)
    .map((body) => ({
      title: (body.match(/^\s*["'`](.+?)["'`]/) ?? [, "(untitled)"])[1] as string,
      body,
    }));
}

describe("an absence assertion is anchored on something that proves the page rendered", () => {
  it("has no toHaveCount(0) that a blank page would satisfy", () => {
    const unanchored: string[] = [];
    for (const file of specs()) {
      for (const { title, body } of testBlocks(file)) {
        const at = body.indexOf(ABSENCE);
        if (at === -1) continue;
        const before = body.slice(0, at);
        if (!ANCHORS.some((a) => before.includes(a))) {
          unanchored.push(`${file.split(/[\\/]/).pop()} :: ${title}`);
        }
      }
    }
    expect(
      unanchored,
      'An absence assertion with nothing positive asserted before it cannot tell "correctly withheld" from "never rendered" — it passes either way. Assert something that MUST be on the page first, or use expectNone(target, anchor) from e2e/support/anchored.',
    ).toEqual([]);
  });

  /**
   * THE SECOND WAY AN ABSENCE ASSERTION CAN BE VACUOUS: the wrong LOCATOR.
   *
   * `getByRole` only matches the accessibility tree. Nav groups in this shell are
   * `<details>` elements that collapse by default, and a closed `<details>` drops its
   * contents from that tree — so
   *
   *     await expect(nav.getByRole("link", { name: "Policies" })).toHaveCount(0)
   *
   * returns zero whether the link is PERMISSION-HIDDEN or merely COLLAPSED. It cannot
   * fail, and hiding screens rather than refusing them is a stated product requirement,
   * so a vacuous one does not weaken the guard — it removes it while reporting that it is
   * there.
   *
   * Found by sweeping the suite on 2026-09-28: 176 negative assertions, 21 of them
   * targeting the shell, and this spelling was vacuous in `policies.spec.ts` while three
   * sibling assertions using the href died correctly under the same plant.
   *
   * The rule: assert the ABSENCE of a navigation destination by its HREF, which is in the
   * DOM whether or not its group is open. `toBeHidden()` plus `toHaveCount(1)` is the
   * correct pair for the collapsed case — it proves the link is present AND not visible —
   * and `home.spec.ts` is the worked example of that.
   */
  it("has no absence assertion that targets a nav link by ROLE, which a collapsed group satisfies", () => {
    const offenders: string[] = [];
    for (const file of specs()) {
      const src = readFileSync(file, "utf8");
      for (const block of src.split(/\ntest(?:\.skip|\.fixme|\.only)?\(/)) {
        // One statement at a time: a spec may legitimately assert a link is VISIBLE by
        // role in the same test.
        for (const stmt of block.split(";")) {
          const negative =
            /toHaveCount\(\s*0\s*\)/.test(stmt) || /not\.toBeVisible\(\)/.test(stmt);
          if (!negative) continue;
          if (!/getByRole\(\s*["']link["']/.test(stmt)) continue;
          // REPAIRED: this alternation held four literal BACKSPACE bytes where its four
          // word boundaries belong, so `nav` and `sidebar` matched NOTHING and this guard
          // ran on its third alternative alone from the day it was written. Measured
          // before repairing it — both matchers find 0 offenders across all specs, so
          // nothing was hiding behind it; what the repair buys is the future
          // `sidebar.getByRole('link', …).toHaveCount(0)`, which the shipped matcher
          // would have let through.
          // NAV-SCOPED only. A page link is in the accessibility tree — it is not inside a
          // collapsed <details> — so asserting its absence by role is sound, and flagging
          // it would be a false red. `insurers.spec.ts`'s "Register an insurer" is that
          // case and died correctly under the plant.
          if (!/\bnav\b|\bsidebar\b|getByRole\(\s*["']navigation["']/.test(stmt)) continue;
          // And exempt a test that ALSO asserts by href: `sidebar-manager.spec.ts`
          // deliberately asserts the accessibility consequence of a collapsed group,
          // anchored by a count(1)+toBeHidden pair on the href. That is the documented
          // behaviour being pinned on purpose, not a permission assertion.
          if (block.includes("a[href=")) continue;
          offenders.push(
            `${file.split(/[\\/]/).pop()} :: ${stmt.trim().replace(/\s+/g, " ").slice(0, 100)}`,
          );
        }
      }
    }
    expect(
      offenders,
      "these assert a nav link is ABSENT by accessible role, which a collapsed <details> " +
        "satisfies whether the link is permission-hidden or not — target the href instead, " +
        "through expectNone() from e2e/support/anchored.ts",
    ).toEqual([]);
  });

  it("scans real specs and really finds absence assertions, so the guarantee is not vacuous", () => {
    // Both halves matter. A wrong directory makes the test above pass by scanning nothing; a broken
    // block split makes it pass by finding no assertions to check. This is the standard failure of
    // every "we assert the absence of X" test, and it is worth its own assertion.
    const files = specs();
    expect(files.length, "no spec files found — check E2E").toBeGreaterThan(50);

    const blocks = files.flatMap((f) => testBlocks(f));
    expect(blocks.length, "no test blocks parsed — the split pattern has drifted").toBeGreaterThan(400);

    const asserting = blocks.filter((b) => b.body.includes(ABSENCE));
    expect(asserting.length, "no absence assertions found — nothing is being checked").toBeGreaterThan(50);
  });
});

describe("the three non-waiting reads are reached only through the helper", () => {
  // eslint enforces this while typing; this is the copy that runs in the fast gate. A spec that calls
  // `count()` directly is not wrong today — it is wrong on the day someone moves it above the anchor.
  const RAW_READS = [".count()", ".evaluateAll(", ".allInnerTexts()", ".allTextContents()"];

  it("appears in no spec file", () => {
    const offenders: string[] = [];
    for (const file of specs()) {
      const code = withoutComments(readFileSync(file, "utf8"));
      for (const read of RAW_READS) {
        if (code.includes(read)) offenders.push(`${file.split(/[\\/]/).pop()} calls ${read}`);
      }
    }
    expect(
      offenders,
      "These reads do not auto-wait: before render they answer 0 or []. Use anchoredCount / anchoredAttributes / anchoredTexts / expectNone from e2e/support/anchored.",
    ).toEqual([]);
  });

  it("is available from the helper, which is where the waiting happens", () => {
    const helper = readFileSync(join(E2E, "support", "anchored.ts"), "utf8");
    for (const name of [
      "anchoredCount",
      "anchoredAttributes",
      "anchoredTexts",
      "expectNone",
      // DECISION 13, 2026-10-19 — the scoped absence assertion. Its `scope` is typed `Locator`, so
      // passing `page` is a COMPILE error rather than a review comment, which is what makes a
      // page-wide root unwritable instead of discouraged.
      "expectAbsentWithin",
      /*
       * MESSAGE 73 ROW 5 — the GENERAL anchored read. Row 5 needed each rail link's own SVG
       * geometry, to prove no two destinations in the collapsed rail draw the same glyph, and no
       * named helper answers that. ⛔ The alternative was a second exemption at a call site, which
       * is how an exemption list stops being one: this file is the single exemption precisely
       * because every read in it waits first.
       */
      "anchoredEvaluateAll",
    ]) {
      expect(helper, `${name} is missing from the helper`).toContain(`export async function ${name}`);
    }
    /*
     * Each one anchors before reading. Without this, the helper could be an alias for the raw read.
     *
     * SIX since `anchoredEvaluateAll` arrived (five before it), and this count failing is the guard
     * working: a new helper in this file is a new way to read or to assert an absence, and the
     * property that matters is that it waits on something positive FIRST. Scoping fixes the
     * wrong-element failure; it does not fix not-yet-rendered, because `toHaveCount(0)` passes on
     * its first poll. So a helper that took a scope and did not assert it visible would close one
     * trap and leave the other — which is what this number refuses.
     *
     * 🔴 SIX -> SEVEN ON 2026-12-22 with `anchoredTextContents` (message 77 part 3). It reads the
     * DOM rather than the rendering, because a chart's table lives in a CLOSED `<details>` and
     * `allInnerTexts` returns an empty string for every cell of it — which is the text
     * alternative a screen reader reads, hidden on purpose. ⚠️ It anchors like the other six, and
     * this count is what forced the question to be asked.
     */
    expect(helper.match(/toBeVisible/g)?.length, "every helper must assert its anchor first").toBe(7);
  });
});
