'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../../lib/auth/auth-context';
import { formatDate, formatNumber } from '../../../lib/i18n/format';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../lib/i18n/translations';
import {
  createWorkHandOver,
  endWorkHandOver,
  getHandedWork,
  getWorkHandOvers,
  HANDED_KINDS,
  type HandedItem,
  type HandedKind,
  type WorkHandOver,
} from '../../../lib/staff/work-hand-over-api';
import { canReachHref } from '../../../components/app/destinations';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../../../components/claim/claim-follow.styles';
import { sfPlainListStyle } from '../../../components/employee/staff-file.styles';
import { useMoneyAct } from '../../../components/finance/money-act';
import {
  MoneyLoadFailed,
  useMoneyData,
} from '../../../components/finance/money-list';
import { HandOverForm } from '../../../components/hand-over/HandOverForm';
import {
  HANDED_WORD,
  useHandedName,
} from '../../../components/hand-over/handed-words';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  ShowAllButton,
  useShownRows,
} from '../../../components/regulatory-returns/shared';
import { rwTextLinkStyle } from '../../../components/renewal/renewal-work.styles';
import { SettingsPage } from '../../../components/templates';
import {
  Badge,
  Button,
  ConfirmButton,
  EmptyState,
  ErrorState,
  SidePanel,
  SkeletonList,
} from '../../../components/ui';
import type { BadgeTone } from '../../../components/ui/Badge';

/*
 * ط١٧٨ (owner decision 253) — an employee's work in a colleague's hand from one day to another, all of it or what he
 * chose. Every employee has this screen for his own work, so it asks for no permission.
 */

const STATE: Record<
  WorkHandOver['state'],
  { word: TranslationKey; tone: BadgeTone }
> = {
  TO_COME: { word: 'c2HoToCome', tone: 'info' },
  RUNNING: { word: 'c2HoRunning', tone: 'success' },
  ENDED: { word: 'c2HoEnded', tone: 'neutral' },
};
type Tab = 'given' | 'received' | 'others';
const EMPTY: Record<Tab, { title: TranslationKey; next: TranslationKey }> = {
  given: { title: 'c2HoNoneGiven', next: 'c2HoNoneGivenNext' },
  received: { title: 'c2HoNoneReceived', next: 'c2HoNoneReceivedNext' },
  others: { title: 'c2HoNoneOthers', next: 'c2HoNoneOthersNext' },
};
const FIRST_ROWS = 10;

export default function WorkHandOversPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { data, failed, reload } = useMoneyData(
    getWorkHandOvers,
    'c2HoLoadError',
  );
  const act = useMoneyAct('c2HoActionError');
  const [picked, setPicked] = useState<Tab | null>(null);
  const [writing, setWriting] = useState(false);
  if (!user) return null;
  const inHand = data?.received.some((r) => r.state === 'RUNNING') ?? false;
  const tab = picked ?? (inHand ? 'received' : 'given');
  const write = (
    <Button
      variant="primary"
      onClick={() => {
        act.start();
        setWriting(true);
      }}
      data-testid="hand-over-new"
    >
      {t('c2HoNew')}
    </Button>
  );

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('navWorkHandOvers')}
        description={t('c2HoIntro')}
        createAction={write}
        tabs={[
          {
            key: 'given',
            label: t('c2HoGiven'),
            count: data?.given.length ?? null,
          },
          {
            key: 'received',
            label: t('c2HoReceived'),
            count: data?.received.length ?? null,
          },
          ...(data?.mayForAnother
            ? [
                {
                  key: 'others',
                  label: t('c2HoOthers'),
                  count: data.others.length,
                },
              ]
            : []),
        ]}
        activeTab={tab}
        onSelectTab={(key) => setPicked(key as Tab)}
        tabStripLabel={t('navWorkHandOvers')}
        data-testid="work-hand-overs-page"
      >
        {failed !== null ? (
          <MoneyLoadFailed title={failed} onRetry={() => void reload()} />
        ) : data === null ? (
          <SkeletonList rows={3} label={t('commonLoading')} />
        ) : tab === 'others' && !data.mayForAnother ? (
          <ErrorState
            title={permissionRefusal(t, 'c2HoOthersAct', 'employee.hand-over')}
            data-testid="hand-overs-refused"
          />
        ) : data[tab].length === 0 ? (
          <EmptyState
            title={t(EMPTY[tab].title)}
            description={t(EMPTY[tab].next)}
            data-testid={`hand-overs-empty-${tab}`}
          />
        ) : (
          <List
            key={tab}
            rows={data[tab]}
            mayEnd={tab === 'received' ? () => false : () => true}
            busy={act.busy}
            error={act.error}
            onEnd={(row) =>
              act.run(async () => {
                await endWorkHandOver(row.id);
                act.say(t('c2HoEndedDone'));
                await reload();
              })
            }
          />
        )}
      </SettingsPage>
      <SidePanel
        open={writing}
        heading={t('c2HoHeading')}
        closeLabel={t('commonClose')}
        onClose={() => setWriting(false)}
        error={act.error}
        testId="hand-over-panel"
      >
        {writing ? (
          <HandOverForm
            busy={act.busy}
            onSave={(body) =>
              void act.run(async () => {
                await createWorkHandOver(body);
                setWriting(false);
                setPicked(
                  body.fromUserId === undefined || body.fromUserId === user.id
                    ? 'given'
                    : 'others',
                );
                act.say(t('c2HoSaved'));
                await reload();
              })
            }
          />
        ) : null}
      </SidePanel>
      {act.toast}
    </main>
  );
}

