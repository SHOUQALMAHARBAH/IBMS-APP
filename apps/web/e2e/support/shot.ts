import { expect, type Page } from '@playwright/test';

import { permissionsForRoles } from '../fixtures/role-permissions';
import { waitForEntrance } from './entrance';

/*
 * THE SCREENSHOT HARNESS — OWNER DECISION 199.
 *
 * ## WHY THIS FILE EXISTS, WHICH IS THE ONLY INTERESTING THING ABOUT IT
 *
 * Messages 70 and 71 reported 76/76 and 17/17. Both figures were true of what they measured, and
 * the owner then opened the product and found it unacceptable. The gates read SOURCE —
 * `template-adoption.py` greps a page for the four template names, `check:form-first-viewport`
 * compares the LINE of a create form against the line of a table — so none of them can see:
 *
 *   * a form sitting above its table at RENDER time (the template is there; the order is wrong),
 *   * a rail whose sixty icons are hidden inside a quarter-height scroll box,
 *   * a sign-in screen that is not the board,
 *   * a field crushed to one character wide inside a panel.
 *
 * ⟶ Decision 199: a row is done when the screen was OPENED and the picture matches the board.
 * This file is how the picture gets taken, so that «I looked at it» is a FILE rather than a claim.
 *
 * ## ⚠️ THE VIEWPORT IS SET PER PAGE, NOT IN `playwright.config.ts`
 *
 * 1400x900 is the ordered size and `check:message-72` reads it back out of each PNG's own IHDR
 * header. Putting it in the config's `use` block would apply it to all ~1250 existing tests, which
 * is a change to every spec in the suite on behalf of one of them — and several of those specs
 * assert layout at the default 1280x720 on purpose. So the harness sets it, and a spec that does
 * not use the harness is unaffected.
 *
 * ## ⚠️ AND THE THEME IS FORCED BOTH WAYS
 *
 * `colorScheme: 'light'` alone is not enough: the product's own toggle writes `ibms.theme` to
 * `localStorage` and stamps `data-theme` on `<html>`, and `:root:not([data-theme="light"])` is
 * what the dark block is guarded by. A capture that relied on the media query alone would come
 * back dark on a machine whose OS is dark, which is exactly the difference the owner is reading
 * these pictures for. ⟶ Both: the emulated scheme AND the stored preference.
 *
 * ## ⛔ WHAT IT DOES NOT DO
 *
 * It asserts nothing. A screenshot is evidence for a person, and a helper that also decided
 * whether the screen was right would be the same mistake one layer up — a machine reporting that
 * a picture it cannot see is acceptable. The per-item specs carry the assertions; this writes PNGs.
 */

/** Decision 199's viewport. The gate reads these back out of the file. */
export const SHOT_WIDTH = 1400;
export const SHOT_HEIGHT = 900;

/**
 * Where the pictures go. Relative to this spec's own directory, because Playwright resolves a
 * screenshot `path` against the process's cwd and the suite is run from `apps/web` — so a bare
 * `docs/...` would land in `apps/web/docs/`, which is not a directory and is not where the gate
 * looks.
 */
const SHOTS_DIR = '../../docs/message-72-shots';

/**
 * Message 73's own directory.
 *
 * ⚠️ A SECOND CONSTANT RATHER THAN A CHANGED ONE. Message 72's nineteen pictures are its evidence
 * and `check:message-72` still reads them; re-pointing `SHOTS_DIR` would make every one of its
 * specs overwrite a different message's proof the next time the suite ran.
 */
export const SHOTS_DIR_73 = '../../docs/message-73-shots';

/**
 * Message 74's own directory.
 *
 * ⚠️ A THIRD CONSTANT, FOR THE REASON THE SECOND ONE CARRIES: messages 72 and 73 have 23 and 19
 * pictures between them and both gates still read them, so re-pointing an existing constant would
 * make one message's specs overwrite another message's evidence the next time the suite ran.
 */
export const SHOTS_DIR_74 = '../../docs/message-74-shots';

/**
 * Message 75's own directory.
 *
 * ⚠️ A FOURTH CONSTANT, for the reason the second and third carry — and message 74's is now a
 * CLOSED one: its twenty-two pictures were read and accepted at the bytes on disk, so a
 * `shot(..., SHOTS_DIR_74)` left standing in a living spec would re-photograph accepted evidence
 * on every suite run. That is the defect found while staging message 74 row 4, one message on.
 */
