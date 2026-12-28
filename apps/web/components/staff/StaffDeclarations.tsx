'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  getOfficeStaff,
  getPrivacyOfficer,
  type OfficeStaffView,
  type PrivacyOfficerView,
} from '../../lib/staff/office-staff-api';
import { Note } from '../ui';
import { cfHeadingStyle, cfLineStyle } from '../claim/claim-follow.styles';
import { rrSectionStyle } from '../regulatory-returns/regulatory-returns.styles';
import { osDeclarationsStyle, osNoteLinkStyle } from './office-staff.styles';
import { OFFICER_GAP_LABEL, uncoveredCount } from './office-staff-words';

/*
 * MODULE 16 items 11 and 12 — on the compliance screen: what the office lacks in staff, and what
 * the data-protection officer's record lacks, each with the way to where it is completed.
 *
 * Two reads under two codes, each asked only for its holder and each failing on its own. Nothing
 * is drawn when nothing is missing: the screen is the licence's, and this is a word at its top.
 */

type Read<T> = T | 'failed' | null;

export function StaffDeclarations({
  readStaff,
  readOfficer,
}: {
  readStaff: boolean;
  readOfficer: boolean;
}) {
  const { t, language } = useLanguage();
  const [staff, setStaff] = useState<Read<OfficeStaffView>>(null);
  const [officer, setOfficer] = useState<Read<PrivacyOfficerView>>(null);

  useEffect(() => {
    let live = true;
    if (readStaff) {
      getOfficeStaff()
        .then((view) => live && setStaff(view))
        .catch(() => live && setStaff('failed'));
    }
    if (readOfficer) {
      getPrivacyOfficer()
        .then((view) => live && setOfficer(view))
        .catch(() => live && setOfficer('failed'));
    }
    return () => {
      live = false;
    };
  }, [readStaff, readOfficer]);

  const lines: { key: string; text: string; href?: string; link?: string }[] =
    [];
  if (staff === 'failed') {
    lines.push({ key: 'staff-failed', text: t('m16oDeclStaffFailed') });
  } else if (staff !== null) {
    if ((staff.staff?.approvedShort ?? 0) > 0) {
      lines.push({
        key: 'approved',
        text: t('m16oApprovedShort', { العدد: staff.staff.approvedShort }),
        href: '/office-staff?tab=staff',
        link: t('m16oDeclStaffLink'),
      });
    }
    if ((staff.staff?.branchesShort ?? 0) > 0) {
      lines.push({
        key: 'branches',
        text: t('m16oBranchesShort', { العدد: staff.staff.branchesShort }),
        href: '/office-staff?tab=staff',
        link: t('m16oDeclStaffLink'),
      });
    }
    const vacant = uncoveredCount(staff.vacancies ?? []);
    if (vacant > 0) {
      lines.push({
        key: 'vacant',
        text: t('m16oDeclVacant', { العدد: vacant }),
        href: '/office-staff?tab=vacancies',
        link: t('m16oDeclVacancyLink'),
      });
    }
  }
  if (officer === 'failed') {
    lines.push({ key: 'officer-failed', text: t('m16oDeclOfficerFailed') });
  } else if (officer !== null && (officer.gaps ?? []).length > 0) {
    lines.push({
      key: 'officer',
      text: officer.gaps.includes('NO_OFFICER')
        ? t('m16oDeclNoOfficer')
        : t('m16oDeclOfficer', {
            القائمة: officer.gaps
              .map((gap) => t(OFFICER_GAP_LABEL[gap]))
              .join(language === 'AR' ? '، ' : ', '),
          }),
      href: '/office-staff?tab=officer',
      link: t('m16oDeclOfficerLink'),
    });
  }

  if (lines.length === 0) return null;
  return (
    <Note
      tone="warning"
      style={osDeclarationsStyle}
      data-testid="staff-declarations"
    >
      <div style={rrSectionStyle}>
        <h2 style={cfHeadingStyle}>{t('m16oDeclHeading')}</h2>
        {lines.map((line) => (
          <p key={line.key} style={cfLineStyle} data-staff-gap={line.key}>
            {line.text}
            {line.href ? (
              <>
                {' '}
                <Link href={line.href} style={osNoteLinkStyle}>
                  {line.link}
                </Link>
              </>
            ) : null}
          </p>
        ))}
      </div>
    </Note>
  );
}
