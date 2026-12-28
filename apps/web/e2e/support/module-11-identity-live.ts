import type { Locator, Page } from '@playwright/test';
import {
  ensureEnrolled,
  nextUnspentCode,
  passwordFor,
  type LiveActor,
} from './live';
import { identityPanel, proveIdentity } from './module-11-identity';

/**
 * The proof given at sign-in runs out after a while, so an act behind it may be asked again in the
 * middle of a walk. He answers when he is asked, and the act that was pressed goes on by itself.
 */
export async function answerIdentityIfAsked(
  page: Page,
  actor: LiveActor,
  done: Locator,
): Promise<void> {
  const panel = identityPanel(page);
  await panel.or(done).first().waitFor({ timeout: 60_000 });
  if (!(await panel.isVisible())) return;
  await proveIdentity(page, {
    password: await passwordFor(actor),
    code: await nextUnspentCode(actor, await ensureEnrolled(actor)),
  });
}
