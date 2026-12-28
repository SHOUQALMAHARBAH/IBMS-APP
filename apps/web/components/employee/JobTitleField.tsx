'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../lib/auth/auth-context';
import { useLanguage } from '../../lib/i18n/language-context';
import { listJobTitles, type JobTitle } from '../../lib/staff/job-title-api';
import { canReachHref } from '../app/destinations';
import { Field, Select, TextInput } from '../ui';
import { cfQuietStyle } from '../claim/claim-follow.styles';

/*
 * MODULE 16 item 1 — a job title is CHOSEN from the office's own list.
 *
 * An office that has not written its list yet is not stopped: the box stays a written one and
 * says where the list is made. A title written by hand before the list existed stays on the
 * record until somebody chooses another in its place.
 */

/** Chosen to EMPTY the title; «» means nobody touched the box. */
export const NO_TITLE = 'none';

/** `null` while the list is on its way; `failed` when it did not arrive. */
export function useJobTitles(wanted: boolean): {
  titles: JobTitle[] | null;
  failed: boolean;
} {
  const [state, setState] = useState<{
    titles: JobTitle[] | null;
    failed: boolean;
  }>({ titles: null, failed: false });
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    listJobTitles()
      .then((rows) => {
        if (live)
          setState({
            titles: Array.isArray(rows) ? rows : [],
            failed: !Array.isArray(rows),
          });
      })
      .catch(() => {
        if (live) setState({ titles: [], failed: true });
      });
    return () => {
      live = false;
    };
  }, [wanted]);
  return state;
}

/** The title on the list that the record carries, found by its words. */
export function titleOnRecord(
  titles: readonly JobTitle[] | null,
  position: string | null,
): JobTitle | undefined {
  return (titles ?? []).find((title) => title.nameAr === position);
}

export function JobTitleField({
  label,
  titles,
  failed,
  recorded = null,
  titleId,
  onTitle,
  position,
  onPosition,
  testId,
}: {
  label: string;
  titles: JobTitle[] | null;
  failed: boolean;
  /** What the record carries today; null on a new one. */
  recorded?: string | null;
  titleId: string;
  onTitle: (id: string) => void;
  position: string;
  onPosition: (value: string) => void;
  testId: string;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const held = titleOnRecord(titles, recorded);
  // A retired title is offered only to the record that already carries it.
  const offered = (titles ?? []).filter(
    (title) => !title.retired || title.id === held?.id,
  );

  if (offered.length > 0) {
    const kept = recorded !== null && recorded !== '' && held === undefined;
    return (
      <Field
        label={label}
        name="jobTitleId"
        hint={
          kept
            ? t('m16eTitleFreeKept', { المسمّى: recorded })
            : t('m16eTitleOptionalHint')
        }
      >
        {(props) => (
          <Select
            {...props}
            name="jobTitleId"
            value={titleId === '' ? (held?.id ?? '') : titleId}
            onChange={(e) => onTitle(e.target.value)}
            data-testid={testId}
          >
            {held === undefined ? (
              <option value="">{t('m16eTitleNone')}</option>
            ) : null}
            {recorded ? (
              <option value={NO_TITLE}>{t('m11sTitleEmpty')}</option>
            ) : null}
            {offered.map((title) => (
              <option key={title.id} value={title.id}>
                {language === 'EN' && title.nameEn
                  ? title.nameEn
                  : title.nameAr}
              </option>
            ))}
          </Select>
        )}
      </Field>
    );
  }

  return (
    <div data-job-title-written="">
      <Field label={label} name="position">
        {(props) => (
          <TextInput
            {...props}
            name="position"
            dir="auto"
            maxLength={200}
            // Until the list answers nobody can say whether this is a written box or a chosen one.
            disabled={titles === null}
            value={position}
            onChange={(e) => onPosition(e.target.value)}
            data-testid={testId}
          />
        )}
      </Field>
      {titles === null ? null : failed ? (
        <p style={cfQuietStyle}>{t('m16eTitleListMissing')}</p>
      ) : (
        <p style={cfQuietStyle}>
          {t('m16eTitleListEmpty')}{' '}
          {canReachHref(user, '/settings/job-titles') ? (
            <Link href="/settings/job-titles">
              {t('m16eTitleListEmptyLink')}
            </Link>
          ) : (
            t('m16eTitleListEmptyAsk')
          )}
        </p>
      )}
    </div>
  );
}
