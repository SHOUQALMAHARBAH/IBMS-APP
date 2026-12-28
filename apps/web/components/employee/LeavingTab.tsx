'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { ApiError } from '../../lib/auth/api-client';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import { formatDate, formatList, formatNumber } from '../../lib/i18n/format';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  LEAVING_CODED_KINDS,
  LEAVING_WORK_KINDS,
  getEmployeeLeaving,
  handOverEmployeeWork,
  type EmployeeLeaving,
  type LeavingCodedKind,
  type LeavingCodedWork,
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
 * MODULE 16 item 15 — «ترك العمل»: what is open in an employee's name, listed and then handed over
 * by ONE act, before the account is closed. Seven kinds go to one colleague; four go each to a
 * holder of their own permission (owner decision 239). The record of it stays on this tab.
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

const CODED_WORD: Record<LeavingCodedKind, TranslationKey> = {
  screeningCases: 'm16eLvScreeningCases',
  dataSubjectRequests: 'm16eLvDataSubjectRequests',
  calendarItems: 'm16eLvCalendarItems',
  accessReviews: 'm16eLvAccessReviews',
};

const MOVED_WORD = { ...KIND_WORD, ...CODED_WORD };

const STAYS_WORD: Record<
  NonNullable<LeavingCodedWork['staysBecause']>,
  TranslationKey
