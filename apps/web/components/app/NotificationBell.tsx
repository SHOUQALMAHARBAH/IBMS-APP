'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { useLanguage } from '../../lib/i18n/language-context';
import Link from 'next/link';
import { useAuth } from '../../lib/auth/auth-context';
import { permissionDisplayName } from '../../lib/admin/permission-names';
import { formatNumber, formatWholeDay } from '../../lib/i18n/format';
import {
  NOTIFICATION_LABEL_KEY,
  acknowledgeLegalValueChanges,
  acknowledgeOwnerTransfers,
  listNotifications,
  type NotificationFeed,
} from '../../lib/notification/notification-api';
import { legalValueSentence } from '../../lib/notification/legal-value-sentence';
import { announceArrival } from '../../lib/navigation/arrival';
import { newPermissionSentence } from '../../lib/notification/new-permission-sentence';
import {
  legalValueNoticeHref,
  newPermissionNoticeHref,
} from '../../lib/notification/notice-destination';

/*
 * The bell. Replaces the `<span aria-hidden>` placeholder that held this slot,
 * and becomes a real button with a badge in the same change — which is what
 * that placeholder's own comment said would happen.
 *
 * It shows LIVE WORK, not a history: each row is a count taken at read time,
 * and an item disappears the moment the work behind it is done. There is no
 * read/unread state, on this device or any other, because there is nothing
 * stored to mark as read. See README § Known gaps before assuming otherwise.
 *
 * The panel is a `<details>`-free popover driven by state, because it has to
 * close on Escape and on outside click — behaviour `<details>` does not give
 * us. The trigger keeps `aria-expanded` so a screen reader knows the panel
 * exists and whether it is open.
 */

const triggerStyle: CSSProperties = {
  position: 'relative',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'var(--space-1)',
  background: 'none',
  border: '1px solid transparent',
  borderRadius: 'var(--radius-md)',
  padding: 'var(--space-1)',
  color: 'var(--nav-ink-muted)',
  fontSize: 'var(--text-md)',
  lineHeight: 1,
  cursor: 'pointer',
};

const badgeStyle: CSSProperties = {
  minWidth: '1.15rem',
  padding: '0 0.25rem',
  borderRadius: '999px',
  background: 'var(--danger-solid, #b42318)',
  color: '#fff',
  fontSize: '0.7rem',
  lineHeight: '1.15rem',
  textAlign: 'center',
  fontVariantNumeric: 'tabular-nums',
};

const panelStyle: CSSProperties = {
  position: 'absolute',
  top: 'calc(100% + var(--space-1))',
  // Logical, so the panel opens INWARD under RTL instead of off the screen —
  // the same reason the profile menu next to it uses insetInlineEnd.
  insetInlineEnd: 0,
  /*
   * 🔴 «في نافذة ضيّقة» — WALK FINDINGS O17 AND S6. 18rem is about 36 Arabic characters, so a
   * ratified sentence naming a figure, its old value, its new one, its date, its article and its
   * page wrapped to ten lines. ⟶ A `width` as well as a floor, clamped to the viewport so a phone
   * does not get a panel wider than its screen.
   *
   * ⛔ AND THE SENTENCE IS NOT SHORTENED TO FIT. Decisions 133 and 135 ratified those words; what
   * was wrong is the box they were put in and the fact that nothing opened.
   */
  minWidth: '18rem',
  width: 'min(30rem, calc(100vw - 2rem))',
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-md)',
  padding: 'var(--space-2)',
  zIndex: 40,
};

const rowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-3)',
  width: '100%',
  padding: 'var(--space-2)',
  background: 'none',
  border: 'none',
  borderRadius: 'var(--radius-md)',
  color: 'inherit',
  font: 'inherit',
  textAlign: 'start',
  cursor: 'pointer',
};

const countStyle: CSSProperties = {
  fontVariantNumeric: 'tabular-nums',
  color: 'var(--ink-secondary)',
};

/** OWNER DECISION 131's sentence, beneath its row. Secondary ink and a smaller size: it is the
 *  detail under a heading, not a second heading. */
