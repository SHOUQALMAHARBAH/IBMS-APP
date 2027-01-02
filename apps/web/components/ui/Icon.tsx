import type { CSSProperties, ReactNode } from 'react';

/*
 * THE ICON LANGUAGE, AND IT IS THE OWNER'S OWN.
 *
 * Her flyer uses line icons at ONE stroke weight with round caps and joins — matching the logo's
 * own round caps — in the brand blue, often inside a pale-blue circle. That is what this file
 * implements, and the approved reference pages implement it the same way: inline SVG, and
 * **no icon library** — no npm package, no CDN, no icon font. Three reasons, in order of weight:
 *
 *   * an icon font or a CDN is a network request on a screen that must render for a broker on a
 *     Jordanian office connection, and this app's CSP-free deployment story does not need another
 *     third-party origin;
 *   * a library ships hundreds of glyphs at whatever weights its own designer chose, so "one
 *     stroke weight" stops being enforceable the moment somebody imports a second one;
 *   * the paths below are the exact ones the owner looked at and approved.
 *
 * SO THE STROKE WEIGHT IS ENFORCED HERE, ONCE. Each entry in `PATHS` is geometry only — no
 * `stroke`, no `stroke-width`, no caps — and `Icon` supplies all of it. A path that carried its
 * own stroke-width would be a second answer to a question this file exists to answer once.
 *
 * AN ICON NEVER CARRIES MEANING ALONE. Every one of these is `aria-hidden` and sits beside its own
 * label; a control whose only content is an icon needs an `aria-label` on the CONTROL, not a
 * decorative title inside the glyph. That is not a preference — the frontend directive's §2 and
 * the accessibility suite both read the label, and a screen reader cannot read a path.
 *
 * Geometry is 24×24 with stroke 2, the proportion the reference pages use; `size` scales the
 * rendered box and leaves the stroke proportional, which is what keeps a 13px icon in a section
 * heading and a 17px icon in a summary tile looking like the same family.
 */

export type IconName = keyof typeof PATHS;

/**
 * Geometry only. Keep each entry to `d` attributes and primitive shapes, and keep the list
 * alphabetical so two people adding an icon in the same week collide in the diff rather than
 * silently shipping two spellings of the same glyph.
 */
