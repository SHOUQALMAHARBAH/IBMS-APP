import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
} from '@playwright/test';
import { roleDisplayName } from '../../lib/admin/role-display-name';
import { translate, type TranslationKey } from '../../lib/i18n/translations';
import {
  anchoredTexts,
  expectAbsentWithin,
  expectNone,
  shellPiecesOutsideWindow,
} from '../support/anchored';
import {
  A_PDF,
  freshCustomers,
  getJson,
  pickCustomer,
} from '../support/broker-relations-live';
import { openTab } from '../support/claims-live';
import {
  LIVE_API_URL,
  LIVE_ORG_SLUG_C,
  liveAccessToken,
  liveStackReason,
  settleLive,
  signInLive,
  signInNewOfficeAdminLive,
} from '../support/live';
import { read, send } from '../support/module-7-live';
import { throughTheRail } from '../support/module-16-live';
import { openDropdown } from '../support/pick';

/**
 * MODULE 18 — WHAT WAS LEFT FROM MODULE 11, ITEMS 7 AND 8 (OWNER DECISION 242), on the real api:
 *
 *   7a  the declared acts on «الضوابط الداخلية» are read in words, and a role by the office's name;
 *   7b  an insurer with no line of insurance says so, with its next step, instead of an empty list;
 *   7c  twelve digits in a row in a free text are refused WITH their reason, eleven are taken;
 *   8a  a business-continuity plan takes its document, and the document opens after coming back;
 *   8b  the proof that the office's own licence renewal («تجديد الترخيص») was filed is attached to
 *       a filing that was noted without one, stays, and a second one is refused in words.
 *
 * ⛔ Nothing here intercepts a request. The api is asked directly only to prepare a record (an
 * insurer with no line, a role in an office this act registers) and to read what a route answers;
 * every act is done in the browser, and each is read again after leaving and coming back.
 *
 * WHO DOES WHAT, AND WHERE — each the role that holds the code in the demo offices:
 *   7a  office C's one account. ⚠️ OFFICE C AND NOT OFFICE A, AND SAID: a declared act exists only
 *       where an office declared combined duties, and office C is the one that did (decision 220).
 *   7b  office A: `placement` maps forms and may not edit a company; `officeAdmin` may do both.
 *   7c  office A, `sales` (`complaint.log`).
 *   8a  office A, `compliance` (`bcp-dr.manage`).
 *   8b  AN OFFICE THIS ACT REGISTERS. ⚠️ NOT A DEMO OFFICE, AND WHY: a filing is noted once for a
 *       licence term and is never taken back, so noting one in office A or C would change that
 *       office's licence standing for every later act (its renewal alert goes quiet) and could be
 *       done on one run only; and no demo office is left «filed, without a proof» — office B's
 *       filing carries its proof from the seed. A new office has one term with nothing filed.
 *
 * Pictures go to `docs/screens/module-18/` only when `MODULE_18_PICTURES=1`.
 */
const OUT = path.resolve(__dirname, '../../../../docs/screens/module-18');
const PICTURES = process.env.MODULE_18_PICTURES === '1';
/** Nine digits: these words reach lists and free texts, where a base-36 stamp can spell a word. */
const STAMP = String(Date.now()).slice(-9);
/** A long page is very tall on a phone: such a picture is cut here, which also keeps it small. */
const TALLEST_PICTURE = 2400;

const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

/** The screen holds inside both widths; its picture is taken only when asked for. */
async function atBothWidths(page: Page, name: string): Promise<void> {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    // A side panel slides in: the picture is taken once it has stopped.
    await page.waitForFunction(() =>
      document
        .getAnimations()
        // One that never ends is a mark that pulses, not a panel on its way in.
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .every((a) => a.playState !== 'running'),
    );
    await expect
      .poll(() => shellPiecesOutsideWindow(page), {
        message: `«${name}» at ${String(width)}: a piece of the shell is outside`,
      })
      .toEqual([]);
    if (!PICTURES) continue;
    const tall = await page.evaluate(
      () => document.documentElement.scrollHeight,
    );
    // With a panel open the page behind it is no part of the picture.
    const panel = await page.getByRole('dialog').first().isVisible();
    await page.screenshot({
      path: path.join(OUT, `left-c-${name}-${String(width)}.jpg`),
      type: 'jpeg',
      quality: 55,
      fullPage: !panel,
      ...(!panel && tall > TALLEST_PICTURE
        ? { clip: { x: 0, y: 0, width, height: TALLEST_PICTURE } }
        : {}),
    });
  }
}

