'use client';

import { AccessAdministration } from '../../../../components/admin/AccessAdministration';

/*
 * «المستخدمون والأدوار» — owner message 70 §5: «merge users + roles + duty segregation on ONE
 * page». All three paths render the same screen; this one opens on its own panel.
 *
 * ⛔ THE ROUTE STAYS RATHER THAN REDIRECTING, and the reason is the nav. The three panels have
 * three different audiences, so a single href would either hide the page from two of the three
 * groups or highlight the wrong nav item for all of them. ⚠️ And every inbound link and every
 * spec `goto` keeps working, which is what makes the merge a layout change rather than a
 * rename.
 */
export default function Page() {
  return <AccessAdministration initialTab="users" />;
}
