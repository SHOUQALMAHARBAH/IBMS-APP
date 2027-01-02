'use client';

import { announceReturn } from '../../lib/navigation/kept-on-return';
import { usePathname } from 'next/navigation';
import { useLanguage } from '../../lib/i18n/language-context';
import { useAuth } from '../../lib/auth/auth-context';
import { canReach, DESTINATION_GROUPS, HOME } from './destinations';
import Link from 'next/link';
import { Ltr } from '../ui/Ltr';
import { crumbCurrentStyle, crumbLinkStyle, crumbStyle } from './app.styles';
import { useRecordTrail, type RecordCrumb } from './record-trail';

/*
 * WHERE YOU ARE — the group, then the screen.
 *
 * The approved reference screen's top bar reads «الالتزام والمخاطر ⟵ الحوادث», and that answers
 * §4(c)'s test directly: *can a person tell, without reading everything, where they are?* The rail
 * answers it too, by highlighting the active item — but the rail scrolls, and on a long nav a
 * reader three screens into Compliance may have the active item off-view.
 *
 * DERIVED FROM THE DESTINATION CATALOGUE, NEVER A PER-SCREEN PROP. A `<Breadcrumb group="…" />`
 * on each of 106 screens would be 106 strings free to disagree with the nav, and the first one to
 * drift would be a screen telling a reader it lives somewhere it does not. `destinations.ts` is
 * already the single home for "which group is this screen in" (its own header: *do not write a
 * second list*), so this reads it.
 *
 * THE LONGEST MATCHING HREF WINS, the same rule the rail's own active-item computation uses — and
 * for the same reason: `/customers/kyc-queue` must resolve to the KYC queue and not to Customers.
 * It is NOT computed over the permitted set, deliberately: the rail filters by `canReach` because
 * it OFFERS routes, while this only NAMES the screen the reader is already on, and a reader who
 * reached a screen can be told what it is called. Filtering here would leave a blank bar on any
 * screen reachable by a route the nav does not list — a detail page, for instance.
 *
 * It renders NOTHING on the home screen and nothing on a screen the catalogue does not list: a
 * breadcrumb that says "/" is noise, and inventing a label for an unlisted route is the thing that
 * makes a derived crumb start lying.
 */
export function Breadcrumb() {
  const pathname = usePathname();
  const { t } = useLanguage();
  const trail = useRecordTrail();
  const { user } = useAuth();

  if (!pathname || pathname === HOME.href) return null;

  const candidates = DESTINATION_GROUPS.flatMap((group) =>
    group.items.map((item) => ({ group, item })),
  )
    .filter(
      ({ item }) => pathname === item.href || pathname.startsWith(`${item.href}/`),
    )
    .sort((a, b) => b.item.href.length - a.item.href.length);

  const best = candidates[0];
  if (!best) return null;

  /*
   * ── owner message 66 §6: THE RECORD TRAIL, when the screen published one ───────────────────
   *
   * «العملاء › شركة النور › فرصة ٢٣ › طلب العروض». The catalogue can name the GROUP and the
   * SCREEN; only the screen itself knows the records, so a record screen publishes them through
   * `usePublishRecordTrail` and this renders them AFTER the group.
   *
   * ⛔ IT REPLACES THE SCREEN CRUMB RATHER THAN FOLLOWING IT. On `/rfqs/abc` the screen crumb is
   * «طلبات العروض» and the trail already ends «طلب العروض» — keeping both would print the same
   * place twice, which is decision 153 ruling 1's defect in a bar two hundred pixels wide.
   *
   * ⚠️ AND A CRUMB WITH NO `href` IS PLAIN TEXT (182 ruling 6). The LAST crumb never has one: it
   * is the page the reader is on, and a link to here is a link to nowhere.
   */
  const crumbs =
    trail.length > 0
      ? trail
      : [{ label: t(best.item.labelKey) } as RecordCrumb];
  /* A record that published no trail still names its list, and the name leads back to it, for
     whoever may open it. */
  const listAbove =
    trail.length === 0 &&
    pathname !== best.item.href &&
    !!user &&
    canReach(user, best.item)
      ? best.item.href
      : null;

  return (
    <span style={crumbStyle} data-breadcrumb data-breadcrumb-depth={String(crumbs.length)}>
      {t(best.group.labelKey)}
      {crumbs.map((crumb, i) => (
        <span key={`${crumb.label}-${String(i)}`}>
          {/* A plain separator rather than a chevron: the browser mirrors nothing here, and a
              directional glyph would point the wrong way in one of the two languages. */}
          {' · '}
          {(crumb.href && i < crumbs.length - 1) || listAbove ? (
            <Link
              href={listAbove ?? crumb.href ?? ''}
              style={crumbLinkStyle}
              data-breadcrumb-link={crumb.label}
              onClick={() => announceReturn(listAbove ?? crumb.href ?? '')}
            >
              {crumb.ltr ? <Ltr>{crumb.label}</Ltr> : <bdi>{crumb.label}</bdi>}
            </Link>
          ) : (
            <span
              style={i === crumbs.length - 1 ? crumbCurrentStyle : undefined}
              data-breadcrumb-text={crumb.label}
            >
              {crumb.ltr ? <Ltr>{crumb.label}</Ltr> : <bdi>{crumb.label}</bdi>}
            </span>
          )}
        </span>
      ))}
    </span>
  );
}