async function bearer(token: string): Promise<APIRequestContext> {
  return playwrightRequest.newContext({
    baseURL: LIVE_API_URL,
    // A kept socket the api has just closed answers the next call with ECONNRESET.
    extraHTTPHeaders: { Authorization: `Bearer ${token}`, Connection: 'close' },
  });
}

/** The answer, or the failure with what the api said. */
async function ok<T>(
  answer: ReturnType<APIRequestContext['post']>,
  what: string,
): Promise<T> {
  const res = await answer;
  const text = await res.text();
  expect(
    res.ok(),
    `${what} answered ${String(res.status())}: ${text.slice(0, 300)}`,
  ).toBe(true);
  return (text === '' ? null : JSON.parse(text)) as T;
}

/** A paper chosen in an upload box: it is stored the moment it is chosen, and its name says so. */
async function choosePaper(
  scope: Page | Locator,
  testId: string,
  name: string,
): Promise<void> {
  await scope.getByTestId(testId).setInputFiles({ ...A_PDF, name });
  await expect(scope.getByTestId(`${testId}-name`)).toHaveText(name, {
    timeout: 30_000,
  });
}

/** The file a button hands over, as the browser saved it. */
async function saved(
  page: Page,
  button: Locator,
): Promise<{ name: string; bytes: Buffer }> {
  const download = page.waitForEvent('download', { timeout: 60_000 });
  await button.click();
  const file = await download;
  return {
    name: file.suggestedFilename(),
    bytes: readFileSync(await file.path()),
  };
}

