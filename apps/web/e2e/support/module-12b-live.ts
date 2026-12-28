import { expect, type Locator, type Page } from '@playwright/test';
import type { LiveActor } from './live';
import { settleLive } from './live';
import { openDropdown } from './pick';
import { A_PDF, apiFor, fillDate, getJson } from './broker-relations-live';

/**
 * MODULE 12 — what the live acts of the training register, the Central Bank correspondence and
 * the next-day report share. Used by the acts and by the pictures.
 *
 * ⛔ Nothing here intercepts a request. Every figure is read from the api's own answer.
 */

export interface LiveTrainingCourse {
  id: string;
  employeeId: string;
  kind: string;
  title: string;
  hours: string | null;
  hasCertificate: boolean;
  withdrawn: { reason: string } | null;
}

export interface LiveTrainingPerson {
  employeeId: string;
  fullName: string;
  asked: boolean;
  standing: { required: number; done: number; left: number } | null;
  courses: LiveTrainingCourse[];
}

export interface LiveTrainingRegister {
  year: number;
  /** Today in Jordan, as the api counts it. */
  today: string;
  figure: { value: number; article: string | null } | null;
  people: LiveTrainingPerson[];
}

export async function trainingRegister(
  actor: LiveActor,
  year?: number,
): Promise<LiveTrainingRegister> {
  const answer = await getJson<LiveTrainingRegister>(
    actor,
    year === undefined ? '/training' : `/training?year=${year}`,
  );
  expect(answer.status, 'GET /training').toBe(200);
  return answer.body;
}

/**
 * A day a course may have ended on: the day before the api's own today, so the browser's clock
 * and Jordan's cannot disagree about «not in the future» — unless that is last year, in which
 * case the course would be counted in another year, and today itself is used.
 *
 * ⚠️ Built from the api's DATE, never from «today at HH:MM».
 */
export function aDayTheCourseEnded(register: LiveTrainingRegister): string {
  const before = new Date(`${register.today}T00:00:00Z`);
  before.setUTCDate(before.getUTCDate() - 1);
  const iso = before.toISOString().slice(0, 10);
  return iso.startsWith(`${register.year}-`) ? iso : register.today;
}

/**
 * Reaches a screen the way a person does: the rail's group is opened and the door is clicked.
 * Call it on the home page, right after signing in.
 */
export async function openFromMenu(page: Page, href: string): Promise<void> {
  const rail = page.locator('[data-app-rail]');
  await expect(rail).toBeVisible({ timeout: 20_000 });
  const door = rail.locator(`a[href="${href}"]`).first();
  await expect(door, `the menu has no door to ${href}`).toHaveCount(1);
  if (!(await door.isVisible())) {
    await rail
      .locator('[data-nav-group]')
      .filter({ has: page.locator(`a[href="${href}"]`) })
      .locator('[data-nav-group-toggle]')
      .click();
  }
  await expect(door, `opening the group did not show ${href}`).toBeVisible();
  await door.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await settleLive(page);
}

export interface CourseToRecord {
  employeeId: string;
  fullName: string;
  kind: 'PROFESSIONAL' | 'AML' | 'SECURITY_AWARENESS';
  title: string;
  hours: string;
  endsOn: string;
  withCertificate: boolean;
}

/** Fills the record panel, which must be open, and saves it. Returns when the panel has closed. */
export async function recordCourseInPanel(
  page: Page,
  panel: Locator,
  course: CourseToRecord,
): Promise<void> {
  const people = panel.getByTestId('training-field-person');
  await openDropdown(people);
  await people.locator('[data-pick-search]').fill(course.fullName);
  await people.locator(`[data-pick-option="${course.employeeId}"]`).click();
  await panel.getByTestId('training-field-kind').selectOption(course.kind);
  await panel.getByTestId('training-field-title').fill(course.title);
  await panel
    .getByTestId('training-field-provider')
    .fill('جهة تدريب تجريبية (وهمية)');
  await fillDate(panel, 'training-field-endsOn', course.endsOn);
  await panel.getByTestId('training-field-hours').fill(course.hours);
  await panel
    .getByTestId('training-field-content')
    .fill('محتوى تجريبي يصف محاور الدورة.');
  if (course.withCertificate) {
    await panel.getByTestId('training-field-file').setInputFiles(A_PDF);
  }
  await panel.getByTestId('training-save').click();
  await expect(page.getByTestId('training-message')).toBeVisible({
    timeout: 30_000,
  });
  await expect(panel).toBeHidden();
}

/**
 * A person of the register who has a course that was not withdrawn — for a picture of the
 * person's panel. Where the register holds none (the demo seed records its courses as an actor
 * who may be refused), one clearly fictional course is recorded through the api as the manager,
 * who holds `training.record`.
 */
export async function aPersonWithACourse(): Promise<LiveTrainingPerson> {
  const register = await trainingRegister('manager');
  const has = (person: LiveTrainingPerson) =>
    person.courses.some((course) => course.withdrawn === null);
  const found = register.people.find(has);
  if (found) return found;
  const person = register.people.find((p) => p.asked) ?? register.people[0];
  expect(person, 'the training register lists nobody').toBeTruthy();
  const api = await apiFor('manager');
  try {
    const res = await api.post('/training/courses', {
      multipart: {
        employeeId: person.employeeId,
        kind: 'PROFESSIONAL',
        title: 'دورة تجريبية للصورة (وهمية)',
        provider: 'جهة تدريب تجريبية (وهمية)',
        endsOn: aDayTheCourseEnded(register),
        hours: '2',
        content: 'محتوى تجريبي يصف محاور الدورة.',
        file: A_PDF,
      },
    });
    expect(res.status(), 'POST /training/courses').toBeLessThan(300);
  } finally {
    await api.dispose();
  }
  const again = (await trainingRegister('manager')).people.find(
    (p) => p.employeeId === person.employeeId,
  );
  expect(again && has(again), 'the recorded course is not on the register').toBe(
    true,
  );
  return again as LiveTrainingPerson;
}
