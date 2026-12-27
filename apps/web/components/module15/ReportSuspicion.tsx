'use client';

import { useState } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasAnyPermission } from '../../lib/auth/permissions';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { reportSuspicion } from '../../lib/aml-program/aml-program-api';
import {
  Button,
  EmptyState,
  Field,
  Form,
  Note,
  SidePanel,
  TextArea,
  TextInput,
} from '../ui';
import { EntitySearch } from '../ui/EntitySearch';
import { cfFormStyle } from '../claim/claim-follow.styles';

/*
 * MODULE 15 item 13 — the form EVERY employee reports a suspicion on (AML Instructions 2/2016
 * art. 16/أ). No permission: the duty is on any employee.
 *
 * ⚠️ IT WAS A PAGE OF ITS OWN FIRST, and two things said it should not be. Decision 195 ruling 2:
 * a create form opens in a side panel from a button at the top edge. And `check:four-states`
 * counted a ninth screen with no permission refusal against a budget that only falls — true, a
 * form nobody is refused has none. So it is the act at the top of `/suspicion-reports`: every
 * employee of a brokerage office reaches that screen, the register under the button is refused
 * BY NAME to whoever may not read it, and the form is the same form.
 *
 * 🔴 ART. 16/ج — after sending, the panel says the report reached the notification officer and
 * NOTHING else: no number, no state, no way to read it back. The form is emptied, so what was
 * written does not stay on a screen somebody else may walk past.
 */

/** The codes `GET /customers/search` opens on. Without one the picker would only refuse, so the
 *  reader is given the name box alone — the report itself needs neither. */
const CUSTOMER_SEARCH_CODES = ['customer.read', 'dsr.log', 'consent.manage'];

export function ReportSuspicion() {
  const { user } = useAuth();
  const { t } = useLanguage();

  const [open, setOpen] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [received, setReceived] = useState(false);

  if (!user) return null;
  const mayPickCustomer = hasAnyPermission(user, CUSTOMER_SEARCH_CODES);

  function empty() {
    setCustomerId('');
    setSubjectName('');
    setDescription('');
    setError(null);
  }

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await reportSuspicion({
        customerId: customerId || undefined,
        subjectName: subjectName.trim() || undefined,
        description: description.trim(),
      });
      empty();
      setReceived(true);
    } catch (err) {
      setError(actionErrorText(err, t, 'm15pActionError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        variant="primary"
        onClick={() => {
          setReceived(false);
          setOpen(true);
        }}
        data-testid="suspicion-report-open"
      >
        {t('m15pRnOpen')}
      </Button>
      <SidePanel
        open={open}
        heading={t('m15pRnHeading')}
        closeLabel={t('commonClose')}
        onClose={() => {
          // Closing empties the form as sending does: nothing written here outlives the panel.
          empty();
          setReceived(false);
          setOpen(false);
        }}
        testId="suspicion-report-new"
        error={error}
      >
        {received ? (
          <EmptyState
            title={t('m15pRnReceived')}
            description={t('m15pRnReceivedNext')}
            action={
              <Button
                variant="secondary"
                onClick={() => setReceived(false)}
                data-testid="suspicion-report-another"
              >
                {t('m15pRnAnother')}
              </Button>
            }
            data-testid="suspicion-report-received"
          />
        ) : (
          <>
            <p>{t('m15pRnIntro')}</p>
            <Note tone="warning" data-testid="suspicion-report-no-telling">
              {t('m15pRnNoTelling')}
            </Note>
            <Form
              labels={{
                customerId: t('m15pRnCustomer'),
                subjectName: t('m15pRnSubjectName'),
                description: t('m15pRnDescription'),
              }}
              style={cfFormStyle}
              onValidSubmit={() => void send()}
            >
              {mayPickCustomer ? (
                <EntitySearch
                  kind="customer"
                  name="customerId"
                  value={customerId}
                  onChange={setCustomerId}
                  label={t('m15pRnCustomer')}
                />
              ) : null}
              <Field label={t('m15pRnSubjectName')} name="subjectName">
                {(props) => (
                  <TextInput
                    {...props}
                    name="subjectName"
                    dir="auto"
                    maxLength={200}
                    value={subjectName}
                    onChange={(e) => setSubjectName(e.target.value)}
                    data-testid="suspicion-report-subject"
                  />
                )}
              </Field>
              <Field
                label={t('m15pRnDescription')}
                name="description"
                hint={t('m15pRnDescriptionHint')}
                required
              >
                {(props) => (
                  <TextArea
                    {...props}
                    name="description"
                    dir="auto"
                    rows={6}
                    required
                    minLength={10}
                    maxLength={5000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    data-testid="suspicion-report-description"
                  />
                )}
              </Field>
              <div>
                <Button
                  type="submit"
                  variant="primary"
                  loading={busy}
                  data-testid="suspicion-report-send"
                >
                  {t('m15pRnSend')}
                </Button>
              </div>
            </Form>
          </>
        )}
      </SidePanel>
    </>
  );
}
