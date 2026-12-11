'use client';

/**
 * A SERVICE REQUEST'S ACTS — lifted out of the page when `/service-requests` moved onto `ListPage`
 * in message 70 §5. `Pipeline` takes a row's action as a VALUE, and this one is a start control, an
 * outcome note and two closing acts behind two conditions.
 *
 * ⛔ THE NOTE'S DRAFT STAYS IN THE PAGE, keyed by row: both closing acts read it, and the page
 * clears it when the list reloads.
 */

import { Button } from '../ui/Button';
import { TextInput } from '../ui/Field';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cancelServiceRequest,
  fulfilServiceRequest,
  startServiceRequest,
  type ServiceRequest,
} from '../../lib/customer-service/service-request-api';
import { srActionStackStyle, srActionRowStyle } from './service-request.styles';

export function ServiceRequestActions({
  request,
  note,
  onNote,
  canManage,
  busy,
  run,
}: {
  request: ServiceRequest;
  note: string;
  onNote: (value: string) => void;
  canManage: boolean;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => void;
}) {
  const { t } = useLanguage();

  /*
   * ⚠️ A CLOSED REQUEST SHOWS ITS OUTCOME NOTE, which is what shipped and is the right thing: the
   * note is WHY it closed, and the cell that held the controls is where a reader looks for it. ⛔ An
   * empty cell would read as a control that failed to draw.
   */
  if (!canManage || request.isClosed) {
    return <>{request.outcomeNote ?? t('commonEmptyField')}</>;
  }

  return (
    <span style={srActionStackStyle}>
      {request.status === 'open' ? (
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() => void run(() => startServiceRequest(request.id))}
        >
          {t('srStartButton')}
        </Button>
      ) : null}
      {/*
       * ⚠️ `aria-label` AND NOT `Field` — this sits inside a table cell under a column heading
       * that already names it, so a visible label would be the same word twice in one row.
       */}
      <TextInput
        aria-label={t('srOutcomeNoteLabel')}
        placeholder={t('srOutcomeNoteLabel')}
        value={note}
        onChange={(e) => onNote(e.target.value)}
      />
      <span style={srActionRowStyle}>
        <Button
          variant="primary"
          size="sm"
          disabled={busy}
          onClick={() =>
            void run(() => fulfilServiceRequest(request.id, note.trim()))
          }
        >
          {t('srFulfilButton')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() =>
            void run(() => cancelServiceRequest(request.id, note.trim()))
          }
        >
          {t('commonCancel')}
        </Button>
      </span>
    </span>
  );
}
