'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import {
  endTemporaryPermission,
  getTemporaryChoices,
  getTemporaryPermissions,
  type TemporaryPermission,
} from '../../lib/access-request/access-request-api';
import { permissionDisplayName } from '../../lib/admin/permission-names';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { formatDate, formatWholeDay } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  permissionRefusal,
  permissionRefusalAnyOf,
} from '../../lib/i18n/permission-refusal';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { useAct } from '../employee/staff-form';
import {
  LoadFailed,
  useTabData,
  type TabRefusal,
} from '../regulatory-returns/shared';
import { osNoteLinkStyle } from '../staff/office-staff.styles';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Note,
  SkeletonList,
} from '../ui';
import { Pagination } from '../ui/Pagination';
import { GivePanel } from './GivePanel';

const refusal: TabRefusal = (t) =>
  permissionRefusalAnyOf(t, 'c1rTabTemporary', [
    'access.temporary.grant',
    'user.manage',
  ]);
const choicesRefusal: TabRefusal = (t) =>
  permissionRefusal(t, 'c1rTabTemporary', 'access.temporary.grant');
const noChoices = () => Promise.resolve(null);

/** The permissions that end by themselves: who holds which until when, who gave it, and why. */
export function TemporaryTab() {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const mayGive = hasPermission(user, 'access.temporary.grant');
  const [page, setPage] = useState(0);
  const fetcher = useCallback(() => getTemporaryPermissions(page), [page]);
  const { data, error, busy, reload } = useTabData(fetcher, refusal);
  const choices = useTabData(
    mayGive ? getTemporaryChoices : noChoices,
    choicesRefusal,
  );
  const ending = useAct('c1rEndError');
  const [toEnd, setToEnd] = useState<TemporaryPermission | null>(null);
  const [giving, setGiving] = useState(false);
  const [given, setGiven] = useState<string | null>(null);

  const failed = error ?? choices.error;
  if (failed) {
    return (
      <LoadFailed
        message={failed}
        onRetry={() => {
          void reload();
          void choices.reload();
        }}
        testId="temporary-error"
      />
    );
  }
  if (data === null) {
    return <SkeletonList rows={5} label={t('commonLoading')} />;
  }

  const lastDay = choices.data?.lastDay ?? null;
  const word = (row: TemporaryPermission) =>
    permissionDisplayName(row.code, language);
  const person = (name: string | null) => name ?? t('commonEmptyField');

  const card = (row: TemporaryPermission) => (
    <li key={row.id} style={cfCardStyle} data-temporary={row.id}>
      <div style={cfRowStyle}>
        <h3 style={cfHeadingStyle}>
          <bdi>{person(row.personName)}</bdi>
        </h3>
        <span>{word(row)}</span>
        {row.endedAt === null ? (
          <strong>
            {t('c1rUntilDay', {
              التاريخ: formatWholeDay(row.untilDay, language),
            })}
          </strong>
        ) : null}
      </div>
      <p style={cfLineStyle}>
        <bdi>{row.reason}</bdi>
      </p>
      <p style={cfQuietStyle}>
        {t('c1rGivenBy', {
          الاسم: person(row.givenBy),
          التاريخ: formatDate(row.startsAt, language),
        })}
        {row.onRequest
          ? `${language === 'AR' ? '، ' : ', '}${t('c1rOnRequest')}`
          : null}
      </p>
      {row.endedAt !== null ? (
        <p style={cfQuietStyle}>
          {row.endedBy === null
            ? t('c1rEndedItself', {
                التاريخ: formatWholeDay(row.untilDay, language),
              })
            : t('c1rEndedBy', {
                الاسم: row.endedBy,
                التاريخ: formatDate(row.endedAt, language),
              })}
        </p>
      ) : mayGive ? (
        <div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setToEnd(row)}
            data-testid={`temporary-end-${row.id}`}
          >
            {t('c1rEndNow')}
          </Button>
        </div>
      ) : null}
    </li>
  );

  return (
    <div style={cfStackStyle}>
      {!mayGive || choices.data === null ? null : lastDay === null ? (
        <Note tone="warning" data-testid="temporary-no-longest">
          {t('c1rNoLongest')}{' '}
          {hasPermission(user, 'sla.policy.read') ? (
            <Link href="/sla-policies" style={osNoteLinkStyle}>
              {t('c1rOpenDurations')}
            </Link>
          ) : null}
        </Note>
      ) : (
        <div>
          <Button
            variant="primary"
            onClick={() => {
              setGiven(null);
              setGiving(true);
            }}
            data-testid="temporary-give"
          >
            {t('c1rGive')}
          </Button>
        </div>
      )}
      {given ? (
        <Note role="status" data-testid="temporary-given">
          {t('c1rGiven', { التاريخ: formatWholeDay(given, language) })}
        </Note>
      ) : null}
      {ending.error ? (
        <ErrorState title={ending.error} data-testid="temporary-end-error" />
      ) : null}

      <h2 style={cfHeadingStyle}>{t('c1rRunning')}</h2>
      {data.running.length === 0 ? (
        <EmptyState
          title={t('c1rRunningEmpty')}
          description={t('c1rRunningEmptyNext')}
          data-testid="temporary-empty"
        />
      ) : (
        <ul style={cfListStyle}>{data.running.map(card)}</ul>
      )}

      <h2 style={cfHeadingStyle}>{t('c1rEnded')}</h2>
      {data.ended.items.length === 0 ? (
        <p style={cfQuietStyle}>{t('c1rEndedEmpty')}</p>
      ) : (
        <>
          <ul style={cfListStyle}>{data.ended.items.map(card)}</ul>
          <Pagination
            page={data.ended.page}
            pageSize={data.ended.pageSize}
            total={data.ended.total}
            onPageChange={setPage}
            busy={busy}
          />
        </>
      )}

      {giving && choices.data !== null && lastDay !== null ? (
        <GivePanel
          choices={choices.data}
          lastDay={lastDay}
          onClose={() => setGiving(false)}
          onSaved={(untilDay) => {
            setGiving(false);
            setGiven(untilDay);
            void reload();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={toEnd !== null}
        heading={t('c1rEndNow')}
        body={
          toEnd === null
            ? null
            : t('c1rEndSure', {
                الصلاحية: word(toEnd),
                الاسم: person(toEnd.personName),
              })
        }
        confirmLabel={t('c1rEndNow')}
        cancelLabel={t('commonCancel')}
        busy={ending.busy}
        onCancel={() => setToEnd(null)}
        onConfirm={() =>
          void ending.run(async () => {
            const row = toEnd;
            setToEnd(null);
            if (row === null) return;
            await endTemporaryPermission(row.id);
            await reload();
          })
        }
        testId="temporary-end-dialog"
      />
    </div>
  );
}
