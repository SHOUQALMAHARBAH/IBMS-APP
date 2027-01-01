'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import {
  REQUEST_STATES,
  getAccessRequests,
  type AccessRequest,
  type RequestState,
} from '../../lib/access-request/access-request-api';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { formatDate, formatWholeDay } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../lib/i18n/permission-refusal';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import {
  LoadFailed,
  useTabData,
  type TabRefusal,
} from '../regulatory-returns/shared';
import { osNoteLinkStyle } from '../staff/office-staff.styles';
import { Button, EmptyState, Note, SkeletonList, Tabs } from '../ui';
import { Pagination } from '../ui/Pagination';
import { AnswerPanel, type Answering } from './AnswerPanel';
import { REQUEST_STATE_WORD, permissionWords, roleWords } from './access-words';

const refusal: TabRefusal = (t) =>
  permissionRefusalAnyOf(t, 'c1rAccessRefusal', [
    'access.request',
    'user.manage',
  ]);

/** A manager reads what he asked for; whoever manages the users reads them all and answers. */
export function RequestsTab({ mayAsk }: { mayAsk: boolean }) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [state, setState] = useState<RequestState>('WAITING');
  const [page, setPage] = useState(0);
  const fetcher = useCallback(
    () => getAccessRequests(state, page),
    [state, page],
  );
  const { data, error, busy, reload } = useTabData(fetcher, refusal);
  const [answering, setAnswering] = useState<Answering | null>(null);
  const answers = hasPermission(user, 'user.manage');

  if (error) {
    return (
      <LoadFailed
        message={error}
        onRetry={() => void reload()}
        testId="access-requests-error"
      />
    );
  }
  if (data === null) {
    return <SkeletonList rows={5} label={t('commonLoading')} />;
  }

  const card = (request: AccessRequest) => (
    <li key={request.id} style={cfCardStyle} data-request={request.id}>
      <div style={cfRowStyle}>
        <h3 style={cfHeadingStyle}>
          <bdi>{request.employeeName}</bdi>
        </h3>
        <span style={cfQuietStyle}>
          {[request.position, request.department]
            .filter(Boolean)
            .join(language === 'AR' ? '، ' : ', ')}
        </span>
      </div>
      <p style={cfLineStyle}>
        {request.roles.length > 0
          ? t('c1rAsksRoles', {
              الأدوار: roleWords(request.roles, t, language),
            })
          : permissionWords(request.permissionCodes, language)}{' '}
        {request.untilDay === null ? null : (
          <strong>
            {t('c1rUntilDay', {
              التاريخ: formatWholeDay(request.untilDay, language),
            })}
          </strong>
        )}
      </p>
      <p style={cfLineStyle}>
        <bdi>{request.reason}</bdi>
      </p>
      <p style={cfQuietStyle}>
        {t('c1rAskedBy', {
          الاسم: request.askedBy ?? t('commonEmptyField'),
          التاريخ: formatDate(request.askedAt, language),
        })}
      </p>
      {request.decidedAt === null ? null : (
        <p style={cfQuietStyle}>
          {t('c1rDecidedBy', {
            الاسم: request.decidedBy ?? t('commonEmptyField'),
            التاريخ: formatDate(request.decidedAt, language),
          })}
          {request.decisionReason === null ? null : (
            <>
              {': '}
              <bdi>{request.decisionReason}</bdi>
            </>
          )}
        </p>
      )}
      {request.state === 'WAITING' && answers ? (
        request.mayAnswer ? (
          <>
            {request.hasAccount ? null : (
              <Note tone="warning">
                {t('c1rWaitsForAccount')}{' '}
                <Link
                  href={`/employees/${request.employeeId}?tab=login`}
                  style={osNoteLinkStyle}
                >
                  {t('c1rOpenAccount')}
                </Link>
              </Note>
            )}
            <div style={cfRowStyle}>
              {request.hasAccount ? (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => setAnswering({ act: 'GRANT', request })}
                  data-testid={`access-grant-${request.id}`}
                >
                  {t('c1rGrant')}
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setAnswering({ act: 'REFUSE', request })}
                data-testid={`access-refuse-${request.id}`}
              >
                {t('c1rRefuse')}
              </Button>
            </div>
          </>
        ) : (
          <p style={cfQuietStyle}>{t('c1rYoursToSee')}</p>
        )
      ) : null}
    </li>
  );

  return (
    <div style={cfStackStyle}>
      <Tabs
        label={t('c1rTabRequests')}
        active={state}
        onSelect={(key: string) => {
          setState(key as RequestState);
          setPage(0);
        }}
        tabs={REQUEST_STATES.map((key) => ({
          key,
          label: t(REQUEST_STATE_WORD[key]),
          count: data.counts[key],
        }))}
      />
      {data.items.length === 0 ? (
        <EmptyState
          title={t('c1rRequestsEmpty')}
          description={
            state === 'WAITING'
              ? t(mayAsk ? 'c1rRequestsEmptyAsk' : 'c1rRequestsEmptyAnswer')
              : undefined
          }
          data-testid="access-requests-empty"
        />
      ) : (
        <>
          <ul style={cfListStyle}>{data.items.map(card)}</ul>
          <Pagination
            page={data.page}
            pageSize={data.pageSize}
            total={data.total}
            onPageChange={setPage}
            busy={busy}
          />
        </>
      )}
      {answering ? (
        <AnswerPanel
          answering={answering}
          onClose={() => setAnswering(null)}
          onSaved={() => {
            setAnswering(null);
            void reload();
          }}
        />
      ) : null}
    </div>
  );
}