const noticeStyle: CSSProperties = {
  // The space below is a margin: as a padding it showed the top of the line that is cut.
  margin: '0 0 var(--space-2)',
  padding: '0 var(--space-2)',
  color: 'var(--ink-secondary)',
  fontSize: 'var(--text-sm)',
  lineHeight: 1.5,
  /*
   * 🔴 ONE LINE — the owner's instruction for the bell, after O17 («فقرته عشرة أسطر»).
   *
   * ⚠️ CLAMPED IN CSS, NOT TRUNCATED IN JAVASCRIPT, and the difference is the whole of it: the FULL
   * ratified sentence stays in the DOM, so a screen reader reads all of it and `title` shows all of
   * it on hover. A `.slice(0, 80) + '…'` would delete her words from the page.
   *
   * ⛔ AND `WebkitLineClamp` NEEDS ALL THREE DECLARATIONS to do anything — the box, the orientation
   * and the count. It is the one place in this product that uses a `-webkit-` property, and the
   * alternative (a fixed `max-height` in `em`) cuts a line in half instead of ending it with an
   * ellipsis.
   */
  display: '-webkit-box',
  WebkitBoxOrient: 'vertical',
  WebkitLineClamp: 1,
  overflow: 'hidden',
};

/**
 * 🔴 A NOTICE THAT OPENS ITS RECORD — walk findings O17 and S6, «ولا يُضغَط».
 *
 * ⚠️ IT INHERITS `noticeStyle` RATHER THAN RESTATING IT, so the clamp cannot drift between the two
 * shapes a notice can take. What it adds is only what a control needs: the full width, the reader's
 * own text direction, and a pointer.
 *
 * ⛔ AND IT IS NOT STYLED AS A LINK. The sentence IS the content; underlining ten of its words
 * would make the notice read as a citation rather than as a row that opens.
 */
const noticeButtonStyle: CSSProperties = {
  ...noticeStyle,
  width: '100%',
  textAlign: 'start',
  background: 'none',
  border: 'none',
  font: 'inherit',
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
  cursor: 'pointer',
};

/**
 * 🔴 ONE NOTICE — WALK FINDINGS O17 AND S6, and the owner's instruction: «one line, opens its
 * record».
 *
 * ⚠️ A `<button>` ONLY WHERE A DESTINATION RESOLVED. `href === null` is the ordinary state for a
 * legal-value notice in almost every office — `legal-value.read` is held by zero of the twelve
 * seeded roles — and rendering a control that goes nowhere is walk finding S3, which this same
 * component already answers one element up. ⛔ Not greyed and ⛔ not disabled: a block.
 *
 * ⚠️ AND `title` CARRIES THE WHOLE SENTENCE IN BOTH SHAPES. The clamp hides the rest of the line
 * visually and keeps it in the DOM; `title` is what gives a sighted reader the remainder without
 * navigating, and it is on the block as well — the clamp applies there too.
 *
 * ## 🔴 AN ANCHOR AND NOT A BUTTON, AND `check:raw-controls` IS WHAT ASKED THE QUESTION
 *
 * The first draft was a `<button>` with `router.push`, which took the SCREEN ratchet 213 → 214 and
 * the gate refused it: *«Use the Button primitive — or, if a new control genuinely cannot be one,
 * say why»*. ⟶ Neither answer was right. `Button` would give a ten-word sentence a fill, a radius
 * and button padding, which is chrome around prose; and a control whose whole act is to GO
 * SOMEWHERE is an anchor.
 *
 * ⚠️ AND THE ANCHOR IS BETTER THAN THE BUTTON WAS, not merely cheaper: middle-click and
 * open-in-new-tab work, the status bar shows the destination before the click, and a screen reader
 * announces «link» rather than «button» for something that navigates. The row ABOVE a notice is
 * still a button — that one is the api's own `href` and is left alone in this row.
 *
 * ⛔ `onNavigate` TAKES NO ARGUMENT NOW. The anchor owns the destination, so the handler's only
 * job is to close the panel — and a bell left open over the screen it just navigated to is walk
 * pattern ن١.
 */