> = {
  NOBODY_HOLDS_IT: 'm11sLvNobodyHoldsIt',
  ONLY_THE_PERSON_REVIEWED: 'm11sLvOnlyThePersonReviewed',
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
  const coded = view.codedWork.filter((work) => work.count > 0);

  return (
    <div style={cfStackStyle} data-testid="employee-leaving">
      {done}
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
            {coded.map((work) => (
              <li
                key={work.kind}
                style={cfCardStyle}
                data-leaving-kind={work.kind}
              >
                <h4 style={cfHeadingStyle}>
                  {t('m16eLvKindCount', {
                    النوع: t(CODED_WORD[work.kind]),
                    العدد: formatNumber(work.count, language),
                  })}
                </h4>
                {work.staysBecause ? (
                  <Note
                    tone="warning"
                    data-testid={`leaving-stays-${work.kind}`}
                  >
                    {t(STAYS_WORD[work.staysBecause])}
                  </Note>
                ) : (
                  <p style={cfQuietStyle}>{t('m11sLvCodedKind')}</p>
                )}
              </li>
            ))}
          </ul>
          {view.movable === 0 ? (
            <EmptyState
              title={t('m11sLvNothingToMove')}
              description={t(
                view.account.isActive
                  ? 'm16eLvNothingOpenAccount'
                  : 'm16eLvNothingClosed',
              )}
              data-testid="leaving-nothing-to-move"
            />
          ) : (
            <HandOverForm
              view={view}
              onDone={(next, sentence) => {
                setView(next);
                setMessage(sentence);
                onChanged();
              }}
            />
          )}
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
                  {[...LEAVING_WORK_KINDS, ...LEAVING_CODED_KINDS]
                    .filter((kind) => (row.moved[kind] ?? 0) > 0)
                    .map((kind) =>
                      t('m16eLvKindCount', {
                        النوع: t(MOVED_WORD[kind]),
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
    if (item.blocked) {
      return item.label
        ? t('m16eLvItemOf', {
            السجل: item.label,
            العميل: t('m11sLvBlockedFile'),
          })
        : t('m11sLvBlockedFile');
    }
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
            {opens && !item.blocked ? (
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

type Choices = Partial<Record<'general' | LeavingCodedKind, string>>;

function HandOverForm({
  view,
  onDone,
}: {
  view: EmployeeLeaving;
  onDone: (next: EmployeeLeaving, sentence: string) => void;
}) {
  const { t, language } = useLanguage();
  const { busy, error, run } = useAct('m16eActionError');
  const [chosen, setChosen] = useState<Choices>({});
  const [pressed, setPressed] = useState(false);
  const [reason, setReason] = useState('');
  const [close, setClose] = useState(false);
  const active = view.account?.isActive === true;
  const general = LEAVING_WORK_KINDS.some(
    (kind) => (view.work?.[kind].length ?? 0) > 0,
  );
  const coded = view.codedWork.filter((work) => work.movable > 0);

  if (general && view.recipients.length === 0) {
    return (
      <Note tone="warning" data-testid="leaving-no-recipients">
        {t('m16eLvNoRecipients')}
      </Note>
    );
  }

  const boxes = [
    ...(general
      ? [
          {
            key: 'general' as const,
            label: t('m16eLvTo'),
            people: view.recipients,
            testId: 'leaving-to',
            hint: null,
          },
        ]
      : []),
    ...coded.map((work) => ({
      key: work.kind,
      label: t('m11sLvToKind', { النوع: t(CODED_WORD[work.kind]) }),
      people: work.recipients,
      testId: `leaving-to-${work.kind}`,
      hint:
        work.kind === 'dataSubjectRequests' ? t('m11sLvRequestClock') : null,
    })),
  ];

  function submit() {
    setPressed(true);
    if (boxes.some((box) => !chosen[box.key])) return;
    const names = [
      ...new Set(
        boxes.map(
          (box) =>
            box.people.find((p) => p.id === chosen[box.key])?.fullName ?? '',
        ),
      ),
    ];
    const recipients = Object.fromEntries(
      coded.map((work) => [work.kind, chosen[work.kind]]),
    );
    void run(async () => {
      const next = await handOverEmployeeWork(view.employeeId, {
        ...(general ? { toUserId: chosen.general } : {}),
        ...(coded.length > 0 ? { recipients } : {}),
        reason: reason.trim(),
        closeAccount: active && close,
      });
      const sentence = t(active && close ? 'm16eLvDoneClosed' : 'm16eLvDone', {
        الاسم: formatList(names, language),
      });
      onDone(
        next,
        next.total === 0 ? sentence : `${sentence} ${t('m11sLvSomeStay')}`,
      );
    });
  }

  return (
    <section style={cfCardStyle}>
      <h3 style={cfHeadingStyle}>{t('m16eLvFormHeading')}</h3>
      <Form
        labels={{ handOverReason: t('m16eLvReason') }}
        style={sfFormStyle}
        data-testid="leaving-form"
        onValidSubmit={submit}
      >
        {boxes.map((box) => {
          const missing = pressed && !chosen[box.key];
          const errorId = `${box.testId}-error`;
          return (
            <div key={box.key} style={brPickFieldStyle}>
              <span style={brLabelStyle}>
                {box.label}
                <span aria-hidden="true" style={brRequiredMarkStyle}>
                  *
                </span>
              </span>
              <PickList
                label={box.label}
                searchLabel={t('m16eLvToSearch')}
                options={box.people.map((person) => ({
                  value: person.id,
                  label: person.fullName,
                }))}
                selected={chosen[box.key] ? [chosen[box.key] as string] : []}
                onChange={(next) =>
                  setChosen((now) => ({ ...now, [box.key]: next[0] }))
                }
                testId={box.testId}
                invalid={missing}
                describedBy={missing ? errorId : undefined}
              />
              {box.hint ? <p style={cfQuietStyle}>{box.hint}</p> : null}
              {missing ? (
                <FieldError id={errorId}>
                  {box.key === 'general'
                    ? t('m16eLvToRequired')
                    : t('m11sLvToKindRequired')}
                </FieldError>
              ) : null}
            </div>
          );
        })}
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
            // The lists are not native boxes, so the form cannot name them: they are said on the
            // same press as the empty reason, not on the one after.
            onClick={() => setPressed(true)}
            data-testid="leaving-submit"
          >
            {t(active && close ? 'm16eLvSubmitClose' : 'm16eLvSubmit')}
          </Button>
        </div>
      </Form>
    </section>
  );
}
