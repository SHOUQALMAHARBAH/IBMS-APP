import type { Locator, Page } from '@playwright/test';
import { translate } from '../../lib/i18n/translations';

const word = (key: 'authPasswordLabel' | 'authMfaCodeLabel') =>
  translate('AR', key);

/** The shell's own panel that asks for the password again (`StepUpHost`). */
export function identityPanel(page: Page): Locator {
  return page.locator('[data-identity="step-up"]');
}

export function pressConfirmIdentity(page: Page): Promise<void> {
  return identityPanel(page)
    .getByRole('button', { name: translate('AR', 'roleStepUpConfirm') })
    .click();
}

export async function proveIdentity(
  page: Page,
  proof: { password: string; code: string },
): Promise<void> {
  const panel = identityPanel(page);
  await panel.getByLabel(word('authPasswordLabel')).fill(proof.password);
  await panel.getByLabel(word('authMfaCodeLabel')).fill(proof.code);
  await pressConfirmIdentity(page);
}