function BellNotice({
  sentence,
  href,
  testId,
  onNavigate,
}: {
  sentence: string;
  href: string | null;
  testId: string;
  onNavigate: () => void;
}) {
  if (href === null) {
    return (
      <p style={noticeStyle} title={sentence} data-testid={testId}>
        {sentence}
      </p>
    );
  }
  return (
    <Link
      href={href}
      style={noticeButtonStyle}
      title={sentence}
      data-testid={testId}
      onClick={onNavigate}
    >
      {sentence}
    </Link>
  );
}

export function NotificationBell() {
  const { language, t } = useLanguage();
  /* 🔴 WALK FINDINGS O17 AND S6 — where a notice opens is decided from THIS reader's own codes.
     See `notice-destination.ts`: it grants nothing and widens nothing. */
  const { user } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  /*
   * ⚠️ THE PANEL CLOSES ON EVERY PATH OUT OF IT. The row navigates with `router.push`, a notice
   * navigates with an anchor, and both call this — a bell left open over the screen it just
   * navigated to is walk pattern ن١.
   */
  const closePanel = () => setOpen(false);
  const [feed, setFeed] = useState<NotificationFeed | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    // `.then`, not an awaited helper: `set-state-in-effect` traces into the
    // callee. The flag closes the unmount race while we are here.
    listNotifications()
      .then((f) => {
        if (!cancelled) setFeed(f);
      })
      .catch(() => {
        // A bell that cannot load is silent, never an error banner across the
        // top of every screen in the app.
        if (!cancelled) setFeed({ items: [], total: 0 });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /*
   * 🔴 OWNER DECISIONS 185/187 — OPENING THE BELL IS WHAT ACKNOWLEDGES A TRANSFER.
   *
   * ⚠️ ONLY WHEN ONE IS ACTUALLY THERE, and that condition is load-bearing rather than tidy: a
   * POST on every bell open would be a write on every page of the product for every reader, which
   * is the same objection this file's own header makes to the bell returning rows.
   *
   * ⚠️ AND THE LIST IS NOT RE-READ AFTERWARDS — deliberately. The item stays on screen for as
   * long as the reader has the panel open, which is the whole point: a line that vanished as they
   * looked at it would be a notification they never got to read. It is gone on their next
   * navigation, and `acknowledged` is ignored because the count is the server's to decide.
   */
  useEffect(() => {
    if (!open) return;
    if (feed?.items.some((i) => i.kind === 'owner_transfer_received')) {
      acknowledgeOwnerTransfers().catch(() => {
        // Silent, for the same reason a failed load is: the reader loses nothing but seeing the
        // line once more, and a banner over every screen would be worse than that.
      });
    }
    /*
     * 🔴 OWNER DECISION 135 — AND THE SAME FOR A CHANGED INSTRUMENT FIGURE, criterion 5's
     * «كل أدمن مكتب يصله الإشعار مرّة واحدة».
     *
     * ⚠️ TWO SEPARATE CALLS AND NOT ONE, because the two acknowledgements are different acts with
     * different gates: a transfer notice is the READER's (its route takes no permission at all),
     * and this one is the OFFICE's (its route carries `role.update`). One combined endpoint would
     * have to take the looser of the two gates, which would let any employee clear the
     * administrator's notice.
     *
     * ⚠️ AND BOTH ARE CONDITIONAL ON THE ITEM BEING PRESENT, which is what keeps this from being
     * two writes on every page of the product for every reader — the condition above says why.
     */
    if (feed?.items.some((i) => i.kind === 'legal_value_changed')) {
      acknowledgeLegalValueChanges().catch(() => {
        // Silent, as above. A reader who is shown the line twice has lost nothing.
      });
    }
  }, [open, feed]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  // Defensive about SHAPE, not just null: a payload that is not the envelope
  // this expects must render an empty bell, never crash the whole app shell.
  const items = Array.isArray(feed?.items) ? feed.items : [];
  const total = typeof feed?.total === 'number' ? feed.total : 0;

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button
        type="button"
        style={triggerStyle}
        aria-expanded={open}
        // The count is IN the accessible name: "Notifications, 7 items need
        // attention" tells a screen-reader user what the badge tells everyone
        // else, which a bare "Notifications" would not.
        aria-label={
          total > 0
            ? t('notifBellAriaWithCount', { count: formatNumber(total, language) })
            : t('notifBellAriaEmpty')
        }
        onClick={() => setOpen((v) => !v)}
      >
        <span aria-hidden="true">🔔</span>
        {total > 0 ? (
          <span aria-hidden="true" style={badgeStyle}>
            {formatNumber(total, language)}
          </span>
        ) : null}
      </button>

      {open ? (
        <div data-bell-panel style={panelStyle} role="group" aria-label={t('notifPanelAria')}>
          {items.length > 0 ? (
            /* One kind may come more than once — unsaved papers are one item for each form (241/5) —
               so the address is part of what tells two rows apart. */
            items.map((item) => (
              <div key={`${item.kind}:${item.href ?? ''}`}>
                {/*
                  🔴 AN ITEM WITH NO DESTINATION IS NOT A BUTTON — WALK FINDING S3. `href` is
                  `null` for the one kind whose content is complete in the bell itself, and the
                  owner's rule in message 77 is «opens the record, or it is not shown». ⛔ A
                  `<button>` whose `onClick` pushed `null` navigated nowhere while still
                  announcing itself as a control, which is what she pressed.
                */}
                {((href) => (href === null ? (
                  <div style={rowStyle}>
                    <span>{t(NOTIFICATION_LABEL_KEY[item.kind])}</span>
                    <span style={countStyle}>
                      {formatNumber(item.count, language)}
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    style={rowStyle}
                    /* ⚠️ THE DESTINATION IS CAPTURED, not read inside the handler: TypeScript
                       cannot narrow `item.href` across a closure boundary, and a `!` there would
                       be an assertion about exactly the value this row exists to make optional. */
                    onClick={() => {
                      setOpen(false);
                      announceArrival();
                      router.push(href);
                    }}
                  >
                    <span>{t(NOTIFICATION_LABEL_KEY[item.kind])}</span>
                    <span style={countStyle}>
                      {formatNumber(item.count, language)}
                    </span>
                  </button>
                )))(item.href)}
                {/*
                 * OWNER DECISION 131 — the one item that says more than a number.
                 *
                 * Her ratified sentence (decision 133) names the permission, explains it, and
                 * says what it controls. A count alone would tell an administrator that
                 * SOMETHING arrived and not what, which is the whole point of the notification:
                 * nothing is granted, so this is the only way anyone learns the code exists.
                 */}
                {item.newPermissions?.map((notice) => (
                  <BellNotice
                    key={notice.code}
                    sentence={newPermissionSentence(notice, t, language)}
                    /* 🔴 WALK 2 ROW 47 — the matrix opens searched to THIS code. */
                    href={newPermissionNoticeHref(user, notice.code)}
                    testId={`notif-new-permission-${notice.code}`}
                    onNavigate={closePanel}
                  />
                ))}
                {/*
                 * OWNER DECISION 135 — the SECOND item that says more than a number, and the
                 * reason is the same: her sentences (decision 173 rows 5 and 6) name the figure,
                 * what it became, what it replaced and the day it starts applying. A count alone
                 * would tell an administrator that the law moved and not how — and since nothing
                 * in the product is granted or changed by it, the bell is the ONLY way anybody
                 * in an office learns it at all.
                 */}
                {item.legalValueChanges?.map((notice) => (
                  <BellNotice
                    key={`${notice.code}-${notice.effectiveFrom}-${String(notice.isCorrection)}`}
                    sentence={legalValueSentence(notice, t, language)}
                    href={legalValueNoticeHref(user)}
                    testId={`notif-legal-value-${notice.code}`}
                    onNavigate={closePanel}
                  />
                ))}
                {item.temporaryPermissions?.map((given) => (
                  <BellNotice
                    key={`${given.code}-${given.untilDay}`}
                    sentence={t('c1rNotifTemporaryOne', {
                      الصلاحية: permissionDisplayName(given.code, language),
                      التاريخ: formatWholeDay(given.untilDay, language),
                    })}
                    href={null}
                    testId={`notif-temporary-${given.code}`}
                    onNavigate={closePanel}
                  />
                ))}
              </div>
            ))
          ) : (
            <p style={{ margin: 0, padding: 'var(--space-2)', color: 'var(--ink-secondary)' }}>
              {t('notifNothingToDo')}
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
