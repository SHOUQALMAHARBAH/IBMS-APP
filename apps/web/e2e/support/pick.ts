import { expect, type Locator } from '@playwright/test';

/**
 * Open a drop-down the way a person does — press the closed box — and answer the open list. `box`
 * is the drop-down itself or anything that holds exactly one.
 */
export async function openDropdown(box: Locator): Promise<Locator> {
  const list = box.locator('[data-dropdown-panel]');
  if (!(await list.isVisible())) {
    await box.locator('[data-dropdown-face], [data-pick-open]').click();
  }
  await expect(list).toBeVisible();
  return list;
}

/** Type a name in the box, which is the search box while its list is open, and press the first row. */
export async function pickByName(box: Locator, name: string): Promise<void> {
  const list = await openDropdown(box);
  await box.locator('[data-pick-search]').fill(name);
  await list.locator('[data-pick-option]').first().click();
}
