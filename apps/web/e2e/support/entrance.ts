import type { Page } from '@playwright/test';

/*
 * WAIT FOR THE SIGN-IN SCREEN'S STAGGERED ENTRANCE TO FINISH BEFORE MEASURING IT.
 *
 * 🔴 WHY IT EXISTS, AND IT IS A FAILURE WORTH KEEPING. Message 70 §2 gave `/login` the entrance
 * `docs/design-system/templates/Login.dc.html` specifies: `.ws-rise`, which starts at
 * `opacity: 0` with `animation-fill-mode: both`, so each block is held INVISIBLE for its own delay
 * — 300ms, 420ms, 520ms, 620ms, 720ms. An axe run immediately after `goto` then reported **58**
 * serious `color-contrast` violations on a correct screen: at zero opacity the foreground
 * composites to the background exactly, so the measured ratio is 1:1.
 *
 * ⟶ That is a TRANSIENT state and accessibility is assessed on the resting one.
 *
 * ⛔ AND THE ANSWER IS NOT TO DROP THE FILL MODE. Without `both` the element is fully visible
 * during its delay and then JUMPS to the start of the keyframe — worse than the fade it replaces,
 * and `ws-delay-in`'s own header in `globals.css` records that exact cost one component over.
 *
 * ⚠️ AND IT IS SHARED RATHER THAN LOCAL TO ONE SPEC, because `/signup` RESOLVES TO `/login` — its
 * own a11y test says so in its own comment — so the screen reaches a second spec under a name
 * that gives no hint of it. It passed alone and failed in a combined run, which is the shape of
 * every flake this suite has paid for.
 *
 * ⚠️ AND IT WAITS ON `ws-rise` BY NAME rather than on «every animation finished»: the brand
 * panel's two orbit rings are INFINITE, so `getAnimations().every(finished)` would never be true
 * and the caller would hang instead of failing.
 */
export async function waitForEntrance(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .filter(
        (a): a is CSSAnimation =>
          a instanceof CSSAnimation && a.animationName === 'ws-rise',
      )
      .every((a) => a.playState === 'finished'),
  );
}
