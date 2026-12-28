'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { ApiError } from '../../lib/auth/api-client';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import { formatDate, formatNumber } from '../../lib/i18n/format';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  LEAVING_ELSEWHERE_KINDS,
  LEAVING_WORK_KINDS,
  getEmployeeLeaving,
  handOverEmployeeWork,
  type EmployeeLeaving,
  type LeavingElsewhereKind,
  type LeavingWorkItem,
  type LeavingWorkKind,
} from '../../lib/staff/employee-leaving-api';
import { canReachHref } from '../app/destinations';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Form,
  Note,
  PickList,
  SkeletonList,
} from '../ui';
import { FieldError } from '../ui/Field';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import {
  brLabelStyle,
  brPickFieldStyle,
  brRequiredMarkStyle,
} from '../broker-relations/broker-relations.styles';
import { CheckRow, NoteField, useAct } from './staff-form';
import {
  sfFormStyle,
  sfPlainListStyle,
  sfSectionHeadStyle,
} from './staff-file.styles';

/*
 * MODULE 16 item 15 — «ترك العمل»: what is open in an employee's name, listed and then handed to
 * ONE colleague by ONE act, before the account is closed. The record of it stays on this tab.
 */

const KIND_WORD: Record<LeavingWorkKind, TranslationKey> = {
  customers: 'm16eLvCustomers',
  leads: 'm16eLvLeads',
  prospects: 'm16eLvProspects',
  quoteRequests: 'm16eLvQuoteRequests',
  claims: 'm16eLvClaims',
  complaints: 'm16eLvComplaints',
  serviceRequests: 'm16eLvServiceRequests',
};

const ELSEWHERE_WORD: Record<LeavingElsewhereKind, TranslationKey> = {
  screeningCases: 'm16eLvScreeningCases',
  dataSubjectRequests: 'm16eLvDataSubjectRequests',
  calendarItems: 'm16eLvCalendarItems',
  accessReviews: 'm16eLvAccessReviews',
};

/** Where a record of each kind opens; the last two are read on their own list. */
const KIND_HREF: Partial<Record<LeavingWorkKind, string>> = {
  customers: '/customers',
  leads: '/leads',
  prospects: '/prospects',
  quoteRequests: '/rfqs',
  claims: '/claims',
};

/** A leaver may hold two hundred records of one kind; the first few answer «what is it». */
const SHOWN_AT_FIRST = 8;

