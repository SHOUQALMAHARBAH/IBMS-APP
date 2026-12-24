import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';

/**
 * 🔴 ACT e2e — PATTERN ن٦: «English and identifiers in the Arabic UI».
 *
 * Her row names ten findings and ends with the instruction this file exists to carry out:
 * **«Gated on rendered text, real api, per role»**. ⟶ Not a source scan and not a fixture: each
 * screen is opened by the role that met it, on the walk database, and what the page RENDERS is
 * read back.
 *
 * ## ⛔ WHY A SOURCE GATE CANNOT DO THIS
 *
 * `check:bilingual-names` holds the insurer name at budget ZERO and was green through every one
 * of her findings, because the defect is not a hand-written string: the Arabic name is SEEDED
 * (`legalNameAr` on every demo insurer) and the payload had no field to carry it, so the screen
 * printed the only name it had. ⚠️ No amount of reading `.tsx` finds that — only the rendered
 * page does.
 *
 * ## ⚠️ WHAT COUNTS AS A FINDING, AND WHAT DELIBERATELY DOES NOT
 *
 * A run of **four or more Latin letters** inside the page's own content. ⛔ Four, not one: `A-`
 * is a financial-strength rating, `JOD` is a currency the owner's own tables print, `VAT`, `PDF`
 * and `SLA` are initialisms that ship in her ratified strings, and a policy or claim REFERENCE is
 * Latin by design (decision 146 keeps every digit Western).
 *
 * ⛔ AND THE ALLOW-LIST IS DECLARED, NOT INFERRED. Every entry names why it is Latin on an Arabic
 * screen. A word that is not on it and not Arabic is the defect.
 */

/**
 * Latin that is CORRECT on an Arabic screen, each with its reason.
 *
 * ⚠️ These are matched as whole words, case-insensitively. ⛔ A company or person's name never
 * goes here — that is the thing being measured.
 */
const ALLOWED = new Map<string, string>([
  ['jod', 'the currency, printed as itself in every one of the owner’s own money strings'],
  ['vat', 'the tax initialism, in her ratified commission and invoice wording'],
  ['pdf', 'the file kind, in «تنزيل إشعار الاستلام (PDF)» which is a shipped label'],
  ['sla', 'the service-level initialism, used in her own screen names'],
  ['kyc', 'the compliance initialism, in shipped Arabic sentences'],
  ['dpo', 'the officer’s initialism, in shipped Arabic sentences'],
  ['ofac', 'a sanctions list’s own name — a proper noun no office may translate'],
  ['sdn', 'the OFAC list’s own designation, part of that proper noun'],
  ['un', 'the United Nations’ own initialism, same rule'],
  ['pep', 'the screening initialism, in shipped Arabic sentences'],
  ['bcp', 'the continuity initialism, in shipped Arabic sentences'],
  ['dr', 'the disaster-recovery initialism, same'],
  ['cbj', 'the regulator’s own initialism'],
  ['pdpl', 'the law’s own initialism'],
  ['iso', 'the standard body’s own initialism'],
  ['rfq', 'the request initialism, which the owner uses herself'],
  ['pi', 'professional indemnity, her own abbreviation'],
  ['id', 'appears inside reference labels the owner ratified'],
]);

/** Every screen her row names, with the role that met it. */
const SCREENS: readonly { path: string; actor: Parameters<typeof signInLive>[1]; finding: string }[] = [
  { path: '/portfolio-analysis', actor: 'manager', finding: 'M8' },
  { path: '/insurer-performance', actor: 'manager', finding: 'M9' },
  { path: '/employee-performance', actor: 'manager', finding: 'M9' },
  { path: '/sla-dashboard', actor: 'manager', finding: 'M14' },
  { path: '/service-requests', actor: 'manager', finding: 'M15' },
  { path: '/renewal-cases', actor: 'manager', finding: 'M15' },
  { path: '/commission', actor: 'finance', finding: 'F6 · M15' },
  { path: '/payment-channels', actor: 'finance', finding: 'F6' },
  { path: '/sla-policies', actor: 'admin', finding: 'M17' },
  { path: '/internal-controls', actor: 'compliance', finding: 'Q3' },
  { path: '/screening-health', actor: 'compliance', finding: 'Q5' },
  { path: '/watchlist-sync', actor: 'compliance', finding: 'Q5' },
];

test.describe('live — the Arabic UI renders Arabic', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  for (const screen of SCREENS) {
    test(`🔴 ${screen.finding} — ${screen.path} prints no Latin name`, async ({
      page,
    }) => {
      await signInLive(page, screen.actor);
      await page.goto(screen.path);
      await settleLive(page);

      const main = page.locator('main');
      await expect(main).toBeVisible({ timeout: 20_000 });

      /*
       * ⛔ NON-VACUITY: the screen rendered SOMETHING. A refused or empty page would contain no
       * Latin at all and pass perfectly — which is the shape of a test that proves nothing.
       */
      const text = (await main.innerText()).trim();
      expect(
        text.length,
        `${screen.path} rendered nothing, so an absence in it proves nothing`,
      ).toBeGreaterThan(40);

      /*
       * ⚠️ READ FROM THE RENDERED TEXT, not from the DOM's attributes: a `data-` hook, a test id
       * and an `aria-label` are not what a reader sees, and counting them would make this gate
       * unfixable without deleting test hooks.
       */
      /*
       * 🔴 A RECORD'S REFERENCE NUMBER IS NOT A LATIN WORD, AND IT IS A DIFFERENT RULE.
       *
       * `/sla-dashboard` names each timer's subject as «حالات التجديد رقم <uuid>» — owner
       * decision 49's own answer to WHICH record, since an SLA timer's subject has no readable
       * handle. A uuid's hex runs then read as words: `dfad`, `abce`, `cbce`, `faba`.
       *
       * ⛔ THE GATE IS NOT WIDENED TO FORGIVE THEM — they are REMOVED before the words are read,
       * because whether an identifier may be printed at all is walk finding A15's rule and has
       * its own act (`forms-and-wording`, «the audit trail prints a number only where it is a
       * link»). One claim per gate: this one is about WORDS an Arabic reader did not ask for.
       *
       * ⚠️ A uuid ONLY — anchored on the 8-4-4-4-12 shape. A bare hex run is left in, so a
       * screen printing a raw hash is still caught.
       */
      const withoutRecordNumbers = text.replace(
        /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
        ' ',
      );
      const words = withoutRecordNumbers.match(/[A-Za-z]{4,}/g) ?? [];
      const offenders = [
        ...new Set(words.filter((w) => !ALLOWED.has(w.toLowerCase()))),
      ];

      expect(
        offenders,
        `${screen.path} (${screen.finding}) renders Latin words an Arabic reader did not ask for`,
      ).toEqual([]);
    });
  }
});