function List({
  rows,
  mayEnd,
  error,
  onEnd,
}: {
  rows: WorkHandOver[];
  mayEnd: (row: WorkHandOver) => boolean;
  busy: boolean;
  error: string | null;
  onEnd: (row: WorkHandOver) => Promise<unknown>;
}) {
  const shown = useShownRows(rows, FIRST_ROWS);
  return (
    <div style={cfStackStyle}>
      {error === null ? null : <p role="alert">{error}</p>}
      <ul style={cfListStyle}>
        {shown.shown.map((row) => (
          <Row
            key={row.id}
            row={row}
            onEnd={
              row.state !== 'ENDED' && mayEnd(row) ? () => onEnd(row) : null
            }
          />
        ))}
      </ul>
      <ShowAllButton
        total={rows.length}
        all={shown.all}
        hidden={shown.hidden}
        onToggle={() => shown.setAll(!shown.all)}
        testId="hand-overs-show-all"
      />
    </div>
  );
}

function Row({
  row,
  onEnd,
}: {
  row: WorkHandOver;
  onEnd: (() => Promise<unknown>) | null;
}) {
  const { t, language } = useLanguage();
  const [open, setOpen] = useState(false);
  const who = (name: string | null) => name ?? t('commonNameNotResolved');
  const day = (iso: string) => formatDate(iso, language);
  const state = STATE[row.state];
  const counted = HANDED_KINDS.filter((k) => row.counts[k] > 0);
  return (
    <li style={cfCardStyle} data-hand-over={row.id} data-state={row.state}>
      <div style={cfRowStyle}>
        <h3 style={cfHeadingStyle}>
          {t(row.toMe ? 'c2HoFrom' : row.mine ? 'c2HoTo' : 'c2HoFromTo', {
            من: who(row.fromName),
            إلى: who(row.toName),
          })}
        </h3>
        <Badge tone={state.tone}>{t(state.word)}</Badge>
      </div>
      <p style={cfLineStyle}>
        {t('c2HoDays', {
          البداية: day(row.startsOn),
          النهاية: day(row.endsOn),
        })}
      </p>
      <p style={cfLineStyle}>
        {row.everything
          ? t('c2HoEverything')
          : counted
              .map((kind) =>
                t('m16eLvKindCount', {
                  النوع: t(HANDED_WORD[kind]),
                  العدد: formatNumber(row.counts[kind], language),
                }),
              )
              .join(' · ')}
      </p>
      {row.note === null ? null : (
        <p style={cfLineStyle}>
          <bdi>{row.note}</bdi>
        </p>
      )}
      {row.writtenByName === null ? null : (
        <p style={cfQuietStyle}>
          {t('c2HoWrittenBy', { الموظف: row.writtenByName })}
        </p>
      )}
      {row.endedAt === null ? null : (
        <p style={cfQuietStyle}>
          {t('c2HoEndedBy', {
            الموظف: who(row.endedByName),
            التاريخ: day(row.endedAt),
          })}
        </p>
      )}
      <div style={cfRowStyle}>
        {row.state === 'ENDED' ? null : (
          <Button
            variant="secondary"
            size="sm"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            data-testid={`hand-over-records-${row.id}`}
          >
            {t(open ? 'c2HoHide' : 'c2HoShow')}
          </Button>
        )}
        {onEnd === null ? null : (
          <ConfirmButton
            heading={t('c2HoEnd')}
            body={t('c2HoEndBody')}
            confirmLabel={t('c2HoEnd')}
            cancelLabel={t('commonCancel')}
            triggerLabel={t('c2HoEnd')}
            tone="primary"
            variant="secondary"
            size="sm"
            onConfirm={onEnd}
            testId={`hand-over-end-${row.id}`}
          />
        )}
      </div>
      {open ? <Records id={row.id} /> : null}
    </li>
  );
}

