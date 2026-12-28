'use client';

import { useEffect, useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import {
  assignServiceRequest,
  listServiceRequestAssignees,
  type ServiceRequest,
} from '../../lib/customer-service/service-request-api';
import {
  Button,
  Field,
  Form,
  Select,
  SidePanel,
  Skeleton,
  TextArea,
} from '../ui';
import {
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
} from '../claim/claim-follow.styles';

/** The history stands apart from the act above it. */
const historyHeadingStyle = {
  ...cfHeadingStyle,
  margin: 'var(--space-5) 0 var(--space-2)',
};

/*
 * MODULE 12 item 5 — A SERVICE REQUEST'S RESPONSIBLE EMPLOYEE, AND PASSING IT ON.
 *
 * The same shape as a claim's (module 10): whoever logged the request is responsible for it
 * until somebody hands it to another employee WITH A WRITTEN REASON, and every hand-over is
 * kept — from whom, to whom, when, by whom and why.
 *
 * `POST /service-requests/:id/assign` existed before this module and nothing called it; this
 * panel is its screen. The person is CHOSEN from the office's active accounts — ⛔ never a typed
 * id (decision 232) — and the one already responsible is not offered, because handing a request
 * to the person who holds it is not a hand-over.
 *
 * The refusal goes in the panel's own `error=`: the page behind the scrim cannot be read.
 */
export function ServiceRequestHandOver({
  request,
  onClose,
  onDone,
}: {
  request: ServiceRequest;
  onClose: () => void;
  onDone: () => Promise<void> | void;
}) {
  const { t, language } = useLanguage();
  const [people, setPeople] = useState<{ id: string; name: string }[] | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [toUserId, setToUserId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    listServiceRequestAssignees()
      .then((rows) => {
        if (live) setPeople(rows);
      })
      .catch((err: unknown) => {
        if (!live) return;
        setPeople([]);
        setError(actionErrorText(err, t, 'm12SrAssigneesError'));
      });
    return () => {
      live = false;
    };
  }, [t]);

  const others = (people ?? []).filter(
    (person) => person.id !== request.assignedToUserId,
  );
  const changes = request.responsible?.changes ?? [];
  const unknown = t('m12SrUnknownPerson');

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await assignServiceRequest(request.id, toUserId, reason.trim());
      await onDone();
      onClose();
    } catch (err) {
      /* The reason and the choice stay as typed: only a success closes the panel. */
      setError(actionErrorText(err, t, 'm12SrHandOverError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      onClose={onClose}
      heading={t('m12SrHandOverHeading', { العميل: request.customerName })}
      closeLabel={t('commonClose')}
      error={error}
      testId={`sr-handover-${request.id}`}
    >
      <p style={cfLineStyle} data-sr-current-responsible>
        {request.responsible?.assignedToName
          ? t('m12SrCurrent', { الاسم: request.responsible.assignedToName })
          : t('m12SrNoResponsible')}
      </p>

      {people === null ? (
        <Skeleton />
      ) : others.length === 0 ? (
        <p style={cfQuietStyle}>{t('m12SrNoOneElse')}</p>
      ) : (
        <Form
          labels={{
            toUserId: t('m12SrHandOverTo'),
            handOverReason: t('m12SrReason'),
          }}
          onValidSubmit={() => void submit()}
          style={cfFormStyle}
        >
          <Field name="toUserId" label={t('m12SrHandOverTo')} required>
            {(props) => (
              <Select
                {...props}
                name="toUserId"
                required
                value={toUserId}
                onChange={(e) => setToUserId(e.target.value)}
                data-testid="sr-handover-to"
              >
                <option value="">{t('m12SrChoose')}</option>
                {others.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field
            name="handOverReason"
            label={t('m12SrReason')}
            hint={t('m12SrReasonHint')}
            required
          >
            {(props) => (
              <TextArea
                {...props}
                name="handOverReason"
                dir="auto"
                rows={3}
                required
                minLength={10}
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                data-testid="sr-handover-reason"
              />
            )}
          </Field>
          <div data-act-submit>
            <Button
              type="submit"
              variant="primary"
              loading={busy}
              data-testid="sr-handover-submit"
            >
              {t('m12SrSubmit')}
            </Button>
          </div>
        </Form>
      )}

      <h3 style={historyHeadingStyle}>{t('m12SrHistoryHeading')}</h3>
      {changes.length === 0 ? (
        <p style={cfQuietStyle}>{t('m12SrHistoryNone')}</p>
      ) : (
        <ul style={cfListStyle} data-sr-handover-history>
          {changes.map((change) => (
            <li key={change.id}>
              <p style={cfLineStyle}>
                {t('m12SrHistoryLine', {
                  من: change.fromName ?? unknown,
                  إلى: change.toName ?? unknown,
                  التاريخ: formatDate(change.changedAt, language),
                })}
              </p>
              {change.reason ? (
                <p style={cfQuietStyle}>
                  {t('m12SrHistoryReason', { السبب: change.reason })}
                </p>
              ) : null}
              {change.changedByName ? (
                <p style={cfQuietStyle}>
                  {t('m12SrHistoryBy', { الاسم: change.changedByName })}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </SidePanel>
  );
}