export const SHOTS_DIR_75 = '../../docs/message-75-shots';

/**
 * 🔴 A CLOSED MESSAGE'S EVIDENCE IS FROZEN, AND `shot()` REFUSES TO REWRITE IT.
 *
 * Message 73 closed with 23 rows, each naming a picture the coordinator opened and accepted AT
 * THOSE BYTES. Seven `shot(..., SHOTS_DIR_73)` calls were still standing in three LIVING specs
 * — `insurers`, `sla-policies`, `working-calendar` — so every suite run silently re-photographed
 * a closed message's proof. Found while staging message 74 row 4: `git status` came back dirty
 * after a test run, with `row-10-insurer-week.png` changed by 77 bytes.
 *
 * ⚠️ THOSE CALLS WERE CORRECT WHEN WRITTEN. The natural place to photograph a screen is the spec
 * that already drives it. What makes one wrong is the message CLOSING — a one-time artefact left
 * behind as a standing side effect, which nothing in the suite could report.
 *
 * ⟶ The seven are removed, and this list is what stops the eighth. ⛔ It REFUSES rather than
 *   skipping: a capture that silently does nothing is the same class of defect one layer down, and
 *   message 72's whole premise is that evidence nobody checks is evidence nobody has.
 */
const CLOSED_SHOT_DIRS: readonly string[] = [
  SHOTS_DIR,
  SHOTS_DIR_73,
  // ⚠️ MESSAGE 74 CLOSED with its twenty-six rows accepted on 2026-12-16, so its
  //    directory joins the frozen list in the message that follows it rather than
  //    in some later one — which is the only moment anybody is looking.
  SHOTS_DIR_74,
  /*
   * 🔴 AND MESSAGE 75's DIRECTORY ARRIVED TWO MESSAGES LATE, WHICH IS THE WHOLE POINT OF THE
   * COMMENT ABOVE IT.
   *
   * That comment says a closed directory joins this list «in the message that follows it rather
   * than in some later one — which is the only moment anybody is looking». Message 76 did not add
   * it and neither did message 77's earlier rows, so `SHOTS_DIR_75` stayed writable while its
   * own docblock four constants up already described message 75 as closed.
   *
   * ⚠️ MEASURED, NOT NOTICED: running five specs during walk pattern ن٧ rewrote **8 of message
   * 75's accepted pictures**, and `git status` is what said so — the identical mechanism this
   * guard's own header records for message 74 row 4. The eight were restored from HEAD, not
   * committed.
   *
   * ⛔ A GUARD WITH A HAND-MAINTAINED LIST FAILS QUIETLY AND IN THE SAFE-LOOKING DIRECTION: every
   * suite run passed, every picture was overwritten, and nothing said a word.
   */
  SHOTS_DIR_75,
];

/**
 * The sentences that mean «the data did not arrive», in both languages.
 *
 * 🔴 WHY A LIST OF SENTENCES AND NOT A SELECTOR. There is no single element that means «this
 * screen failed»: `ErrorState`, `Note tone="warning"`, `ActionStatus` and a bare `<p>` all carry
 * one, on different screens. What they share is the WORDS, which come from the dictionary — so
 * the capture looks for what a reader would read.
 *
 * ⚠️ These are the two the coordinator actually photographed plus the shell's own boundary text.
 * ⛔ Deliberately NOT every error sentence in the product: a row's own field refusal («اختر العميل
 * من القائمة») is a correct thing for a picture to show, and refusing it would make the harness
 * unable to photograph a validation state on purpose.
 */
const LOAD_FAILURE_SENTENCES = [
  'تعذّر الاتصال بالنظام',
  'Could not reach the system',
  "This page couldn't load",
  'تعذّر تحميل',
];

/**
 * Each seeded role's DISPLAY name, as the server really sends it in `roleNames`.
 *
 * 🔴 THIS MAP EXISTS BECAUSE THE FIRST BASELINE CAPTURE PHOTOGRAPHED MY OWN MOCK. Every other
 * spec here writes `roleNames: roles.map((r) => ({ ar: r, en: r }))`, which is harmless when the
 * test is asserting on a permission — and fatal when the artefact is a PICTURE A PERSON READS.
 * The home screen renders the reader's role name in an Arabic sentence, so that shortcut printed
 * «تسجيل الدخول باسم OFFICE_ADMINISTRATOR» — a machine code mid-sentence in Arabic, which is a
 * defect this product has fixed repeatedly and did NOT have here. A baseline that shows a defect
 * the harness invented is worse than no baseline, because the next reader fixes the wrong thing.
 *
 * ⚠️ THE VALUES ARE COPIED, NOT COMPOSED. The eleven are `ENUM_LABEL.RoleName`'s own dictionary
 * values from `lib/i18n/translations/enums.ts`; `OFFICE_ADMINISTRATOR` is deliberately NOT in that
 * enum (it is a seeded office role, not part of the legacy catalogue being retired), so its pair
 * is `OFFICE_ADMINISTRATOR_ROLE` in `packages/db/prisma/seed-data/roles.ts`, byte for byte.
 * ⛔ Nothing here was written by me.
 */