const HREF: Partial<Record<HandedKind, string>> = {
  customers: '/customers',
  leads: '/leads',
  claims: '/claims',
};
const LIST: Partial<Record<HandedKind, string>> = {
  complaints: '/complaints',
  serviceRequests: '/service-requests',
};

function Records({ id }: { id: string }) {
  const { t } = useLanguage();
  const read = useCallback(() => getHandedWork(id), [id]);
  const { data, failed, reload } = useMoneyData(read, 'c2HoLoadError');
  if (failed !== null) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={2} label={t('commonLoading')} />;
  }
  const kinds = HANDED_KINDS.filter((kind) => data.work[kind].length > 0);
  if (kinds.length === 0) {
    return <p style={cfQuietStyle}>{t('c2HoNothingOpen')}</p>;
  }
  return (
    <div style={cfStackStyle} data-testid={`hand-over-work-${id}`}>
      {kinds.map((kind) => (
        <KindOfWork key={kind} kind={kind} items={data.work[kind]} />
      ))}
    </div>
  );
}

function KindOfWork({
  kind,
  items,
}: {
  kind: HandedKind;
  items: HandedItem[];
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const nameOf = useHandedName();
  const shown = useShownRows(items, FIRST_ROWS);
  const base = HREF[kind];
  // The list of customers opens with a narrower code than one customer's file.
  const opens =
    base !== undefined &&
    canReachHref(user, base) &&
    (kind !== 'customers' ||
      (user !== null && hasPermission(user, 'customer.360-view.read')));
  const list = LIST[kind];
  return (
    <section>
      <h4 style={cfHeadingStyle}>
        {t('m16eLvKindCount', {
          النوع: t(HANDED_WORD[kind]),
          العدد: formatNumber(items.length, language),
        })}
      </h4>
      <ul style={sfPlainListStyle}>
        {shown.shown.map((item) => (
          <li key={item.id}>
            {opens && !item.blocked ? (
              <Link style={rwTextLinkStyle} href={`${base}/${item.id}`}>
                <bdi>{nameOf(item)}</bdi>
              </Link>
            ) : (
              <bdi>{nameOf(item)}</bdi>
            )}
          </li>
        ))}
      </ul>
      <ShowAllButton
        total={items.length}
        all={shown.all}
        hidden={shown.hidden}
        onToggle={() => shown.setAll(!shown.all)}
        testId={`handed-show-${kind}`}
      />
      {list !== undefined && canReachHref(user, list) ? (
        <Link style={rwTextLinkStyle} href={list}>
          {t('c2HoOpenList')}
        </Link>
      ) : null}
    </section>
  );
}
