'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import { pageStackStyle } from '../../../components/lead/lead.styles';
import { ListPage } from '../../../components/templates';
import {
  Badge,
  Button,
  ErrorState,
  Field,
  TextInput,
} from '../../../components/ui';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import type { MeResponse } from '../../../lib/auth/auth-api';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import {
  listCustomerMessages,
  MESSAGE_CHANNEL_LABEL,
  MESSAGE_KIND_LABEL,
  MESSAGE_STAGES,
  SENT_STATE_LABEL,
  SENT_STATE_TONE,
  type MessageStage,
  type SentMessage,
} from '../../../lib/customer-statement/statement-api';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate, formatDateTime } from '../../../lib/i18n/format';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../lib/i18n/translations';

/**
 * MODULE 17 item 7 — who was sent what, when, by which channel, and what failed. A row opens the record
 * the message was about, where it is sent again; ⛔ what a message said is not shown here.
 */
const STAGE: Readonly<
  Record<MessageStage, { label: TranslationKey; empty: TranslationKey }>
> = {
  ALL: { label: 'm17MsAll', empty: 'm17MsEmptyAll' },
  FAILED: { label: 'm17StStateFailed', empty: 'm17MsEmptyFailed' },
  MAY_HAVE_ARRIVED: {
    label: 'm17StStateMayHaveArrived',
    empty: 'm17MsEmptyMayHaveArrived',
  },
  SENT: { label: 'm17MsStageSent', empty: 'm17MsEmptySent' },
};

export default function CustomerMessagesPage() {
  return (
    <Suspense fallback={null}>
      <CustomerMessages />
    </Suspense>
  );
}

/** What was said by phone or handed to him was not «sent». */
const stateWord = (row: SentMessage): TranslationKey =>
  row.state === 'SENT' && ['PHONE', 'IN_PERSON'].includes(row.channel)
    ? 'm17MsTold'
    : SENT_STATE_LABEL[row.state];

/** The screen where the message is sent again, for a reader who may open it. */
function whereItIs(row: SentMessage, user: MeResponse): string | undefined {
  switch (row.about.type) {
    case 'CustomerStatement':
      return hasPermission(user, 'customer-statement.prepare')
        ? `/customer-statements/${row.about.id}`
        : undefined;
    case 'Mandate':
      return hasPermission(user, 'mandate.read')
        ? `/mandates?customer=${row.customer.id}`
        : undefined;
    case 'Policy':
      return hasPermission(user, 'policy.read')
        ? `/policies/${row.about.id}`
        : undefined;
    case 'Claim':
      return hasPermission(user, 'claim.read')
        ? `/claims/${row.about.id}`
        : undefined;
    case 'PrivacyNotice':
      return hasPermission(user, 'privacy-notice.notify')
        ? '/privacy-notices'
        : undefined;
    default:
      return undefined;
  }
}

function CustomerMessages() {
  const router = useRouter();
  const address = useSearchParams();
  const customerId = address.get('customer') ?? undefined;
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const canRead = hasPermission(user, 'customer-message.read');
  const [stage, setStage] = useState<MessageStage>(
    MESSAGE_STAGES.find((s) => s === address.get('stage')) ?? 'ALL',
  );
  const [term, setTerm] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{
    stage: MessageStage;
    list: Awaited<ReturnType<typeof listCustomerMessages>>;
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const later = setTimeout(() => {
      setSearch(term.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(later);
  }, [term]);

  // Only the newest question may answer: a slower, older one would cover the list asked for last.
  const asked = useRef(0);
  const load = useCallback(async () => {
    if (!canRead) return;
    const mine = ++asked.current;
    setBusy(true);
    try {
      const list = await listCustomerMessages({
        stage,
        customerId,
        q: search,
        page,
      });
      if (mine !== asked.current) return;
      setData({ stage, list });
      setLoadError(null);
    } catch (err) {
      if (mine !== asked.current) return;
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'm17MsRefusalAct', 'customer-message.read')
          : actionErrorText(err, t, 'm17StLoadError'),
      );
    } finally {
      if (mine === asked.current) setBusy(false);
    }
  }, [canRead, stage, customerId, search, page, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (!user) return null;
  if (!canRead)
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusal(
            t,
            'm17MsRefusalAct',
            'customer-message.read',
          )}
        />
      </main>
    );

  const shown = data?.stage === stage ? data.list : null;
  const one = customerId ? shown?.items[0]?.customer.name : undefined;
  return (
    <main style={pageStackStyle}>
      <ListPage
        title={
          one ? t('m17MsTitleOf', { العميل: one }) : t('navCustomerMessages')
        }
        description={t('m17MsIntro')}
        createAction={
          customerId ? (
            <Button
              variant="secondary"
              onClick={() => router.push('/customer-messages')}
              data-testid="messages-all"
            >
              {t('m17MsShowAll')}
            </Button>
          ) : null
        }
        list={{
          testId: 'customer-messages',
          stages: MESSAGE_STAGES.map((key) => ({
            key,
            label: t(STAGE[key].label),
            count: data?.list.counts[key],
          })),
          selected: stage,
          onSelectStage: (key) => {
            const next = MESSAGE_STAGES.find((s) => s === key);
            if (!next) return;
            setStage(next);
            setPage(0);
          },
          columns: [
            t('m17MsColState'),
            t('m17MsColKind'),
            t('m17MsColChannel'),
            t('m17MsColAt'),
            t('m17MsColBy'),
          ],
          columnKinds: [null, null, null, null, 'person'],
          filters: customerId ? undefined : (
            <Field label={t('m17StSearch')} name="search">
              {(fp) => (
                <TextInput
                  {...fp}
                  type="search"
                  name="search"
                  value={term}
                  maxLength={120}
                  onChange={(e) => setTerm(e.target.value)}
                  data-testid="messages-search"
                />
              )}
            </Field>
          ),
          rows:
            shown?.items.map((row) => ({
              id: row.id,
              name: row.customer.name,
              href: whereItIs(row, user),
              cells: [
                <Badge key="state" tone={SENT_STATE_TONE[row.state]}>
                  {t(stateWord(row))}
                </Badge>,
                t(MESSAGE_KIND_LABEL[row.kind] ?? 'commonEmptyField'),
                t(MESSAGE_CHANNEL_LABEL[row.channel] ?? 'commonEmptyField'),
                row.at.length === 10
                  ? formatDate(row.at, language)
                  : formatDateTime(row.at, language),
                <bdi key="by">{row.byName ?? t('commonEmptyField')}</bdi>,
              ],
            })) ?? null,
          loadError,
          page,
          pageSize: shown?.pageSize ?? 25,
          total: shown?.total ?? 0,
          onPageChange: setPage,
          busy,
          labels: {
            name: t('m17StColCustomer'),
            empty: t(search ? 'm17StEmptySearch' : STAGE[stage].empty),
            stripLabel: t('navCustomerMessages'),
            terminalStripLabel: t('navCustomerMessages'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
        }}
      />
    </main>
  );
}
