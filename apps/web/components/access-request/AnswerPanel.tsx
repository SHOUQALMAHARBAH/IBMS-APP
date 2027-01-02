'use client';

import { useState } from 'react';
import {
  grantAccessRequest,
  refuseAccessRequest,
  type AccessRequest,
} from '../../lib/access-request/access-request-api';
import { useLanguage } from '../../lib/i18n/language-context';
import { cfFormStyle, cfLineStyle } from '../claim/claim-follow.styles';
import { NoteField, PanelSubmit, useAct } from '../employee/staff-form';
import { Form, SidePanel } from '../ui';
import { REASON_MIN } from './access-words';

export interface Answering {
  act: 'GRANT' | 'REFUSE';
  request: AccessRequest;
}

/** The answer to a request: given, with a note if there is one, or refused with its reason. */
export function AnswerPanel({
  answering: { act, request },
  onClose,
  onSaved,
}: {
  answering: Answering;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useLanguage();
  const { busy, error, run } = useAct('c1rAnswerError');
  const [reason, setReason] = useState('');
  const grant = act === 'GRANT';
  const label = t(grant ? 'c1rFieldGrantNote' : 'c1rFieldRefuseWhy');

  const save = () =>
    run(async () => {
      if (grant) await grantAccessRequest(request.id, reason.trim());
      else await refuseAccessRequest(request.id, reason.trim());
      onSaved();
    });

  return (
    <SidePanel
      open
      heading={t(grant ? 'c1rGrantTitle' : 'c1rRefuseTitle')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={error}
      testId="access-answer-panel"
    >
      <Form
        style={cfFormStyle}
        labels={{ decisionReason: label }}
        onValidSubmit={() => void save()}
      >
        {grant ? (
          <p style={cfLineStyle}>
            {t('c1rGrantSure', { الاسم: request.employeeName })}
          </p>
        ) : null}
        <NoteField
          label={label}
          hint={grant ? undefined : t('c1rFieldWhyHint')}
          name="decisionReason"
          required={!grant}
          minLength={grant ? undefined : REASON_MIN}
          value={reason}
          onChange={setReason}
          testId="access-answer-reason"
        />
        <PanelSubmit
          label={t(grant ? 'c1rGrant' : 'c1rRefuse')}
          busy={busy}
          testId="access-answer-save"
        />
      </Form>
    </SidePanel>
  );
}