const ROLE_DISPLAY_NAMES: Record<string, { ar: string; en: string }> = {
  OFFICE_ADMINISTRATOR: { ar: 'مدير المكتب', en: 'Office Administrator' },
  SALES_RELATIONSHIP_OFFICER: {
    ar: 'موظف المبيعات وعلاقات العملاء',
    en: 'Sales / Relationship Officer',
  },
  PLACEMENT_TECHNICAL_OFFICER: {
    ar: 'موظف الاكتتاب والتنسيب',
    en: 'Placement / Technical Officer',
  },
  POLICY_CHECKING_OFFICER: {
    ar: 'موظف تدقيق الوثائق',
    en: 'Policy Checking Officer',
  },
  CLAIMS_OFFICER: { ar: 'موظف المطالبات', en: 'Claims Officer' },
  FINANCE_COLLECTIONS_OFFICER: {
    ar: 'موظف المالية والتحصيل',
    en: 'Finance / Collections Officer',
  },
  COMPLIANCE_OFFICER: { ar: 'موظف الالتزام', en: 'Compliance Officer' },
  DATA_PROTECTION_OFFICER: {
    ar: 'مسؤول حماية البيانات',
    en: 'Data Protection Officer',
  },
  BRANCH_DEPARTMENT_MANAGER: {
    ar: 'مدير فرع المكتب أو القسم',
    en: 'Branch / Department Manager',
  },
  EXECUTIVE_MANAGEMENT: { ar: 'الإدارة التنفيذية', en: 'Executive Management' },
  SYSTEM_SECURITY_ADMINISTRATOR: {
    ar: 'مدير النظام والأمن',
    en: 'System / Security Administrator',
  },
  EXTERNAL_AUDITOR: { ar: 'مدقق خارجي', en: 'External Auditor' },
};

/**
 * One demo reader. The permissions come from `ROLE_PERMISSIONS`, which is GENERATED from the
 * seeded database, so «what the office administrator sees» is what they really see rather than
 * what a spec wishes for.
 */
