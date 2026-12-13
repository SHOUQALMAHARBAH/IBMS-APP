import type { CSSProperties } from 'react';

/*
 * `/settings/security`'s own measures.
 *
 * ## 🔴 WHY THIS FILE EXISTS: «صفحة الامان صارت ع كبر الشاشة و انا ما بدي هيك»
 *
 * The owner's sentence, 13 December. And `docs/message-72-shots/baseline-settings-security.png`
 * is what she is describing: the MFA tab's whole content is the one line «الحالة: مُفعَّلة»,
 * stretched across about 1100px of page, with the next heading a screen away from it.
 *
 * ⚠️ AND THE PAGE FRAME WAS NOT THE PROBLEM, which is worth stating because it was the obvious
 * place to look. `--content-max` is `78rem`, exactly what `docs/design-system/templates/Settings.dc.html`
 * specifies, and every other screen uses it. What was wrong is that four of this screen's seven
 * tabs are PERSONAL FORMS — pair an authenticator, change my password, my trusted devices, my
 * session — and a form laid out at table width is a form whose label is a hand-span from its box.
 *
 * ## ⛔ AND IT IS NOT THE OLD `maxWidth: '32rem'` ON `<main>` COMING BACK
 *
 * That is what this screen used to have, and message 70 removed it for a good reason: it put the
 * WHOLE page in a narrow centred strip while every other screen in the product was full width, so
 * the screen agreed with nothing. The difference now is that the measure is on the FORM PANES and
 * not on the page: the three office-wide tabs hold TABLES — the key inventory, the disclosure
 * register — and a table squeezed into a form column is the same defect facing the other way.
 *
 * ⚠️ So the rule is per PANE and stated once here rather than per block, which is the
 * private-`Stat` lesson this product closed over six screens: a measure declared at each site is
 * six measures free to disagree the day one of them is retuned.
 */

/**
 * A pane that is a FORM or a short list about the reader themselves.
 *
 * 36rem is the width the password form's own fields want; it is not a token because it is not a
 * product-wide decision — it is this screen's answer to "how wide is a column of labelled boxes",
 * and `check:design-tokens` governs the palette and the scale rather than one screen's measure.
 */
export const securityFormPaneStyle: CSSProperties = {
  maxWidth: '36rem',
};