const PATHS = {
  /** A statutory or regulatory deadline that has passed. */
  alert: (
    <>
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </>
  ),
  /** Ranked quantities — a report, a dashboard. */
  // The office's copy of its own data: what leaves the box is a copy, and the box stays.
  'box-out': (
    <>
      <path d="M4 11v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8" />
      <path d="M12 15V4" />
      <path d="M8 8l4-4 4 4" />
      <path d="M8 20v-3h8v3" />
    </>
  ),
  /** A closed register kept for its retention period. */
  archive: (
    <>
      <path d="M3 8h18v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <path d="M2 4h20v4H2z" />
      <path d="M10 12h4" />
    </>
  ),
  /** The office's own record books, side by side on a shelf (module 11). */
  'record-shelf': (
    <>
      <path d="M4 4h4v15H4z" />
      <path d="M8 6h4v13H8z" />
      <path d="m13.5 7.2 3.8-1 3.3 12.4-3.8 1z" />
      <path d="M2 21h20" />
    </>
  ),
  /** A customer who arrives from another broker or leaves to one — two arrows that pass. */
  arrivals: (
    <>
      <path d="M4 8h14" />
      <path d="m14 4 4 4-4 4" />
      <path d="M20 16H6" />
      <path d="m10 12-4 4 4 4" />
    </>
  ),
  /** A bank, and the accounts an office reconciles against one. */
  bank: (
    <>
      <path d="M12 3 3 8h18z" />
      <path d="M6 11v7" />
      <path d="M10 11v7" />
      <path d="M14 11v7" />
      <path d="M18 11v7" />
      <path d="M3 21h18" />
    </>
  ),
  bars: (
    <>
      <path d="M12 20V10" />
      <path d="M18 20V4" />
      <path d="M6 20v-4" />
    </>
  ),
  /** An office, a counterparty, a vendor. */
  /** Written guidance somebody reads rather than acts on. */
  book: (
    <>
      <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" />
      <path d="M4 19h15v2" />
    </>
  ),
  /** A piece of new business being worked. */
  briefcase: (
    <>
      <path d="M3 8h18v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <path d="M9 8V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v3" />
    </>
  ),
  building: (
    <>
      <rect x="4" y="2" width="16" height="20" rx="2" />
      <path d="M9 22v-4h6v4" />
      <path d="M8 6h.01M16 6h.01M8 10h.01M16 10h.01M8 14h.01M16 14h.01" />
    </>
  ),
  /** A date, a period, a calendar. */
  calendar: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M8 2v4M16 2v4M3 10h18" />
    </>
  ),
  /**
   * The working WEEK — a calendar with two of its columns struck out, which is what a weekly rest
   * day is. ⛔ Not `calendar`: row 5 of this message put 90 destinations on 90 distinct glyphs, and
   * a second destination sharing one would undo exactly that, in the commit after it landed.
   */
  'calendar-week': (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M8 2v4M16 2v4M3 10h18" />
      <path d="M15 13l4 5M19 13l-4 5" />
    </>
  ),
  /** Done, agreed, approved. */
  /** A way money arrives or leaves. */
  card: (
    <>
      <path d="M2 6h20v12H2z" />
      <path d="M2 10h20" />
      <path d="M6 15h4" />
    </>
  ),
  check: <path d="M20 6 9 17l-5-5" />,
  /** A review that has been worked through — KYC, a checklist. */
  checklist: (
    <>
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </>
  ),
  /** Disclosure, in the reading direction the browser decides. */
  chevron: <path d="m9 18 6-6-6-6" />,
  /** Elapsed time, an open clock, a pending state. */
  clock: (
    <>
      <path d="M12 8v5l3 2" />
      <circle cx="12" cy="12" r="9" />
    </>
  ),
  /** Money — a premium, a commission, a receipt. */
  coins: (
    <>
      <rect x="2" y="6" width="20" height="12" rx="2" />
      <circle cx="12" cy="12" r="2" />
      <path d="M6 12h.01M18 12h.01" />
    </>
  ),
  /** Export, or save a copy. */
  download: (
    <>
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </>
  ),
  /** A document, a record, a file. */
  /** A read somebody is accountable for having made. */
  eye: (
    <>
      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  file: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
    </>
  ),
  /** Something worth reading before acting — never a refusal. */
  /** Something raised for attention and still standing. */
  flag: (
    <>
      <path d="M5 21V4" />
      <path d="M5 4h12l-2 4 2 4H5" />
    </>
  ),
  /** A record's file, holding everything filed against it. */
  folder: (
    <>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </>
  ),
  /** The notification officer and his deputy — a person under a shield. */
  'officer-shield': (
    <>
      <path d="M12 2.5 5 5v5.5c0 4.6 2.9 8.7 7 10.5 4.1-1.8 7-5.9 7-10.5V5z" />
      <circle cx="12" cy="9.5" r="2" />
      <path d="M8.5 15.5a3.5 3.5 0 0 1 7 0" />
    </>
  ),
  /** The register of suspicion reports — a closed envelope with a mark that it needs a decision. */
  'sealed-report': (
    <>
      <path d="M3 7h13v11H3z" />
      <path d="m3 7 6.5 5.5L16 7" />
      <path d="M20 5v6" />
      <path d="M20 14.5v.01" />
    </>
  ),
  /** What goes out to the regulator each year — papers leaving a tray. */
  'outbox-stack': (
    <>
      <path d="M4 14h4l1.5 2.5h5L16 14h4v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" />
      <path d="M12 11V3" />
      <path d="m8.5 6.5 3.5-3.5 3.5 3.5" />
    </>
  ),
  /** A letter exchanged with the regulator — a sheet with a seal on it. */
  'letter-seal': (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M9 9h6M9 12.5h4" />
      <circle cx="15" cy="17" r="2" />
    </>
  ),
  /** One day's sheet — what was done yesterday. */
  'day-sheet': (
    <>
      <path d="M4 5h16v15H4z" />
      <path d="M8 3v4M16 3v4M4 10h16" />
      <path d="M8 14h3M8 17h6" />
    </>
  ),
  /** The office's job titles — a name plate on a desk. */
  'name-plate': (
    <>
      <path d="M3 7h18v8H3z" />
      <path d="M7 11h6M16 11h1" />
      <path d="M6 15l-2 4h16l-2-4" />
    </>
  ),
  /** The office's own forms — a sheet of boxes to fill. */
  'form-sheet': (
    <>
      <path d="M5 3h14v18H5z" />
      <path d="M8 7h3M8 12h3M8 17h3" />
      <path d="M13.5 5.5H17v3h-3.5zM13.5 10.5H17v3h-3.5zM13.5 15.5H17v3h-3.5z" />
    </>
  ),
  /** Training — a graduate's cap. */
  mortarboard: (
    <>
      <path d="m2 9 10-5 10 5-10 5z" />
      <path d="M6 11.5V16c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-4.5" />
      <path d="M22 9v6" />
    </>
  ),
  /** The office's posts: a chair at a desk, with nobody in it. */
  'empty-chair': (
    <>
      <path d="M8 3h8a1.5 1.5 0 0 1 1.5 1.7L16.8 12H7.2l-.7-7.3A1.5 1.5 0 0 1 8 3Z" />
      <path d="M5 15.5h14" />
      <path d="M12 15.5V19M8 21l4-2 4 2" />
    </>
  ),
  /** An official form that people sign row by row. */
  'signed-form': (
    <>
      <path d="M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" />
      <path d="M8 7h8" />
      <path d="M8 11h4" />
      <path d="M8 17.5c1.2-2.6 2.3-2.6 2.6-.6.2 1.3 1 1.3 1.8 0 .5 1 1.6 1 3.6.4" />
    </>
  ),
  /** Contracts served until they end, after the licence stops — time that is running out. */
  hourglass: (
    <>
      <path d="M6 3h12" />
      <path d="M6 21h12" />
      <path d="M7 3v3a5 5 0 0 0 10 0V3" />
      <path d="M7 21v-3a5 5 0 0 1 10 0v3" />
    </>
  ),
  /** The trust account: money kept for others. */
  safe: (
    <>
      <path d="M4 4h16v14H4z" />
      <path d="M6 18v2" />
      <path d="M18 18v2" />
      <path d="M12 8a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
      <path d="M12 5.5V8" />
      <path d="M12 14v2.5" />
    </>
  ),
  /** A cheque, with its line for the amount and its signature. */
  cheque: (
    <>
      <path d="M2 6h20v12H2z" />
      <path d="M5 10h8" />
      <path d="M5 14h4" />
      <path d="M14 15c1-2 2-2 2.5-.5S18 16 19.5 13.5" />
    </>
  ),
  /** A date that passed with nothing paid. */
  'calendar-x': (
    <>
      <path d="M4 5h16v16H4z" />
      <path d="M8 3v4" />
      <path d="M16 3v4" />
      <path d="M4 10h16" />
      <path d="m10 13 4 4" />
      <path d="m14 13-4 4" />
    </>
  ),
  /** Money that goes back to a customer. */
  'cash-back': (
    <>
      <path d="M9 5 5 9l4 4" />
      <path d="M5 9h9a5 5 0 0 1 0 10H8" />
      <path d="M12 14h.01" />
    </>
  ),
  /** The means of payment an office uses. */
  'card-settings': (
    <>
      <path d="M2 5h20v8" />
      <path d="M2 5v13h10" />
      <path d="M2 9h20" />
      <path d="M18 16v6" />
      <path d="M15 19h6" />
    </>
  ),
  /** A queue somebody works through. */
  inbox: (
    <>
      <path d="M5 4h14l3 8v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z" />
      <path d="M2 12h5l2 3h6l2-3h5" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 16v-4M12 8h.01" />
    </>
  ),
  /** The layout of a screen itself. */
  /** A credential, or the material that protects one. */
  key: (
    <>
      <circle cx="7" cy="15" r="4" />
      <path d="M10 12 20 2" />
      <path d="M17 5l2 2" />
      <path d="M14 8l2 2" />
    </>
  ),
  layout: (
    <>
      <path d="M3 3h18v18H3z" />
      <path d="M3 9h18M9 21V9" />
    </>
  ),
  /** Privacy, a consent record, something withheld. */
  /** Two records joined, or a party joined to the office. */
  link: (
    <>
      <path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" />
      <path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" />
    </>
  ),
  lock: (
    <>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </>
  ),
  /** Correspondence. */
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </>
  ),
  /**
   * ONE CHANNEL REACHING SEVERAL COUNTERPARTIES — a hub with three spokes.
   *
   * It is the BRAND'S OWN MARK rather than a shape chosen here: the logo is a node joined to three
   * points, and both flyers draw this same figure beside *«قناة موحّدة مع شركات التأمين»* / *One
   * channel to every insurer*. Using anything else beside that line would put a second visual
   * vocabulary next to the one on the panel above it.
   */
  /** Something the office SENDS, rather than records. */
  megaphone: (
    <>
      <path d="M3 11v2a1 1 0 0 0 1 1h3l9 5V5L7 10H4a1 1 0 0 0-1 1z" />
      <path d="M19 9a3 3 0 0 1 0 6" />
    </>
  ),
  /** Three lines — the phone's «menu» button in the rail's head. */
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  network: (
    <>
      <circle cx="12" cy="7" r="2.5" />
      <circle cx="5.5" cy="17.5" r="2.5" />
      <circle cx="18.5" cy="17.5" r="2.5" />
      <path d="M10.4 9 7.1 15.4M13.6 9l3.3 6.4M8 17.5h8" />
    </>
  ),
  /** Add the one thing this screen is for. */
  /** Two brokers on one piece of business — two rings that overlap. */
  partners: (
    <>
      <circle cx="9" cy="12" r="5" />
      <circle cx="15" cy="12" r="5" />
    </>
  ),
  /** One coin cut in two: a commission shared with another broker. */
  'coin-split': (
    <>
      <path d="M10 5a7 7 0 0 0 0 14z" />
      <path d="M14 5a7 7 0 0 1 0 14z" />
      <path d="M12 2v20" />
    </>
  ),
  /** A book broken into its parts. */
  pie: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3v9h9" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  /** Search, or look one record up. */
  /** Something that comes round again on a cycle. */
  refresh: (
    <>
      <path d="M21 12a9 9 0 1 1-3-6.7" />
      <path d="M21 4v5h-5" />
    </>
  ),
  /** A legal or regulatory obligation the office is held to. */
  scale: (
    <>
      <path d="M12 3v18" />
      <path d="M5 21h14" />
      <path d="M3 8h18" />
      <path d="M6 8 3 14h6z" />
      <path d="M18 8l-3 6h6z" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.3-4.3" />
    </>
  ),
  /** Configuration — the levers an administrator sets. */
  settings: (
    <>
      <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3" />
      <path d="M1 14h6M9 8h6M17 16h6" />
    </>
  ),
  /** Cover, protection, a claim. */
  shield: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
  /** Performance over time. */
  /** A figure somebody is measured against. */
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  'transfer-out': (
    <>
      <path d="M3 6h13" />
      <path d="M13 3l3 3-3 3" />
      <path d="M21 11v8H3v-8" />
      <path d="M7 15h4" />
    </>
  ),
  trend: (
    <>
      <path d="m22 7-8.5 8.5-5-5L2 17" />
      <path d="M16 7h6v6" />
    </>
  ),
  /** A person, or the people in an office. */
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    </>
  ),

  /* ── MESSAGE 73 ROW 5 — A DISTINCT GLYPH FOR EVERY DESTINATION IN THE COLLAPSED RAIL. ──
   *
   * §0d: «one icon used for three destinations in the collapsed rail». MEASURED: 90
   * destinations on 34 glyphs, 70 of them sharing. In the OPEN rail that costs nothing —
   * the word is beside the icon — and the collapsed rail is icons ALONE, so a shared glyph
   * makes two destinations literally indistinguishable.
   *
   * ⚠️ These are geometry only, like every entry above: `Icon` supplies the stroke, its
   * width and its caps, which is what keeps one weight enforceable across the whole set.
   */
  /** The two sides of an entry: a T account (module 14). */
  'two-sides': (
    <>
      <path d="M3 5h18" />
      <path d="M12 5v15" />
      <path d="M5 9h4M5 13h4M15 9h4M15 13h2" />
    </>
  ),
  /** Accounts standing under the one that gathers them (module 14). */
  'account-tree': (
    <>
      <rect x="9" y="3" width="6" height="4" rx="1" />
      <path d="M12 7v4M5 15v-4h14v4M12 11v4" />
      <path d="M3 15h4v5H3zM10 15h4v5h-4zM17 15h4v5h-4z" />
    </>
  ),
  /** A sheet that is added up (module 14). */
  'sum-sheet': (
    <>
      <rect x="4" y="2" width="16" height="20" rx="2" />
      <path d="M15 7H9l4 5-4 5h6" />
    </>
  ),
  'alert-chart': (
    <>
      <path d="M12 3 3 19h18L12 3z" />
      <path d="M8 19l2-4 2 2 2-5" />
    </>
  ),
  at: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" />
    </>
  ),
  'badge-person': (
    <>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <circle cx="12" cy="10" r="3" />
      <path d="M7 18a5 5 0 0 1 10 0" />
    </>
  ),
  'balance-note': (
    <>
      <path d="M12 4v16" />
      <path d="M6 8h12" />
      <path d="M6 8 3 14h6L6 8z" />
      <path d="M18 8l-3 6h6l-3-6z" />
      <path d="M9 20h6" />
    </>
  ),
  'building-star': (
    <>
      <path d="M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16" />
      <path d="M8 8h3" />
      <path d="M8 12h3" />
      <path d="M2 21h20" />
      <path d="M19 10l1 2 2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2L17 12.3l2-.3z" />
    </>
  ),
  /** A formal application sent to a company and awaiting its answer. */
  /* MODULE 19 — the insurer's portal. `gate-in` is a request ARRIVING at the company (a tray with
     an arrow coming down into it); `gate-reply` is something COMING BACK to the office (an
     envelope with a return arrow). Two glyphs because the collapsed rail is icons alone. */
  'gate-in': (
    <>
      <path d="M12 3v9" />
      <path d="m8 9 4 4 4-4" />
      <path d="M3 14h5l2 3h4l2-3h5v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </>
  ),
  'gate-reply': (
    <>
      <path d="M21 11V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h7" />
      <path d="m3 7 9 6 9-6" />
      <path d="M22 17h-6" />
      <path d="m18 14-3 3 3 3" />
    </>
  ),
  'application-sent': (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4" />
      <path d="M14 3v5h5" />
      <path d="M19 8v3" />
      <path d="M14 18h7" />
      <path d="m18 15 3 3-3 3" />
    </>
  ),
  certificate: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M7 8h6" />
      <path d="M7 12h4" />
      <circle cx="17" cy="17" r="3" />
      <path d="M15.2 19.4 14.5 23l2.5-1.3 2.5 1.3-.7-3.6" />
    </>
  ),
  'chart-bars': (
    <>
      <path d="M4 20h16" />
      <rect x="5" y="11" width="4" height="7" />
      <rect x="11" y="6" width="4" height="12" />
      <rect x="17" y="14" width="3" height="4" />
    </>
  ),
  'clipboard-check': (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4V3h6v1" />
      <path d="M9 13l2 2 4-4" />
    </>
  ),
  'coin-chart': (
    <>
      <circle cx="9" cy="9" r="6" />
      <path d="M9 6v6" />
      <path d="M7.5 7.5h3" />
      <path d="M14 21v-5" />
      <path d="M18 21v-9" />
      <path d="M22 21H13" />
    </>
  ),
  'coin-up': (
    <>
      <circle cx="12" cy="14" r="7" />
      <path d="M12 11v6" />
      <path d="M10 12.5h4" />
      <path d="M9 5l3-3 3 3" />
      <path d="M12 2v5" />
    </>
  ),
  crown: (
    <>
      <path d="M3 18h18" />
      <path d="M3 18 5 7l5 5 2-7 2 7 5-5 2 11" />
      <circle cx="12" cy="21" r="0.5" />
    </>
  ),
  /** Data leaving the office for a named recipient — the transfer register. */
  'data-out': (
    <>
      <path d="M4 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3z" />
      <path d="M4 6v6c0 1.7 3.1 3 7 3" />
      <path d="M4 12v6c0 1.7 3.1 3 7 3" />
      <path d="M14 18h7" />
      <path d="m18 15 3 3-3 3" />
    </>
  ),
  database: (
    <>
      <ellipse cx="12" cy="6" rx="8" ry="3" />
      <path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6" />
      <path d="M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
    </>
  ),
  drawers: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="1.5" />
      <path d="M5 9h14M5 15h14" />
      <path d="M10.5 6h3M10.5 12h3M10.5 18h3" />
    </>
  ),
  desk: (
    <>
      <path d="M3 11h18" />
      <path d="M5 11V7a2 2 0 0 1 2-2h4v6" />
      <path d="M5 11v9" />
      <path d="M19 11v9" />
      <path d="M14 8h5" />
      <path d="M14 11V8" />
    </>
  ),
  directory: (
    <>
      <path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2V4z" />
      <path d="M9 8h6" />
      <path d="M9 12h6" />
      <path d="M19 20H7" />
      <path d="M21 7v4" />
    </>
  ),
  export: (
    <>
      <path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
      <path d="M12 3v12" />
      <path d="M8 7l4-4 4 4" />
    </>
  ),
  'eye-person': (
    <>
      <circle cx="9" cy="7" r="3.5" />
      <path d="M2 20v-1.5a5 5 0 0 1 8.5-3.5" />
      <path d="M13 17.5c1.4-2.3 3.1-3.5 4.5-3.5s3.1 1.2 4.5 3.5c-1.4 2.3-3.1 3.5-4.5 3.5s-3.1-1.2-4.5-3.5z" />
      <circle cx="17.5" cy="17.5" r="1" />
    </>
  ),
  'file-chart': (
    <>
      <path d="M6 2h8l5 5v15H6z" />
      <path d="M14 2v5h5" />
      <path d="M9 17l3-4 2 2 3-4" />
    </>
  ),
  gauge: (
    <>
      <path d="M3 17a9 9 0 1 1 18 0" />
      <path d="M12 17l5-5" />
      <circle cx="12" cy="17" r="1.5" />
      <path d="M3 17h2" />
      <path d="M19 17h2" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a14 14 0 0 1 0 18" />
      <path d="M12 3a14 14 0 0 0 0 18" />
    </>
  ),
  headset: (
    <>
      <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
      <rect x="2" y="13" width="5" height="7" rx="2" />
      <rect x="17" y="13" width="5" height="7" rx="2" />
      <path d="M20 20v1a2 2 0 0 1-2 2h-4" />
    </>
  ),
  'id-card': (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M8 3v4" />
      <path d="M16 3v4" />
      <path d="M6 12h5" />
      <path d="M6 15h8" />
      <path d="M16 11h2" />
    </>
  ),
  'ledger-client': (
    <>
      <path d="M5 3h14v18H5z" />
      <path d="M5 8h14" />
      <circle cx="10" cy="13" r="2" />
      <path d="M7 18a3 3 0 0 1 6 0" />
      <path d="M16 12h2" />
      <path d="M16 16h2" />
    </>
  ),
  'ledger-insurer': (
    <>
      <path d="M5 3h14v18H5z" />
      <path d="M5 8h14" />
      <path d="M9 20v-6h6v6" />
      <path d="M11 14v-2" />
      <path d="M13 14v-2" />
    </>
  ),
  lifebuoy: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M5.6 5.6 9.5 9.5" />
      <path d="M18.4 5.6 14.5 9.5" />
      <path d="M5.6 18.4 9.5 14.5" />
      <path d="M18.4 18.4 14.5 14.5" />
    </>
  ),
  lightbulb: (
    <>
      <path d="M9 18h6" />
      <path d="M10 21h4" />
      <path d="M12 3a6 6 0 0 1 3.6 10.8c-.6.5-1 1.2-1.1 2H9.5c-.1-.8-.5-1.5-1.1-2A6 6 0 0 1 12 3z" />
    </>
  ),
  'magnifier-doc': (
    <>
      <path d="M7 3h7l4 4v6" />
      <path d="M14 3v4h4" />
      <path d="M7 3v18h4" />
      <circle cx="16" cy="17" r="3.5" />
      <path d="M18.5 19.5 21 22" />
    </>
  ),
  medal: (
    <>
      <circle cx="12" cy="15" r="6" />
      <path d="M12 12.5 13 14.5l2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2L9 14.8l2-.3z" />
      <path d="M8 3l2 5" />
      <path d="M16 3l-2 5" />
    </>
  ),
  notice: (
    <>
      <rect x="3" y="4" width="18" height="14" rx="2" />
      <path d="M7 9h10" />
      <path d="M7 13h6" />
      <path d="M9 18v3l3-3" />
    </>
  ),
  offices: (
    <>
      <path d="M3 21V9a1 1 0 0 1 1-1h6v13" />
      <path d="M10 21V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16" />
      <path d="M2 21h20" />
      <path d="M13 8h4" />
      <path d="M13 12h4" />
      <path d="M6 12h2" />
    </>
  ),
  'people-chart': (
    <>
      <circle cx="7" cy="7" r="3" />
      <circle cx="16" cy="7" r="2.5" />
      <path d="M3 21v-3a4 4 0 0 1 8 0v3" />
      <path d="M14 21v-4" />
      <path d="M18 21v-7" />
      <path d="M22 21h-9" />
    </>
  ),
  'person-card': (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <circle cx="8" cy="11" r="2.5" />
      <path d="M4.5 16.5a3.5 3.5 0 0 1 7 0" />
      <path d="M14 10h5" />
      <path d="M14 14h5" />
    </>
  ),
  'person-question': (
    <>
      <circle cx="9" cy="7" r="3.5" />
      <path d="M3 21v-2a5 5 0 0 1 10 0v2" />
      <path d="M16.5 9.5a2 2 0 1 1 2.6 1.9c-.6.2-1.1.8-1.1 1.6" />
      <path d="M18 16h.01" />
    </>
  ),
  'plus-building': (
    <>
      <path d="M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v5" />
      <path d="M8 8h3" />
      <path d="M8 12h3" />
      <path d="M8 16h3" />
      <path d="M2 21h12" />
      <path d="M18 13v7" />
      <path d="M14.5 16.5h7" />
    </>
  ),
  programs: (
    <>
      <path d="M12 3 3 7.5l9 4.5 9-4.5L12 3z" />
      <path d="M3 12.5 12 17l9-4.5" />
      <path d="M3 17.5 12 22l9-4.5" />
    </>
  ),
  pulse: (
    <>
      <path d="M3 12h4l2-6 3 12 2.5-7 1.5 3h5" />
    </>
  ),
  receipt: (
    <>
      <path d="M5 3h14v18l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21V3z" />
      <path d="M9 8h6" />
      <path d="M9 12h6" />
    </>
  ),
  recheck: (
    <>
      <path d="M20 12a8 8 0 1 1-2.3-5.6" />
      <path d="M20 3v4h-4" />
      <path d="M9 12l2.2 2.2L16 9.5" />
    </>
  ),
  renew: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M8 3v4" />
      <path d="M16 3v4" />
      <path d="M15 14a3 3 0 1 1-1-2.2" />
      <path d="M15.5 10v2.2h-2.2" />
    </>
  ),
  /** Module 18 — how many of the policies that ended were renewed: a share of a whole. */
  'renew-rate': (
    <>
      <path d="M12 3a9 9 0 1 0 9 9" />
      <path d="M12 3v9h9" />
      <path d="M16 4.2A9 9 0 0 1 19.8 8" />
    </>
  ),
  /** Module 18 — how long before its end the office starts on a renewal: a span on a calendar. */
  'renew-window': (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M8 3v4" />
      <path d="M16 3v4" />
      <path d="M7 14h10" />
      <path d="M7 12v4" />
      <path d="M17 12v4" />
    </>
  ),
  report: (
    <>
      <path d="M6 2h8l5 5v15H6z" />
      <path d="M14 2v5h5" />
      <path d="M9 18v-4" />
      <path d="M12 18v-6" />
      <path d="M15 18v-2" />
    </>
  ),
  ruler: (
    <>
      <rect x="2" y="8" width="20" height="8" rx="1" />
      <path d="M6 8v3" />
      <path d="M10 8v4" />
      <path d="M14 8v3" />
      <path d="M18 8v4" />
    </>
  ),
  scatter: (
    <>
      <path d="M4 20V4" />
      <path d="M4 20h16" />
      <circle cx="9" cy="15" r="1.5" />
      <circle cx="13" cy="9" r="1.5" />
      <circle cx="17" cy="13" r="1.5" />
      <circle cx="11" cy="6" r="1.5" />
    </>
  ),
  /** A customer's mandate — a paper he handed over, with his hand under it. */
  mandate: (
    <>
      <path d="M8 3h6l3 3v6H8z" />
      <path d="M11 8h3" />
      <path d="M3 15h4l3 2h4a1.5 1.5 0 0 1 0 3h-4" />
      <path d="M14 19l5-3.5a1.4 1.4 0 0 1 1.8 2L15 22H7l-4-1.5" />
    </>
  ),
  /** A statement of account — a sheet whose last line is a total. */
  statement: (
    <>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
      <path d="M9 7h6M9 10h6" />
      <path d="M9 14h2M13 14h2" />
    </>
  ),
  /** What was sent — an envelope that is on its way. */
  'sent-mail': (
    <>
      <path d="M9 6h12v11H9z" />
      <path d="M9 7l6 5 6-5" />
      <path d="M3 9h3M2 12h4M3 15h3" />
    </>
  ),
  scroll: (
    <>
      <path d="M7 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6" />
      <path d="M7 4a2 2 0 0 0-2 2v2h4" />
      <path d="M18 20a2 2 0 0 0 2-2" />
      <path d="M10 11h7" />
      <path d="M10 15h7" />
    </>
  ),
  share: (
    <>
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="6" r="2.5" />
      <circle cx="18" cy="18" r="2.5" />
      <path d="M8.2 10.9 15.8 7.1" />
      <path d="M8.2 13.1l7.6 3.8" />
    </>
  ),
  'shield-alert': (
    <>
      <path d="M12 2.5 4 5.5v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10v-6l-8-3z" />
      <path d="M12 8v4" />
      <path d="M12 16h.01" />
    </>
  ),
  'shield-search': (
    <>
      <path d="M12 2.5 4 5.5v6c0 5 3.4 8.6 8 10 1.6-.5 3-1.3 4.2-2.4" />
      <circle cx="16" cy="13" r="3" />
      <path d="M18.2 15.2 21 18" />
    </>
  ),
  signature: (
    <>
      <path d="M3 18c3 0 4-10 7-10s2 9 5 9 3-4 6-4" />
      <path d="M3 21h18" />
    </>
  ),
  siren: (
    <>
      <path d="M7 18v-5a5 5 0 0 1 10 0v5" />
      <rect x="4" y="18" width="16" height="3" rx="1" />
      <path d="M12 3v2" />
      <path d="M5 7 6.5 8.5" />
      <path d="M19 7 17.5 8.5" />
    </>
  ),
  'speech-alert': (
    <>
      <path d="M21 12a8 8 0 0 1-8 8H8l-5 3 1.5-5A8 8 0 1 1 21 12z" />
      <path d="M12 7v4" />
      <path d="M12 15h.01" />
    </>
  ),
  split: (
    <>
      <path d="M12 3v6" />
      <path d="M12 9 7 14v7" />
      <path d="M12 9l5 5v7" />
      <circle cx="12" cy="3" r="1.5" />
      <circle cx="7" cy="21" r="1.5" />
      <circle cx="17" cy="21" r="1.5" />
    </>
  ),
  stamp: (
    <>
      <path d="M9 3h6a2 2 0 0 1 2 2l-1 6H8L7 5a2 2 0 0 1 2-2z" />
      <rect x="5" y="11" width="14" height="4" rx="1" />
      <path d="M4 21h16" />
    </>
  ),
  'sync-list': (
    <>
      <path d="M4 7h9" />
      <path d="M4 12h6" />
      <path d="M4 17h9" />
      <path d="M16 5.5A5 5 0 0 1 21 11" />
      <path d="M21 18.5A5 5 0 0 1 16 13" />
      <path d="M21 8v3h-3" />
      <path d="M16 16v-3h3" />
    </>
  ),
  /** The office's own rounds: a folder gone over, and round again. */
  'round-check': (
    <>
      <path d="M12 4a8 8 0 1 1-7.4 5" />
      <path d="M4 4v5h5" />
      <path d="m9 12.5 2.2 2.2 4.3-4.4" />
    </>
  ),
  /** A key asked for a person. */
  'person-key': (
    <>
      <circle cx="8" cy="8" r="3.5" />
      <path d="M2.5 20c0-3.3 2.5-5.5 5.5-5.5" />
      <circle cx="14" cy="17" r="2.5" />
      <path d="M16.5 17H22M19.5 17v3" />
    </>
  ),
  /** Module 15 — who was screened and who was not: a list of people with one row unticked. */
  'people-check': (
    <>
      <circle cx="6" cy="6" r="2" />
      <circle cx="6" cy="18" r="2" />
      <path d="M11 6h4" />
      <path d="m17 6 1.5 1.5L21.5 4.5" />
      <path d="M11 18h4" />
      <path d="M18 16.5v3" />
      <path d="M18 21.5v.01" />
    </>
  ),
  /** The office's own questions: three lines, each asked, and a pencil on the last. */
  'question-list': (
    <>
      <path d="M4 5.2a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6.9" />
      <path d="M6 10.6v.01" />
      <path d="M11.5 6.5H20" />
      <path d="M4 16h7" />
      <path d="M4 20h5" />
      <path d="m18.5 11.5 2 2L14 20l-2.6.6L12 18z" />
    </>
  ),
  'move-up': <path d="m6 15 6-6 6 6" />,
  'move-down': <path d="m6 9 6 6 6-6" />,
  /** Module 15 — the national list, brought in by hand: a sheet with an arrow coming into it. */
  'list-import': (
    <>
      <path d="M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
      <path d="M8 13h5" />
      <path d="M8 17h8" />
      <path d="M21 3l-6 6" />
      <path d="M15 4.5V9h4.5" />
    </>
  ),
  trail: (
    <>
      <circle cx="5" cy="6" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="18" r="2" />
      <path d="M6.6 7.4 10.4 10.6" />
      <path d="M13.6 13.4 17.4 16.6" />
    </>
  ),
  /** The four grades in columns and a mark under one of them. */
  'grade-grid': (
    <>
      <path d="M3 5h18v14H3z" />
      <path d="M3 10h18" />
      <path d="M9 5v14" />
      <path d="M15 5v14" />
      <path d="m10.5 14.5 1.2 1.2 2-2.4" />
    </>
  ),
  /** The office's standards: a bound paper with its rules numbered. */
  'rule-book': (
    <>
      <path d="M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2z" />
      <path d="M5 19a2 2 0 0 1 2-2h12" />
      <path d="M9 7.5v.01" />
      <path d="M12 7.5h4" />
      <path d="M9 12v.01" />
      <path d="M12 12h4" />
    </>
  ),
  /** How the office stands on people's data: a shield over a rising line. */
  'shield-trend': (
    <>
      <path d="M12 2.5 19 5v6c0 5-3 8.5-7 10.5C8 19.5 5 16 5 11V5z" />
      <path d="m8.5 13 2.5-2.5 2 2 3-3.5" />
    </>
  ),
  tools: (
    <>
      <path d="M14.5 6.5a4 4 0 0 1 5-4l-2.5 2.5 2 2 2.5-2.5a4 4 0 0 1-5.5 5L7.5 18a2 2 0 0 1-3-3z" />
      <path d="M4 4l5 5" />
      <path d="m14.5 14.5 5 5" />
    </>
  ),
  tree: (
    <>
      <rect x="9" y="2" width="6" height="5" rx="1" />
      <rect x="2" y="16" width="6" height="5" rx="1" />
      <rect x="16" y="16" width="6" height="5" rx="1" />
      <path d="M12 7v5" />
      <path d="M5 16v-4h14v4" />
    </>
  ),
  truck: (
    <>
      <rect x="2" y="7" width="12" height="9" rx="1" />
      <path d="M14 10h4l3 3v3h-7z" />
      <circle cx="7" cy="18" r="2" />
      <circle cx="18" cy="18" r="2" />
    </>
  ),
  upsell: (
    <>
      <path d="M4 20h16" />
      <path d="M7 20v-5" />
      <path d="M12 20v-9" />
      <path d="M17 20v-13" />
      <path d="M14.5 6.5 17 4l2.5 2.5" />
    </>
  ),
  'user-gear': (
    <>
      <circle cx="9" cy="7" r="3.5" />
      <path d="M2 21v-2a5 5 0 0 1 9-3" />
      <circle cx="17.5" cy="16.5" r="2.5" />
      <path d="M17.5 12.5v1.2" />
      <path d="M17.5 19.3v1.2" />
      <path d="M13.6 14.3l1 .6" />
      <path d="M20.4 18.1l1 .6" />
      <path d="M13.6 18.7l1-.6" />
      <path d="M20.4 14.9l1-.6" />
    </>
  ),
} as const;

