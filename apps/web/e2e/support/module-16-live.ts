import { expect, type Locator, type Page } from '@playwright/test';
import { apiFor, getJson } from './broker-relations-live';
import { dateBox } from './claims-live';
import { settleLive, type LiveActor } from './live';

/*
 * MODULE 16 — what the live acts share. ⛔ Nothing here intercepts a request: the api is asked
 * directly only to FIND a demo row, to prove what a route answers, or to take down a vacancy an
 * act opened — an open one without a matching substitute asks a declaration of every later act
 * in the office.
 */

const DAY_MS = 86_400_000;

/** A day counted from today in Jordan: after midnight there the UTC date is still yesterday. */
export function officeDay(offset = 0): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman' }).format(
    new Date(Date.now() + offset * DAY_MS),
  );
}

/** Reach a screen through the menu, the way a person does — its group is folded until opened. */
export async function throughTheRail(page: Page, href: string): Promise<void> {
  const rail = page.locator('[data-app-rail]');
  const door = rail.locator(`a[href="${href}"]`).first();
  await expect(door, `no door to ${href} in the menu`).toHaveCount(1);
  if (!(await door.isVisible())) {
    await rail
      .locator('[data-nav-group]')
      .filter({ has: page.locator(`a[href="${href}"]`) })
      .locator('[data-nav-group-toggle]')
      .click();
  }
  await expect(door).toBeVisible();
  await door.click();
  await settleLive(page);
}

export async function fillDay(
  scope: Page | Locator,
  testId: string,
  day: string,
): Promise<void> {
  const box = dateBox(scope, testId);
  await box.fill(day);
  await box.blur();
}

/** `std:<id>` or `off:<id>`, as the api names a line of the office's licence. */
export interface LiveLine {
  lineKey: string;
  nameAr: string;
  category: string;
}

export interface LiveVacancy {
  id: string;
  post: string;
  vacantSince: string;
  reason: string;
  filled: unknown;
  covers: boolean | null;
  lines: LiveLine[];
  substitute: { id: string; fullName: string; since: string | null } | null;
}

export interface LiveOfficeStaff {
  lines: LiveLine[];
  people: {
    id: string;
    fullName: string;
    position: string | null;
    capacity: string | null;
    approvalStatus: string | null;
    lineKeys: string[];
  }[];
  vacancies: LiveVacancy[];
}

export async function officeStaff(
  actor: LiveActor = 'manager',
): Promise<LiveOfficeStaff> {
  type OnTheWire = Omit<LiveLine, 'lineKey'> & { key: string };
  const named = (lines: OnTheWire[]): LiveLine[] =>
    lines.map(({ key, ...line }) => ({ lineKey: key, ...line }));
  const { status, body } = await getJson<
    Omit<LiveOfficeStaff, 'lines' | 'vacancies'> & {
      lines: OnTheWire[];
      vacancies: (Omit<LiveVacancy, 'lines'> & { lines: OnTheWire[] })[];
    }
  >(actor, '/office-staff');
  expect(status, 'GET /office-staff').toBe(200);
  return {
    ...body,
    lines: named(body.lines),
    vacancies: body.vacancies.map((v) => ({ ...v, lines: named(v.lines) })),
  };
}

/** Takes down every vacancy these acts opened: found by the words they were given. */
export async function withdrawVacanciesMarked(mark: string): Promise<void> {
  const open = (await officeStaff()).vacancies.filter(
    (v) => v.reason.includes(mark) && !v.filled,
  );
  const api = await apiFor('manager');
  try {
    for (const v of open) {
      const res = await api.post(`/office-vacancies/${v.id}/withdrawal`, {
        data: { reason: 'انتهى مشي المديول، ولا مركز شاغراً في الحقيقة.' },
      });
      expect(res.status(), 'the vacancy these acts opened is taken down').toBe(
        201,
      );
    }
  } finally {
    await api.dispose();
  }
}
