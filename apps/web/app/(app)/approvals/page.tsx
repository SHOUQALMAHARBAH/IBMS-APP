'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  getApprovals,
  type Approval,
} from '../../../lib/approvals/approvals-api';
import { makerCheckerEntityLabel } from '../../../lib/audit-trail/record-entity-types';
import { recordNameText } from '../../../lib/audit-trail/record-name';
import { useAuth } from '../../../lib/auth/auth-context';
import { formatDate } from '../../../lib/i18n/format';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import { usePickedSinceArrival } from '../../../lib/navigation/arrival';
import { canReachHref } from '../../../components/app/destinations';
import {
  StagesOf,
  WaitsFor,
} from '../../../components/approvals/ApprovalStages';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfListStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../../../components/claim/claim-follow.styles';
import {
  MoneyLoadFailed,
  useMoneyData,
} from '../../../components/finance/money-list';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  ShowAllButton,
  useShownRows,
} from '../../../components/regulatory-returns/shared';
import { rwTextLinkStyle } from '../../../components/renewal/renewal-work.styles';
import { SettingsPage } from '../../../components/templates';
import {
  Badge,
  EmptyState,
  ErrorState,
  SkeletonList,
} from '../../../components/ui';

/**
 * ط١٢١ (owner decision 253/3) — every request that waits for a second person: where it stands, whom it waits for and
 * since when. Whoever asks, or answers, one kind reads the requests of that kind.
 */
export default function ApprovalsPage() {
  return (
    <Suspense fallback={null}>
      <ApprovalsScreen />
    </Suspense>
  );
}

const FIRST_ROWS = 20;

function ApprovalsScreen() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const address = useSearchParams();
  const [picked, setPicked] = usePickedSinceArrival<'mine' | 'all'>();
  const { data, failed, reload } = useMoneyData(getApprovals, 'c2ApLoadError');
  if (!user) return null;
  const tab =
    picked ??
    (address.get('mine') === '1' || (data !== null && data.mine > 0)
      ? 'mine'
      : 'all');
  const rows = (data?.items ?? []).filter((r) => tab === 'all' || r.myTurn);

  return (
    <main style={pageStackStyle}>
      {canReachHref(user, '/approvals') ? (
        <SettingsPage
          title={t('navApprovals')}
          description={t('c2ApIntro')}
          createAction={null}
          tabs={[
            { key: 'mine', label: t('c2ApMine'), count: data?.mine ?? null },
            { key: 'all', label: t('c2ApAll'), count: data?.total ?? null },
          ]}
          activeTab={tab}
          onSelectTab={(key) => setPicked(key === 'mine' ? 'mine' : 'all')}
          tabStripLabel={t('navApprovals')}
          data-testid="approvals-page"
        >
          {failed !== null ? (
            <MoneyLoadFailed title={failed} onRetry={() => void reload()} />
          ) : data === null ? (
            <SkeletonList rows={4} label={t('commonLoading')} />
          ) : rows.length === 0 ? (
            <EmptyState
              title={t(tab === 'mine' ? 'c2ApNoneMine' : 'c2ApNone')}
              description={t(
                tab === 'mine' ? 'c2ApNoneMineNext' : 'c2ApNoneNext',
              )}
              data-testid="approvals-empty"
            />
          ) : (
            <Rows key={tab} rows={rows} onChanged={() => void reload()} />
          )}
        </SettingsPage>
      ) : (
        <ErrorState
          title={permissionRefusalAnyOf(t, 'c2ApAct', [
            'recommendation.approve',
            'refund.approve',
            'claim-money.excess.approve',
          ])}
          data-testid="approvals-refused"
        />
      )}
    </main>
  );
}

function Rows({
  rows,
  onChanged,
}: {
  rows: Approval[];
  onChanged: () => void;
}) {
  const shown = useShownRows(rows, FIRST_ROWS);
  return (
    <div style={cfStackStyle}>
      <ul style={cfListStyle}>
        {shown.shown.map((row) => (
          <Row key={row.entityId} row={row} onChanged={onChanged} />
        ))}
      </ul>
      <ShowAllButton
        total={rows.length}
        all={shown.all}
        hidden={shown.hidden}
        onToggle={() => shown.setAll(!shown.all)}
        testId="approvals-show-all"
      />
    </div>
  );
}

/** A record's own page stands under the list it belongs to: `/vendors/…` opens to whoever reaches `/vendors`. */
function canReachRecord(
  user: Parameters<typeof canReachHref>[0],
  opens: string,
): boolean {
  const path = opens.split('?')[0];
  return (
    canReachHref(user, path) ||
    canReachHref(user, path.slice(0, path.lastIndexOf('/')))
  );
}

function Row({ row, onChanged }: { row: Approval; onChanged: () => void }) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const entity = makerCheckerEntityLabel(row.entityType);
  const when = row.askedAt === null ? null : formatDate(row.askedAt, language);
  return (
    <li style={cfCardStyle} data-approval={row.entityId}>
      <div style={cfStackStyle}>
        <div>
          <h3 style={cfHeadingStyle}>
            {recordNameText(
              entity === null ? t('c2ApKindGone') : t(entity),
              row.recordName,
              t,
              language,
            )}{' '}
            {row.myTurn ? (
              <Badge tone="warning">{t('c2ApMyTurn')}</Badge>
            ) : null}
          </h3>
          <p style={cfQuietStyle}>
            {when === null
              ? null
              : row.askedByMe
                ? t('c2ApAskedByMe', { التاريخ: when })
                : t('c2ApAskedBy', {
                    الموظف: row.askedByName ?? t('commonNameNotResolved'),
                    التاريخ: when,
                  })}
          </p>
        </div>
        {row.stages.length === 0 ? (
          <WaitsFor row={row} />
        ) : (
          <StagesOf row={row} onChanged={onChanged} />
        )}
        {row.myTurn || canReachRecord(user, row.opens) ? (
          <div>
            <Link
              href={row.opens}
              style={rwTextLinkStyle}
              data-testid={`approval-open-${row.entityId}`}
            >
              {t(row.act === 'DECIDE' ? 'c2ApOpenToDecide' : 'c2ApOpen')}
            </Link>
          </div>
        ) : null}
      </div>
    </li>
  );
}
