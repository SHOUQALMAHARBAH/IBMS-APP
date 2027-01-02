'use client';

import Link from 'next/link';
import {
  getStaffChanges,
  lookedAtStaffAccess,
  type StaffChange,
} from '../../lib/access-request/access-request-api';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { formatDate } from '../../lib/i18n/format';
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
import { useAct } from '../employee/staff-form';
import {
  LoadFailed,
  useTabData,
  type TabRefusal,
} from '../regulatory-returns/shared';
import { osNoteLinkStyle } from '../staff/office-staff.styles';
import { Button, EmptyState, ErrorState, SkeletonList } from '../ui';

const refusal: TabRefusal = (t) =>
  permissionRefusalAnyOf(t, 'c1rTabStaff', ['user.manage', 'access.request']);

/** Whoever was recorded, or moved to another department, and whose access nobody looked at since. */
export function StaffTab() {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const gives = hasPermission(user, 'user.manage');
  const { data, error, reload } = useTabData(getStaffChanges, refusal);
  const act = useAct('c1rLookedAtError');

  if (error) {
    return (
      <LoadFailed
        message={error}
        onRetry={() => void reload()}
        testId="staff-changes-error"
      />
    );
  }
  if (data === null) {
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  }

  const moved = (person: StaffChange) =>
    person.department === null
      ? t('c1rJoinedNowhere')
      : !person.moved
        ? t('c1rJoined', { القسم: person.department })
        : person.fromDepartment === null
          ? t('c1rMovedTo', { القسم: person.department })
          : t('c1rMoved', {
              السابق: person.fromDepartment,
              القسم: person.department,
            });

  return (
    <div style={cfStackStyle}>
      {act.error ? (
        <ErrorState title={act.error} data-testid="staff-look-error" />
      ) : null}
      {data.length === 0 ? (
        <EmptyState
          title={t('c1rStaffEmpty')}
          description={t('c1rStaffEmptyNext')}
          data-testid="staff-changes-empty"
        />
      ) : (
        <>
          <p style={cfLineStyle}>
            {t(gives ? 'c1rStaffIntro' : 'c1rStaffIntroManager')}
          </p>
          <ul style={cfListStyle}>
            {data.map((person) => (
              <li
                key={person.employeeId}
                style={cfCardStyle}
                data-staff-change={person.employeeId}
              >
                <div style={cfRowStyle}>
                  <h3 style={cfHeadingStyle}>
                    <bdi>{person.name}</bdi>
                  </h3>
                  {person.position === null ? null : (
                    <span style={cfQuietStyle}>{person.position}</span>
                  )}
                </div>
                <p style={cfLineStyle}>{moved(person)}</p>
                <p style={cfQuietStyle}>
                  {t('c1rRecordedBy', {
                    الاسم: person.by ?? t('commonEmptyField'),
                    التاريخ: formatDate(person.at, language),
                  })}
                </p>
                <div style={cfRowStyle}>
                  {!gives ? (
                    <Link
                      href={`/access-requests?ask=${person.employeeId}`}
                      style={osNoteLinkStyle}
                    >
                      {t('c1rAsk')}
                    </Link>
                  ) : person.hasAccount ? (
                    <Link href="/settings/users" style={osNoteLinkStyle}>
                      {t('c1rSetAccess')}
                    </Link>
                  ) : (
                    <Link
                      href={`/employees/${person.employeeId}?tab=login`}
                      style={osNoteLinkStyle}
                    >
                      {t('c1rOpenAccount')}
                    </Link>
                  )}
                  {gives ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={act.busy}
                      onClick={() =>
                        void act.run(async () => {
                          await lookedAtStaffAccess(person.employeeId);
                          await reload();
                        })
                      }
                      data-testid={`staff-looked-${person.employeeId}`}
                    >
                      {t('c1rLookedAt')}
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
