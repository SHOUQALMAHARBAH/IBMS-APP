'use client';

import { useEffect, useState } from 'react';
import { CustomerLine } from '../record-life/customer-line';
import {
  Button,
  ErrorState,
  KeyValue,
  Ltr,
  SidePanel,
  SkeletonList,
} from '../ui';
import { quietLineStyle } from '../ui/design-system.styles';
import {
  getAuditEntry,
  type AuditChange,
  type AuditEntryDetail,
  type AuditShown,
} from '../../lib/audit-trail/audit-trail-api';
import {
  auditFieldWord,
  auditValueWord,
} from '../../lib/audit-trail/audit-words';
import { auditTypeWordKey } from '../../lib/audit-trail/record-entity-types';
import { isPermissionRefused } from '../../lib/auth/api-client';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { refusalSentence } from '../../lib/i18n/field-error';
import {
  formatDate,
  formatDateTime,
  formatNumber,
} from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import {
  changeListStyle,
  changeStyle,
  entryStackStyle,
  fieldNameStyle,
  notShownStyle,
  shownValueStyle,
} from './audit-entry.styles';

const WHY_NOT_SHOWN = {
  NOT_PERMITTED: 'm11aNotPermitted',
  ERASED: 'm11aErased',
  NOT_KEPT: 'm11aNotKept',
} as const;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Starts like a number, an e-mail or a reference, so it is read left to right in an Arabic line. */
const READS_LEFT_TO_RIGHT = /^[\d+]|^[\w.+-]+@/;

function Shown({
  kind,
  field,
  shown,
}: {
  kind: string;
  field: string;
  shown: AuditShown;
}) {
  const { t, language } = useLanguage();
  switch (shown.kind) {
    case 'NOT_PERMITTED':
    case 'ERASED':
    case 'NOT_KEPT':
      return <span style={notShownStyle}>{t(WHY_NOT_SHOWN[shown.kind])}</span>;
    case 'YES_NO':
      return <span>{shown.value ? t('commonYes') : t('commonNo')}</span>;
    case 'NUMBER':
      return (
        <Ltr>
          {/year/i.test(field)
            ? String(shown.value)
            : formatNumber(shown.value, language)}
        </Ltr>
      );
    case 'DATE':
      return (
        <span>
          {DAY.test(shown.value) || shown.value.endsWith('T00:00:00.000Z')
            ? formatDate(shown.value, language)
            : formatDateTime(shown.value, language)}
        </span>
      );
    case 'AMOUNT':
      // As it was written: the row does not say whether it is money, a rate or a count.
      return <Ltr>{shown.value}</Ltr>;
    case 'WORD': {
      const word =
        auditValueWord(kind, field, shown.value) ??
        auditTypeWordKey(shown.value);
      return word === null ? (
        <span style={notShownStyle}>{t('m11aStoredWord')}</span>
      ) : (
        <span>{t(word)}</span>
      );
    }
    case 'TEXT':
      return READS_LEFT_TO_RIGHT.test(shown.value) ? (
        <Ltr>{shown.value}</Ltr>
      ) : (
        <bdi style={shownValueStyle}>{shown.value}</bdi>
      );
  }
}

function Side({
  kind,
  field,
  values,
}: {
  kind: string;
  field: string;
  values: AuditShown[];
}) {
  const { t } = useLanguage();
  if (values.length === 0) {
    return <span style={notShownStyle}>{t('m11aEmptyValue')}</span>;
  }
  return (
    <>
      {values.map((shown, i) => (
        <div key={i}>
          <Shown kind={kind} field={field} shown={shown} />
        </div>
      ))}
    </>
  );
}

function Change({ kind, change }: { kind: string; change: AuditChange }) {
  const { t } = useLanguage();
  const word = auditFieldWord(change.field);
  const side = (values: AuditShown[]) => (
    <Side kind={kind} field={change.field} values={values} />
  );
  return (
    <li style={changeStyle} data-audit-change={change.field}>
      <span style={fieldNameStyle}>
        {word === null ? t('m11aOtherField') : t(word)}
      </span>
      <KeyValue
        rows={[
          // A record that was only created has nothing before: one line, not an empty one above it.
          ...(change.before.length > 0
            ? [{ term: t('m11aBefore'), value: side(change.before) }]
            : []),
          { term: t('m11aAfter'), value: side(change.after) },
        ]}
      />
    </li>
  );
}

/**
 * ONE ENTRY OF THE TRAIL, OPENED — owner decision 240.
 *
 * The row itself holds ids and the names of the fields. What stood in them is kept, encrypted, with the
 * customer's file and is asked for here, one entry at a time; the api writes down who opened it.
 */
export function AuditEntryPanel({
  entryId,
  onClose,
}: {
  entryId: string | null;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  return (
    <SidePanel
      open={entryId !== null}
      heading={t('m11aDetailsHeading')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      testId="audit-entry"
    >
      {entryId === null ? null : <Entry key={entryId} id={entryId} />}
    </SidePanel>
  );
}

function Entry({ id }: { id: string }) {
  const { t, language } = useLanguage();
  const [entry, setEntry] = useState<AuditEntryDetail | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let left = false;
    getAuditEntry(id)
      .then((e) => !left && setEntry(e))
      .catch((e: unknown) => !left && setError(e));
    return () => {
      left = true;
    };
  }, [id, attempt]);

  if (error !== null) {
    const refused = isPermissionRefused(error);
    return (
      <ErrorState
        title={
          refused
            ? permissionRefusal(t, 'm11aDetailsRefusalAct', 'audit-log.read')
            : (refusalSentence(error, t) ?? t('m11aDetailsLoadError'))
        }
        action={
          refused ? undefined : (
            <Button
              onClick={() => {
                setError(null);
                setAttempt((n) => n + 1);
              }}
            >
              {t('m12cRetry')}
            </Button>
          )
        }
      />
    );
  }
  if (entry === null) return <SkeletonList label={t('m11aDetailsLoading')} />;

  const kindWord = auditTypeWordKey(entry.entityType);
  return (
    <div style={entryStackStyle}>
      <KeyValue
        rows={[
          {
            term: t('m11aWhat'),
            value: t(ENUM_LABEL.AuditAction[entry.action]),
          },
          {
            term: t('m11aOnWhat'),
            value: t(kindWord ?? 'm11aOtherRecord'),
          },
          ...(entry.customer
            ? [
                {
                  term: t('m11aCustomer'),
                  value: (
                    <CustomerLine
                      number={entry.customer.customerNumber}
                      name={entry.customer.name}
                    />
                  ),
                },
              ]
            : []),
          { term: t('m11aWho'), value: <bdi>{entry.actorName}</bdi> },
          {
            term: t('m11aWhen'),
            value: formatDateTime(entry.occurredAt, language),
          },
        ]}
      />
      {entry.changes.length === 0 ? (
        <p>{t('m11aDetailsNoChanges')}</p>
      ) : (
        <ul style={changeListStyle}>
          {entry.changes.map((change) => (
            <Change
              key={change.field}
              kind={entry.entityType}
              change={change}
            />
          ))}
        </ul>
      )}
      <p style={quietLineStyle}>{t('m11aDetailsRecorded')}</p>
    </div>
  );
}