export function shotUser(
  roles: readonly string[],
  language: 'AR' | 'EN' = 'AR',
  /**
   * 🔴 CODES THE OFFICE GRID CANNOT SUPPLY — message 74 row 7j.
   *
   * `permissionsForRoles` is generated from the seeded OFFICE roles, and a PLATFORM-scoped code
   * is held by none of them: `provider.office.register` reaches `PLATFORM_OPERATOR` in the
   * PROVIDER organisation, which that fixture does not describe and cannot, an office-scoped
   * grid being unable to express it.
   *
   * ⟶ So a decision-199 capture of a platform screen takes its codes by name. ⛔ This is NOT a
   *   way to hand a role a code it does not hold: the roles argument still decides everything
   *   else on the screen, and a capture using this must say which platform reader it is of.
   */
  extraCodes: readonly string[] = [],
) {
  return {
    id: 'user-1',
    email: 'admin@ibms.test',
    /*
     * 🔴 AN ARABIC NAME, BECAUSE THAT IS WHAT A READER SEES — message 73-b row 23.
     *
     * This was «Rami Nasser», and every capture in `docs/message-73-shots/` therefore opened on
     * «مرحباً، Rami Nasser» with an English name in the navbar beside it. ⚠️ **The PRODUCT was
     * already right**: `/auth/me` resolves the display name through `resolveDisplayName`, which
     * prefers the linked `Employee.fullName` — the four-part Jordanian name composed server-side —
     * over free-text `User.fullName`, and `findByIdWithDepartment` includes the employee so it can.
     * Measured on the dev database: **all twenty seeded demo accounts carry an Arabic name**, in
     * both columns.
     *
     * ⟶ So the defect was in the EVIDENCE, not in the screen — which is the one failure decision
     *   199 exists to catch, arriving from the other side: a picture that misrepresents a correct
     *   product is as useless as a green gate over a broken one.
     *
     * ⚠️ AND THE VALUE IS A SEEDED ACCOUNT'S, NOT AN INVENTION: `organizationName` below is
     * «مكتب ناصر للتأمينات», and this is that office's own `OFFICE_ADMINISTRATOR` as the seed
     * writes them. A capture now shows what the owner sees when she signs in.
     */
    fullName: 'هبة رشيد فهد السعدي',
    languagePreference: language,
    roles: [...roles],
    /*
     * The recorded trap, kept here so it cannot be rediscovered once per harness: without
     * `roleNames` the shell reads `.length` on `undefined` during render, the error boundary
     * replaces the WHOLE SHELL, and the screenshot shows «This page couldn't load» — a picture of
     * a stale mock that reads exactly like a product defect.
     *
     * ⚠️ AND THE FALLBACK IS THE CODE ON PURPOSE. An unknown role name printing its machine code
     * is ugly in a picture, and that ugliness is the POINT: it says «this role is not in the
     * map» rather than quietly inventing Arabic for a role nobody has named.
     */
    roleNames: roles.map((r) => ROLE_DISPLAY_NAMES[r] ?? { ar: r, en: r }),
    permissions: [...permissionsForRoles(roles), ...extraCodes],
    mfaEnabled: true,
    mfaPolicySatisfied: true,
    accessValidUntil: null,
    department: null,
    organizationName: {
      ar: 'مكتب ناصر للتأمينات',
      en: 'Nasser Insurance Office',
    },
    idleTimeoutMinutes: 15,
    hardLogoutAfterIdleMinutes: 30,
    stepUpFresh: true,
  };
}

/**
 * Sign this page in as `roles`, in `language`, at the ordered viewport, in the light theme.
 *
 * ⚠️ Call it BEFORE `goto`. The init script has to be registered before the document loads or the
 * first paint reads no stored theme, and `/auth/me` has to be routed before the shell asks.
 */
export async function shotAuth(
  page: Page,
  roles: readonly string[],
  language: 'AR' | 'EN' = 'AR',
  /** See `shotUser` — PLATFORM-scoped codes, which the office-role fixture cannot supply. */
  extraCodes: readonly string[] = [],
): Promise<void> {
  await page.setViewportSize({ width: SHOT_WIDTH, height: SHOT_HEIGHT });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('ibms.theme', 'light');
    } catch {
      // A capture in a context with no storage still gets the emulated scheme.
    }
  });

  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: shotUser(roles, language, extraCodes),
    }),
  );
}

/**
 * Save `docs/message-72-shots/<name>.png` at the ordered viewport.
 *
 * ⛔ NOT `fullPage`. The owner is reading these to see what a reader's screen shows, and a
 * full-page capture of a long screen is a picture of the defect item 17 measures rather than a
 * picture of the screen — it shows the whole page at once, which is precisely what a reader
 * cannot do and why «لازم انزل كثيررر» is a complaint. A viewport capture is 1400x900 exactly,
 * which is also what makes the gate's size check meaningful.
 */
/**
 * 🔴 THE GUARD WITHOUT THE PICTURE — what a CLOSED message's spec keeps.
 *
 * When a message closes, its `shot()` calls have to go: `CLOSED_SHOT_DIRS` refuses them, because
 * re-photographing accepted evidence on every suite run is the recorded defect. ⚠️ But
 * `refuseLoadError` is an ASSERTION, not a side effect — it is the one layer that can see a
 * screen whose data never arrived, and two of message 72's nineteen proof shots needed it.
 *
 * ⛔ So deleting the `shot()` line deletes a real check along with the write, which is the quiet
 * half of «the assertions around it are what live on». This is that assertion, callable on its
 * own: the closed message's spec still refuses to pass over a broken screen, and writes nothing.
 */
export async function assertLoadedCleanly(page: Page, name: string): Promise<void> {
  await settle(page);
  await refuseLoadError(page, name);
}

export async function shot(
  page: Page,
  name: string,
  dir: string = SHOTS_DIR,
): Promise<void> {
  if (CLOSED_SHOT_DIRS.includes(dir)) {
    throw new Error(
      `shot("${name}") writes into ${dir}, which belongs to a CLOSED message. Its pictures were ` +
        'read and accepted at the bytes on disk, and re-taking one rewrites evidence nobody asked ' +
        'to change. Point this capture at the directory of the CURRENT message, or delete ' +
        'it: the ' +
        'assertions around it are what live on.',
    );
  }
  await settle(page);
  await refuseLoadError(page, name);
  await page.screenshot({ path: `${dir}/${name}.png` });
}