export function Icon({
  name,
  size = 16,
  style,
}: {
  name: IconName;
  /** Rendered box in px. The stroke stays proportional, which is what keeps the family coherent. */
  size?: number;
  style?: CSSProperties;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      style={{ flex: 'none', ...style }}
    >
      {PATHS[name]}
    </svg>
  );
}

/**
 * An icon inside a pale-blue circle — the treatment the owner's flyer uses, and the one the
 * reference screen's summary tiles and section headings use.
 *
 * `tone` exists because a tile that is REPORTING A PROBLEM must not wear the calm brand badge: the
 * reference screen's overdue-containment tile carries a warning ground. Both tones are declared
 * pairings in `token-contrast.py`; never write a colour here.
 */
export function IconBadge({
  name,
  size = 34,
  iconSize = 17,
  tone = 'brand',
  style,
}: {
  name: IconName;
  size?: number;
  iconSize?: number;
  tone?: 'brand' | 'warning';
  style?: CSSProperties;
}) {
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: 'var(--radius-full)',
        background:
          tone === 'warning' ? 'var(--warning-bg)' : 'var(--brand-50)',
        color: tone === 'warning' ? 'var(--warning-ink)' : 'var(--ink-brand)',
        display: 'grid',
        placeItems: 'center',
        flex: 'none',
        ...style,
      }}
    >
      <Icon name={name} size={iconSize} />
    </span>
  );
}

/** A label with its icon — the shape that keeps the two together so neither ships alone. */
export function IconLabel({
  name,
  children,
  size = 14,
  style,
}: {
  name: IconName;
  children: ReactNode;
  size?: number;
  style?: CSSProperties;
}) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 'var(--space-2)',
        minWidth: 0,
        ...style,
      }}
    >
      <Icon name={name} size={size} />
      {children}
    </span>
  );
}