export function LeavingTab({
  employeeId,
  onChanged,
}: {
  employeeId: string;
  onChanged: () => void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const allowed = hasPermission(user, 'employee.hand-over');
  const [view, setView] = useState<EmployeeLeaving | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setView(await getEmployeeLeaving(employeeId));
      setLoadError(null);
    } catch (err) {
      setView(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'm16eLvRefusalAct', 'employee.hand-over')
          : actionErrorText(err, t, 'm16eLvLoadError'),
      );
    }
  }, [employeeId, t]);

  useEffect(() => {
    if (!allowed) return;
    void (async () => {
      await load();
    })();
  }, [allowed, load]);

  if (!allowed) {
    return (
      <ErrorState
        title={permissionRefusal(t, 'm16eLvRefusalAct', 'employee.hand-over')}
        data-testid="leaving-refused"
      />
    );
  }
  if (loadError) {
    return <ErrorState title={loadError} data-testid="leaving-error" />;
  }
  if (view === null) {
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  }

  const done = message ? (
    <Note tone="info" role="status" data-testid="leaving-message">
      {message}
    </Note>
  ) : null;

  if (view.account === null) {
    return (
      <EmptyState
        title={t('m16eLvNoAccount')}
        description={t('m16eLvNoAccountDetail')}
        data-testid="leaving-no-account"
      />
    );
  }

  const kinds = LEAVING_WORK_KINDS.map((kind) => ({
    kind,
    items: view.work?.[kind] ?? [],
  })).filter((group) => group.items.length > 0);
  const elsewhere = LEAVING_ELSEWHERE_KINDS.filter(
    (kind) => (view.elsewhere?.[kind] ?? 0) > 0,
  );

  return (
    <div style={cfStackStyle} data-testid="employee-leaving">
      {done}
      {elsewhere.length > 0 ? (
        <Note tone="warning" data-testid="leaving-elsewhere">
          {t('m16eLvElsewhere', {
            الأعمال: elsewhere
              .map((kind) =>
                t('m16eLvKindCount', {
                  النوع: t(ELSEWHERE_WORD[kind]),
                  العدد: formatNumber(view.elsewhere?.[kind] ?? 0, language),
                }),
              )
              .join(' · '),
          })}
        </Note>
      ) : null}
      {view.total === 0 ? (
        <EmptyState
          title={t('m16eLvNothing')}
          description={t(
            view.account.isActive
              ? 'm16eLvNothingOpenAccount'
              : 'm16eLvNothingClosed',
          )}
          data-testid="leaving-nothing"
        />
      ) : (
        <>
          <div style={sfSectionHeadStyle}>
            <p style={cfLineStyle}>{t('m16eLvIntro')}</p>
            <Badge tone={view.account.isActive ? 'success' : 'neutral'}>
              {t(
                view.account.isActive
                  ? 'm16eLvAccountOpen'
                  : 'm16eLvAccountClosed',
              )}
            </Badge>
          </div>
          <h3 style={cfHeadingStyle} data-testid="leaving-total">
            {t('m16eLvTotal', { العدد: formatNumber(view.total, language) })}
          </h3>
          <ul style={cfListStyle}>
            {kinds.map((group) => (
              <WorkOfKind key={group.kind} {...group} />
            ))}
          </ul>
          <HandOverForm
            view={view}
            onDone={(next, sentence) => {
              setView(next);
              setMessage(sentence);
              onChanged();
            }}
          />
        </>
      )}

      {view.history.length > 0 ? (
        <section style={cfStackStyle} data-testid="leaving-history">
          <h3 style={cfHeadingStyle}>
            {t('m16eLvHistory', { العدد: view.history.length })}
          </h3>
          <ul style={cfListStyle}>
            {view.history.map((row) => (
              <li key={row.id} style={cfCardStyle} data-hand-over={row.id}>
                <p style={cfLineStyle} dir="auto">
                  {t('m16eLvHistoryLine', {
                    الاسم: row.toName,
                    التاريخ: formatDate(row.at, language),
                  })}
                </p>
                <p style={cfLineStyle}>
                  {LEAVING_WORK_KINDS.filter(
                    (kind) => (row.moved[kind] ?? 0) > 0,
                  )
                    .map((kind) =>
                      t('m16eLvKindCount', {
                        النوع: t(KIND_WORD[kind]),
                        العدد: formatNumber(row.moved[kind] ?? 0, language),
                      }),
                    )
                    .join(' · ')}
                </p>
                <p style={cfQuietStyle} dir="auto">
                  {t('m16eLvHistoryReason', { السبب: row.reason })}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function WorkOfKind({
  kind,
  items,
}: {
  kind: LeavingWorkKind;
  items: LeavingWorkItem[];
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [all, setAll] = useState(false);
  const base = KIND_HREF[kind];
  const opens = base !== undefined && canReachHref(user, base);
  const shown = all ? items : items.slice(0, SHOWN_AT_FIRST);

  function name(item: LeavingWorkItem): string {
    if (item.label && item.customerName) {
      return t('m16eLvItemOf', {
        السجل: item.label,
        العميل: item.customerName,
      });
    }
    return item.label ?? item.customerName ?? t('m16eLvNoLabel');
  }

  return (
    <li style={cfCardStyle} data-leaving-kind={kind}>
      <h4 style={cfHeadingStyle}>
        {t('m16eLvKindCount', {
          النوع: t(KIND_WORD[kind]),
          العدد: formatNumber(items.length, language),
        })}
      </h4>
      <ul style={sfPlainListStyle}>
        {shown.map((item) => (
          <li key={item.id}>
            {opens ? (
              <Link href={`${base}/${item.id}`}>
                <bdi>{name(item)}</bdi>
              </Link>
            ) : (
              <bdi>{name(item)}</bdi>
            )}
          </li>
        ))}
      </ul>
      {items.length > SHOWN_AT_FIRST ? (
        <div>
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={all}
            onClick={() => setAll(!all)}
            data-testid={`leaving-show-${kind}`}
          >
            {all
              ? t('m16eLvShowLess')
              : t('m16eLvShowAll', {
                  العدد: formatNumber(items.length, language),
                })}
          </Button>
        </div>
      ) : null}
    </li>
  );
}

function HandOverForm({
  view,
  onDone,
}: {
  view: EmployeeLeaving;
  onDone: (next: EmployeeLeaving, sentence: string) => void;
}) {
  const { t } = useLanguage();
  const { busy, error, run } = useAct('m16eActionError');
  const [toUserId, setToUserId] = useState('');
  const [reason, setReason] = useState('');
  const [close, setClose] = useState(false);
  const [toMissing, setToMissing] = useState(false);
  const active = view.account?.isActive === true;

  if (view.recipients.length === 0) {
    return (
      <Note tone="warning" data-testid="leaving-no-recipients">
        {t('m16eLvNoRecipients')}
      </Note>
    );
  }

  return (
    <section style={cfCardStyle}>
      <h3 style={cfHeadingStyle}>{t('m16eLvFormHeading')}</h3>
      <Form
        labels={{ handOverReason: t('m16eLvReason') }}
        style={sfFormStyle}
        data-testid="leaving-form"
        onValidSubmit={() => {
          setToMissing(toUserId === '');
          if (toUserId === '') return;
          const to =
            view.recipients.find((person) => person.id === toUserId)
              ?.fullName ?? '';
          void run(async () => {
            const next = await handOverEmployeeWork(view.employeeId, {
              toUserId,
              reason: reason.trim(),
              closeAccount: active && close,
            });
            onDone(
              next,
              t(active && close ? 'm16eLvDoneClosed' : 'm16eLvDone', {
                الاسم: to,
              }),
            );
          });
        }}
      >
        <div style={brPickFieldStyle}>
          <span style={brLabelStyle}>
            {t('m16eLvTo')}
            <span aria-hidden="true" style={brRequiredMarkStyle}>
              *
            </span>
          </span>
          <PickList
            label={t('m16eLvTo')}
            searchLabel={t('m16eLvToSearch')}
            options={view.recipients.map((person) => ({
              value: person.id,
              label: person.fullName,
            }))}
            selected={toUserId === '' ? [] : [toUserId]}
            onChange={(next) => {
              setToUserId(next[0] ?? '');
              setToMissing(false);
            }}
            testId="leaving-to"
            invalid={toMissing}
            describedBy={toMissing ? 'leaving-to-error' : undefined}
          />
          {toMissing ? (
            <FieldError id="leaving-to-error">
              {t('m16eLvToRequired')}
            </FieldError>
          ) : null}
        </div>
        <NoteField
          label={t('m16eLvReason')}
          hint={t('m16eReasonHint')}
          name="handOverReason"
          required
          minLength={10}
          value={reason}
          onChange={setReason}
          testId="leaving-reason"
        />
        {active ? (
          <div>
            <CheckRow
              checked={close}
              onChange={setClose}
              testId="leaving-close-account"
            >
              {t('m16eLvClose')}
            </CheckRow>
            <p style={cfQuietStyle}>{t('m16eLvCloseHint')}</p>
          </div>
        ) : null}
        {error ? (
          <ErrorState title={error} data-testid="leaving-act-error" />
        ) : null}
        <div data-act-submit="">
          <Button
            type="submit"
            variant="primary"
            loading={busy}
            // The list is not a native box, so the form cannot name it: it is said on the same
            // press as the empty reason, not on the one after.
            onClick={() => setToMissing(toUserId === '')}
            data-testid="leaving-submit"
          >
            {t(active && close ? 'm16eLvSubmitClose' : 'm16eLvSubmit')}
          </Button>
        </div>
      </Form>
    </section>
  );
}