/**
 * 🔴 REFUSE TO PHOTOGRAPH A SCREEN WHOSE DATA NEVER ARRIVED — §0 of message 73.
 *
 * Two of message 72's nineteen proof shots show «تعذّر الاتصال بالنظام» behind the thing they
 * prove, and every check in `check:message-72` passed over them: a PNG's header says nothing about
 * what is in the picture. ⟶ The capture is the only layer that can see it.
 *
 * ⚠️ IT ALSO ASSERTS THE SHELL IS STILL THERE, which is the one thing a crashed page does not have
 * — message 72 item 18 recorded a capture that passed 13/13 while photographing Next's error
 * boundary, because every assertion in it was satisfied before the render threw.
 *
 * ⛔ AND IT NAMES THE SHOT. A bare «expected 0, got 1» in a run that writes forty pictures tells
 * the author nothing about which fixture is missing.
 */
export async function refuseLoadError(page: Page, name: string): Promise<void> {
  /*
   * ⚠️ SCOPED TO `main`, WHICH `check:absence` ASKED FOR AND WHICH LOSES NOTHING HERE.
   *
   * The loop below used to read the whole page, and that gate's rule is that a page-wide text
   * absence can match an element the test is not about. ⟶ A load-failure sentence always renders
   * inside the page's own content, and the ONE case where it might not — a render that threw and
   * took the shell with it — is already caught by the assertion directly above, which is why that
   * one is still page-wide and is about the SHELL rather than about any text.
   */
  const content = page.locator('main');
  await expect(
    content,
    `shot «${name}»: the page has no <main>, so the render threw and this would photograph the ` +
      'error boundary rather than the screen (message 72 item 18).',
  ).toBeAttached();

  for (const sentence of LOAD_FAILURE_SENTENCES) {
    await expect(
      content.getByText(sentence, { exact: false }),
      `shot «${name}»: the screen is showing «${sentence}», so this picture would prove nothing ` +
        'about the thing it is filed under. Route the fixture this screen reads.',
    ).toHaveCount(0);
  }
}

/**
 * Wait until the screen has finished arriving.
 *
 * 🔴 THIS IS NOT A CONVENIENCE. The first capture of the rebuilt sign-in screen came back as an
 * almost EMPTY white half with one link on it, over a correct page: `.ws-rise` starts at
 * `opacity: 0` with `animation-fill-mode: both`, so every staggered block is held invisible for
 * its own delay, and the board staggers to 720ms. A screenshot taken before that is a photograph
 * of the HARNESS, and under decision 199 it is the artefact a person judges the work by — so an
 * un-settled capture does not merely look bad, it reports a defect that is not there.
 *
 * ⚠️ `waitForEntrance` WAITS ON `ws-rise` BY NAME, which is why it is used rather than «all
 * animations finished»: the orbit rings and the two glows are INFINITE, so the general form would
 * hang until the test timed out instead of failing with something readable.
 *
 * ⚠️ AND THE EXTRA PAUSE IS FOR THE MARK. `waseet-mark-draw` runs 1.15s and the hub pops at 1.2s,
 * neither of which is a `ws-rise`, so the entrance can be complete while the logo is still a
 * half-drawn arc -- which is exactly what the first item-1 picture showed.
 */
async function settle(page: Page): Promise<void> {
  await waitForEntrance(page).catch(() => {
    /*
     * ⛔ SWALLOWED ON PURPOSE, and only here. Most screens in this product carry no `ws-rise` at
     * all, so a helper that REQUIRED one would fail every capture outside the auth screens --
     * turning a screenshot helper into an assertion about a class it has no opinion on.
     */
  });
  await page.waitForTimeout(1400);
}

/**
 * The same, for a screen whose whole subject is its length — item 17's evidence.
 *
 * ⚠️ SEPARATE AND NAMED, rather than a boolean on `shot`: these two pictures answer different
 * questions, and a flag would let the long one be filed as the item's evidence by accident.
 */
export async function shotFullPage(
  page: Page,
  name: string,
  dir: string = SHOTS_DIR,
): Promise<void> {
  await settle(page);
  await refuseLoadError(page, name);
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}