test.describe('live — module 18, left from module 11: the three small faults, a plan’s document and the proof of the licence renewal', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('7a — the declared acts of an office of combined duties are read in words: no entity name, no constraint, no role code, and each role by the name the office gave it', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    interface DeclaredAct {
      entity: string;
      pair: string;
      pairLabel: string | null;
      roles: string[];
      roleNames: { name: string; nameAr: string | null }[];
    }
    // What the route answers for the same rows: the codes the screen must NOT draw, and the
    // names it must.
    const api = await bearer(await liveAccessToken('manager', LIVE_ORG_SLUG_C));
    let acts: DeclaredAct[] = [];
    try {
      acts = (
        await ok<{ rows: DeclaredAct[] }>(
          api.get('/internal-controls/combined-duty-acts'),
          'GET /internal-controls/combined-duty-acts',
        )
      ).rows;
    } finally {
      await api.dispose();
    }
    // One person did both halves of everything in office C: an empty register would prove nothing.
    expect(acts.length, 'office C declared no act').toBeGreaterThan(0);
    // Each role as the screen is to name it: the office's own name for it, or the standard
    // role's word. `roleDisplayName` is the one function that knows which.
    const roleWords = [
      ...new Set(
        acts.flatMap((a) =>
          a.roleNames
            .map((role) => roleDisplayName(role, (key) => ar(key), 'AR'))
            .filter((word): word is string => word !== null),
        ),
      ),
    ];
    // Since module 8 a role the office made itself is kept by the name the office gave it, so that
    // stored name is a word the screen draws; a machine name is still one it must not.
    const codes = [
      ...new Set(
        acts.flatMap((a) => [a.entity, a.pair, a.pairLabel ?? '', ...a.roles]),
      ),
    ].filter((code) => code.length >= 3 && !roleWords.includes(code));
    expect(
      codes.length,
      'the route named no entity, pair or role',
    ).toBeGreaterThan(0);
    expect(
      roleWords.length,
      'no role of these acts has a name',
    ).toBeGreaterThan(0);

    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
    /** The register as it is drawn, read only once its first cell holds words. */
    const readInWords = async (): Promise<void> => {
      await throughTheRail(page, '/internal-controls');
      await openTab(page, 'declared');
      // Anchored on the first cell, drawn and not empty: an absence in an unrendered table is none.
      await expect(page.locator('[data-declared-act]').first()).not.toBeEmpty({
        timeout: 30_000,
      });
      const texts = await anchoredTexts(
        page.locator('[data-declared-act], [data-declared-roles]'),
      );
      expect(texts.length).toBeGreaterThanOrEqual(2);
      expect(texts.every((text) => text.trim() !== '')).toBe(true);
      const drawn = texts.join('\n');
      for (const code of codes) {
        expect(drawn, `the stored name «${code}» is drawn`).not.toContain(code);
      }
      // No Latin word at all in the two cells: every act and every role has an Arabic word.
      expect(texts.filter((text) => /[A-Za-z]{3,}/.test(text))).toEqual([]);
      // And none falls back to «an act not named yet»: every pair the office used has its words.
      expect(drawn).not.toContain(ar('m18cDeclaredActUnnamed'));
      // The role IS there, by its name.
      for (const word of roleWords) expect(drawn).toContain(word);
      // Nothing technical is kept behind the cell either.
      await expectAbsentWithin(
        page
          .getByRole('table')
          .filter({ has: page.locator('[data-declared-act]') }),
        (table) =>
          table.locator(
            '[data-declared-act][title], [data-declared-roles][title]',
          ),
      );
    };

    await readInWords();
    await atBothWidths(page, '7a-declared-acts');

    // Left and come back to: the same reading, not the words of a first paint only.
    await page.reload();
    await settleLive(page);
    await readInWords();
  });

  test('7b — an insurer with no line of insurance says so with its next step: who may not edit it is told who can, who may is taken to its file, and after a line is added the list is offered', async ({
    page,
  }) => {
    test.setTimeout(360_000);
    const nameAr = `شركة بلا فروع ${STAMP}`;
    // ARRANGE — a company this office registers itself, with no line, by the product's own route.
    const insurer = await send<{ id: string }>('officeAdmin', '/insurers', {
      legalName: `Company with no line ${STAMP}`,
      legalNameAr: nameAr,
      structure: 'CONVENTIONAL',
      companyPhone: '+962 6 400 0000',
      companyEmail: `no-line-${STAMP}@example.test`,
    });

    /** From the menu to the company's file, its forms tab and the «new form» panel. */
    const openNewForm = async (): Promise<Locator> => {
      const file = page.locator(`main a[href="/insurers/${insurer.id}"]`);
      if (!page.url().endsWith(`/insurers/${insurer.id}`)) {
        await throughTheRail(page, '/insurers');
        const search = page.locator('main input[name="search"]').first();
        await search.fill(nameAr);
        await search.press('Enter');
        await expect(file.first()).toBeVisible({ timeout: 30_000 });
        await file.first().click();
        await settleLive(page);
      }
      await openTab(page, 'forms');
      await page.getByTestId('insurer-forms-add').click();
      const panel = page.getByTestId('insurer-forms-panel');
      await expect(panel).toBeVisible();
      return panel;
    };

    // WHO MAY NOT EDIT THE COMPANY: told that it has no line, and who adds one. No button, no list.
    await signInLive(page, 'placement');
    let panel = await openNewForm();
    let note = panel.getByTestId('insurer-forms-no-lines');
    await expect(note).toContainText(ar('m6PrNoLines'));
    await expect(note).toContainText(ar('m18cNoLinesAskHolder'));
    await expectAbsentWithin(note, (n) =>
      n.getByTestId('insurer-forms-add-lines'),
    );
    await expectAbsentWithin(panel, (p) => p.getByTestId('insurer-forms-line'));

    // WHO MAY: the same fact, and the next step is one press that lands on the file's edit form.
    await signInLive(page, 'officeAdmin');
    panel = await openNewForm();
    note = panel.getByTestId('insurer-forms-no-lines');
    await expect(note).toContainText(ar('m6PrNoLines'));
    await expect(note).toContainText(ar('m18cNoLinesAddFirst'));
    await expectAbsentWithin(panel, (p) => p.getByTestId('insurer-forms-line'));
    await atBothWidths(page, '7b-insurer-no-line');
    await note.getByTestId('insurer-forms-add-lines').click();
    const edit = page.locator('[data-insurer-edit-panel]');
    await expect(edit).toBeVisible({ timeout: 30_000 });

    // One line is ticked from the office's own list, and the file is saved.
    const lines = await openDropdown(edit.getByTestId('insurer-lines'));
    const first = lines.locator('[data-pick-option]').first();
    const lineId = await first.getAttribute('data-pick-option');
    expect(lineId, 'the office has no line to tick').toBeTruthy();
    await first.click();
    // The list of a pick with several choices stays open until it is left.
    await edit
      .getByTestId('insurer-lines')
      .locator('[data-pick-search]')
      .press('Escape');
    await expect(lines).toBeHidden();
    await edit.locator('[data-insurer-edit-save]').click();
    await expect(edit).toBeHidden({ timeout: 30_000 });

    // The list is offered now, with that line in it, and the sentence is gone.
    const offered = async (): Promise<void> => {
      const again = await openNewForm();
      await expect(
        again
          .getByTestId('insurer-forms-line')
          .locator(`option[value="${String(lineId)}"]`),
      ).toHaveCount(1);
      await expectAbsentWithin(again, (p) =>
        p.getByTestId('insurer-forms-no-lines'),
      );
      await again.locator('[data-side-panel-close]').click();
      await expect(again).toBeHidden();
    };
    await offered();
    // Left and come back to: the line stayed with the company.
    await page.reload();
    await settleLive(page);
    await offered();
  });

  test('7c — a complaint whose text holds twelve digits in a row is refused with the reason under its box and what was typed is kept; with eleven it is taken, and is there after coming back', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const [customer] = await freshCustomers(1);
    // The stamp and the run of digits stand apart, so the run is exactly twelve, then eleven.
    const refused = `شكوى تجريبية ${STAMP} عن الحساب 400123456789`;
    const taken = `شكوى تجريبية ${STAMP} عن الحساب 40012345678`;

    await signInLive(page, 'sales');
    await throughTheRail(page, '/complaints');
    await page.getByTestId('complaint-new').click();
    const dialog = page.getByRole('dialog');
    await pickCustomer(page, dialog, customer);
    const issue = dialog.getByLabel(ar('complaintsIssueLabel'));
    const log = dialog.getByRole('button', { name: ar('complaintsLogButton') });

    // TWELVE: refused by the api, and the box says WHY — not that its «format» is wrong.
    await issue.fill(refused);
    await log.click();
    await expect(issue).toHaveAttribute('aria-invalid', 'true', {
      timeout: 30_000,
    });
    await expect(dialog.getByText(ar('m18cNoLongDigitRun'))).toBeVisible();
    // The panel stayed open with what was typed, and nothing said that a complaint was logged.
    await expect(issue).toHaveValue(refused);
    await expectNone(page.getByTestId('complaint-logged-toast'), issue);
    await atBothWidths(page, '7c-twelve-digits-refused');

    // ELEVEN: the other side of the line. The same complaint, one digit shorter, is taken.
    await issue.fill(taken);
    await log.click();
    await expect(
      page.getByTestId('complaint-logged-toast').first(),
    ).toBeVisible({ timeout: 30_000 });

    // What the office holds: the one that was taken, and nothing of the one that was refused.
    const { status, body } = await getJson<{ id: string; issue?: string }[]>(
      'manager',
      `/complaints?customerId=${customer.id}`,
    );
    expect(status, 'GET /complaints').toBe(200);
    const mine = body.filter((c) => (c.issue ?? '').includes(STAMP));
    expect(mine.map((c) => c.issue)).toEqual([taken]);

    // Left and come back to: its row is in the list with its text.
    await page.reload();
    await settleLive(page);
    await expect(
      page.locator(`[data-complaint-serial-cell="${mine[0].id}"]`),
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      page.locator('main').getByText(taken, { exact: true }).first(),
    ).toBeVisible();
  });

  test('8a — a business-continuity plan takes its document on its own row, the panel says that a new one replaces it, and the document opens after coming back', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    interface Plan {
      id: string;
      rtoHours: number | null;
      rpoHours: number | null;
      planDocument: { id: string; fileName: string } | null;
    }
    const name = `خطة-الاستمرارية-${STAMP}.pdf`;

    await signInLive(page, 'compliance');
    await throughTheRail(page, '/bcp-dr-plans');
    // The first plan of the scenario the screen opens on. The demo leaves one for each scenario.
    const edit = page.locator('[data-edit-plan]').first();
    await expect(
      edit,
      'no plan on the screen to give a document to',
    ).toBeVisible({ timeout: 30_000 });
    const planId = await edit.getAttribute('data-edit-plan');
    expect(planId).toBeTruthy();
    const plan = `/bcp-dr-plans/${String(planId)}`;
    const cell = page.locator(`[data-plan-document="${String(planId)}"]`);
    const open = page.getByTestId(`bcp-plan-document-${String(planId)}`);

    // BEFORE: the row says what the office holds — «not uploaded yet» on a first run, the button
    // that opens it once an earlier run gave it one.
    const before = await read<Plan>('compliance', plan);
    await expect(cell).toHaveText(
      before.planDocument === null
        ? ar('m18cBcpNoDocument')
        : ar('m7PaperOpen'),
    );

    // The document is uploaded in the plan's own panel and saved with it.
    await edit.click();
    const panel = page.getByTestId('bcp-create-panel');
    await expect(panel).toBeVisible();
    await choosePaper(panel, 'bcp-plan-paper', name);
    await atBothWidths(page, '8a-plan-document-chosen');
    await panel.locator('[data-act-submit]').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await expect(open).toBeVisible({ timeout: 30_000 });
    // The plan names THIS file, and no other figure of it moved.
    const after = await read<Plan>('compliance', plan);
    expect(after.planDocument?.fileName).toBe(name);
    expect(after.planDocument?.id).not.toBe(before.planDocument?.id);
    expect([after.rtoHours, after.rpoHours]).toEqual([
      before.rtoHours,
      before.rpoHours,
    ]);

    // Opened again, the panel says that a new document takes the place of the one held.
    await page.locator(`[data-edit-plan="${String(planId)}"]`).click();
    await expect(panel.locator('[data-plan-replace-hint]')).toHaveText(
      ar('m18cBcpReplaceHint'),
    );
    await panel.locator('[data-side-panel-close]').click();
    await expect(panel).toBeHidden();
    await atBothWidths(page, '8a-plan-with-document');

    // Left and come back to: it is on the row, and what opens is the file that was uploaded.
    await page.reload();
    await settleLive(page);
    await expect(open).toBeVisible({ timeout: 30_000 });
    const file = await saved(page, open);
    expect(file.name).toBe(name);
    expect(file.bytes.equals(A_PDF.buffer)).toBe(true);
  });

  test('8b — a licence renewal filing noted without its proof takes one later: it is attached with its number, stays and opens after coming back, and a second one from a window left open is refused in words', async ({
    page,
    context,
  }) => {
    test.setTimeout(600_000);
    const firstName = `إثبات-تقديم-التجديد-${STAMP}.pdf`;
    const firstNumber = `وارد/${STAMP}`;
    const secondNumber = `وارد/${STAMP}/2`;

    // ARRANGE — an office registered now, whose administrator gives himself a role that holds
    // `license.manage`, through the routes the roles screen uses. Why not a demo office: the
    // header of this file.
    const office = await signInNewOfficeAdminLive(page);
    const api = await bearer(office.accessToken);
    try {
      const role = await ok<{ id: string }>(
        api.post('/rbac/roles', {
          data: {
            name: 'LICENCE_KEEPER',
            nameAr: 'مسؤول الترخيص',
            nameEn: 'Licence keeper',
            permissionCodes: ['license.manage'],
          },
        }),
        'POST /rbac/roles',
      );
      await ok(
        api.post(`/admin/users/${office.administratorUserId}/roles`, {
          data: { roleId: role.id },
        }),
        'POST /admin/users/:id/roles',
      );
    } finally {
      await api.dispose();
    }
    await page.reload();
    await settleLive(page);
    await throughTheRail(page, '/regulatory-compliance');

    // THE FILING IS NOTED WITHOUT A PROOF, on the screen: no date typed is today, no paper chosen.
    const filing = page.locator('[data-renewal-filing]');
    await expect(filing).toBeVisible({ timeout: 30_000 });
    await filing.locator('[data-renewal-file]').click();
    await expect(filing).toBeHidden({ timeout: 30_000 });

    // The filing has no proof, and the screen says so with the way to attach one — once.
    const later = page.locator('[data-renewal-proof-later]');
    await expect(later).toContainText(ar('m18cRenewalProofLaterIntro'));
    await expectAbsentWithin(page.locator('main').first(), (main) =>
      main.locator('[data-renewal-proof-held]'),
    );
    const attach = later.locator('[data-renewal-proof-attach]');

    // A SECOND WINDOW of the same person, left open on the same state.
    const stale = await context.newPage();
    await stale.goto('/regulatory-compliance');
    await settleLive(stale);
    const staleLater = stale.locator('[data-renewal-proof-later]');
    await expect(staleLater).toBeVisible({ timeout: 30_000 });

    // THE PROOF IS ATTACHED: the paper alone is refused with its number named; then both go.
    await choosePaper(later, 'license-renewal-proof-later-paper', firstName);
    const itsNumber = later.locator('[data-renewal-proof-later-reference]');
    await attach.click();
    await expect(itsNumber).toHaveAttribute('aria-invalid', 'true');
    await expect(itsNumber).toBeFocused();
    await itsNumber.fill(firstNumber);
    await atBothWidths(page, '8b-proof-to-attach');
    await attach.click();
    await expect(later).toBeHidden({ timeout: 30_000 });
    const held = page.locator('[data-renewal-proof-held]');
    const number = page.locator('[data-renewal-proof-reference]');
    await expect(held).toContainText(ar('m18cRenewalProofHeld'));
    await expect(number).toHaveText(firstNumber);
    // A refused act would have said so here; an accepted one says nothing.
    await expectAbsentWithin(page.locator('main').first(), (main) =>
      main.locator('[data-regulatory-act-error]'),
    );

    // Left and come back to: it stays, and what opens is the paper that was uploaded.
    await page.reload();
    await settleLive(page);
    await expect(number).toHaveText(firstNumber, { timeout: 30_000 });
    const file = await saved(
      page,
      page.getByTestId('license-renewal-proof-open'),
    );
    expect(file.name).toBe(firstName);
    expect(file.bytes.equals(A_PDF.buffer)).toBe(true);
    await atBothWidths(page, '8b-proof-held');

    // A SECOND PROOF, from the window that still offers the act: refused in words, where the act
    // was pressed, and what was typed is kept.
    await choosePaper(
      staleLater,
      'license-renewal-proof-later-paper',
      `إثبات-ثانٍ-${STAMP}.pdf`,
    );
    const staleNumber = staleLater.locator(
      '[data-renewal-proof-later-reference]',
    );
    await staleNumber.fill(secondNumber);
    await staleLater.locator('[data-renewal-proof-attach]').click();
    await expect(stale.locator('[data-regulatory-act-error]')).toContainText(
      ar('drBrokerRenewalProofAlreadyHeld'),
      { timeout: 30_000 },
    );
    await expect(staleNumber).toHaveValue(secondNumber);

    // And the first proof is the one the office holds: read again in that same window.
    await stale.reload();
    await settleLive(stale);
    await expect(stale.locator('[data-renewal-proof-reference]')).toHaveText(
      firstNumber,
      { timeout: 30_000 },
    );
    await expectAbsentWithin(stale.locator('main').first(), (main) =>
      main.locator('[data-renewal-proof-later]'),
    );
    await stale.close();
  });
});
