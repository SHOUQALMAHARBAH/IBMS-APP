'use client';

/**
 * MODULE 4 PART 2 — the first page of this product that somebody outside the office opens.
 *
 * Outside the sign-in wall: it reads no session and sends no credential. What opens it is the part of
 * the address after `#`, which a browser never sends to a server; it goes to the api in a body.
 *
 * ⛔ Before the four characters are right it knows the office's name and nothing else, because that is
 * all the api answered with. ⛔ And it carries no mark of this system: the customer knows the office.
 */
import {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

import {
  ActForm,
  Button,
  ConfirmButton,
  Field,
  Note,
  SkeletonList,
  TextInput,
} from '../../../components/ui';
import {
  customerPageAnswersStyle,
  customerPageBoxStyle,
  customerPageCardStyle,
  customerPageDigitsStyle,
  customerPageHeadingStyle,
  customerPageLinesStyle,
  customerPageShellStyle,
  mandateTextStyle,
} from '../../../components/mandate/mandate.styles';
import {
  cfLineStyle,
  cfQuietStyle,
} from '../../../components/claim/claim-follow.styles';
import { formatDate } from '../../../lib/i18n/format';
import { useLanguage } from '../../../lib/i18n/language-context';
import {
  answerCustomerPage,
  openCustomerPage,
  viewCustomerPage,
  withdrawFromCustomerPage,
  type CustomerPageComplaints,
  type CustomerPageFailure,
  type CustomerPageMandate,
} from '../../../lib/mandate/customer-page-api';

type Stage =
  | { at: 'opening' }
  | { at: 'closed' }
  | { at: 'unreachable'; failure: CustomerPageFailure }
  | { at: 'digits'; officeName: string }
  | { at: 'reading'; digits: string; mandate: CustomerPageMandate }
  | { at: 'done'; lines: string[] };

const onHashChange = (listener: () => void) => {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
};
const linkInAddress = () => window.location.hash.slice(1);

const inWords = (names: string[], language: string) =>
  new Intl.ListFormat(language === 'AR' ? 'ar' : 'en').format(names);

export default function CustomerPage() {
  // `null` is the server's answer: it never sees the part of the address after `#`.
  const link = useSyncExternalStore(onHashChange, linkInAddress, () => null);
  if (link === null) return <Shell>{null}</Shell>;
  return <Opened key={link} link={link} />;
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main style={customerPageShellStyle}>
      <div style={customerPageCardStyle} data-testid="customer-page">
        {children}
      </div>
    </main>
  );
}

/** Module 12 item 3 (art. 15/س) — the office's, the insurer's and the Central Bank's level, after his
 *  answer and never before it. The words are the api's: the printed page says the same. */
function Complaints({ mechanism }: { mechanism: CustomerPageComplaints }) {
  return (
    <section dir="rtl" lang="ar" data-testid="customer-page-complaints">
      <h2 style={customerPageHeadingStyle}>{mechanism.title}</h2>
      <p style={cfLineStyle}>{mechanism.lead}</p>
      {mechanism.levels.map((level) => (
        <div key={level.level} data-complaint-level={level.level}>
          <h3 style={cfLineStyle}>{level.heading}</h3>
          {level.lines.map((line) => (
            <p key={line} style={cfQuietStyle}>
              {line}
            </p>
          ))}
        </div>
      ))}
    </section>
  );
}

function Opened({ link }: { link: string }) {
  const { t, language } = useLanguage();
  const [stage, setStage] = useState<Stage>({ at: 'opening' });
  const [digits, setDigits] = useState('');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  const open = useCallback(async () => {
    if (link === '') return setStage({ at: 'closed' });
    setStage({ at: 'opening' });
    const answer = await openCustomerPage(link);
    if (answer.ok)
      setStage({ at: 'digits', officeName: answer.value.officeName });
    else if (answer.failure.kind === 'NOT_USABLE') setStage({ at: 'closed' });
    else setStage({ at: 'unreachable', failure: answer.failure });
  }, [link]);

  useEffect(() => {
    void (async () => {
      await open();
    })();
  }, [open]);

  function failureText(failure: CustomerPageFailure): string {
    switch (failure.kind) {
      case 'NOT_USABLE':
        return t('drCustomerLinkNotUsable');
      case 'WRONG_DIGITS':
        return t('drCustomerLinkDigitsWrong', { العدد: failure.left });
      case 'TOO_MANY':
        return t('m4CpTooMany');
      case 'FAILED':
        return t('m4CpFailed');
    }
  }

  function refuse(failure: CustomerPageFailure) {
    if (failure.kind === 'NOT_USABLE') setStage({ at: 'closed' });
    else setRefused(failureText(failure));
  }

  async function during(work: () => Promise<void>) {
    setBusy(true);
    setRefused(null);
    await work();
    setBusy(false);
  }

  const read = () =>
    during(async () => {
      const typed = digits.trim();
      const answer = await viewCustomerPage(link, typed);
      if (answer.ok)
        setStage({ at: 'reading', digits: typed, mandate: answer.value });
      else {
        setDigits('');
        refuse(answer.failure);
      }
    });

  if (stage.at === 'opening')
    return (
      <Shell>
        <SkeletonList rows={3} label={t('m4CpOpening')} />
      </Shell>
    );

  if (stage.at === 'closed')
    return (
      <Shell>
        <p role="status" style={cfLineStyle} data-testid="customer-page-closed">
          {t('drCustomerLinkNotUsable')}
        </p>
      </Shell>
    );

  if (stage.at === 'unreachable')
    return (
      <Shell>
        <p role="alert" style={cfLineStyle}>
          {failureText(stage.failure)}
        </p>
        <div>
          <Button onClick={() => void open()}>{t('m4CpTryAgain')}</Button>
        </div>
      </Shell>
    );

  if (stage.at === 'done')
    return (
      <Shell>
        <div role="status" data-testid="customer-page-done">
          {stage.lines.map((line) => (
            <p key={line} style={cfLineStyle}>
              {line}
            </p>
          ))}
        </div>
      </Shell>
    );

  const refusal = refused ? (
    <Note tone="warning" role="alert" data-testid="customer-page-refusal">
      {refused}
    </Note>
  ) : null;

  if (stage.at === 'digits') {
    const labels = { digits: t('m4CpDigits') };
    return (
      <Shell>
        <h1 style={customerPageHeadingStyle}>
          {t('m4CpTitle', { المكتب: stage.officeName })}
        </h1>
        <p style={cfLineStyle}>{t('m4CpAskDigits')}</p>
        {refusal}
        <ActForm
          labels={labels}
          onValidSubmit={read}
          submitLabel={t('m4CpContinue')}
          busyLabel={t('commonWorking')}
          busy={busy}
          variant="primary"
          submitTestId="customer-page-continue"
        >
          <div style={customerPageBoxStyle}>
            <Field
              label={labels.digits}
              name="digits"
              required
              hint={t('m4CpAskDigitsHint')}
            >
              {(fp) => (
                <TextInput
                  {...fp}
                  name="digits"
                  required
                  dir="ltr"
                  autoComplete="off"
                  autoCapitalize="characters"
                  maxLength={4}
                  minLength={4}
                  style={customerPageDigitsStyle}
                  value={digits}
                  onChange={(e) => setDigits(e.target.value)}
                  data-testid="customer-page-digits"
                />
              )}
            </Field>
          </div>
        </ActForm>
      </Shell>
    );
  }

  const { mandate } = stage;
  const office = { المكتب: mandate.officeName };

  const answer = (choice: 'AGREE' | 'DISAGREE') =>
    during(async () => {
      const result = await answerCustomerPage(link, stage.digits, choice);
      if (!result.ok) return refuse(result.failure);
      setStage({
        at: 'done',
        lines:
          choice === 'DISAGREE'
            ? [t('m4CpDisagreed', office)]
            : [
                t('m4CpAgreed', office),
                t(
                  result.value.withdrawalLinkSent
                    ? 'm4CpAgreedLink'
                    : 'm4CpAgreedNoLink',
                ),
              ],
      });
    });

  const withdraw = () =>
    during(async () => {
      const result = await withdrawFromCustomerPage(link, stage.digits);
      if (!result.ok) return refuse(result.failure);
      const still = result.value.stillInForce ?? [];
      setStage({
        at: 'done',
        lines: [
          t('m4CpWithdrawnDone', office),
          ...(still.length > 0
            ? [t('m4CpStillInForce', { الفروع: inWords(still, language) })]
            : []),
        ],
      });
    });

  return (
    <Shell>
      <h1 style={customerPageHeadingStyle}>
        {t(
          mandate.purpose === 'CONFIRM' ? 'm4CpTitle' : 'm4CpWithdrawTitle',
          office,
        )}
      </h1>
      <p style={cfLineStyle}>
        <bdi>{mandate.customerName}</bdi>
      </p>
      <p
        style={mandateTextStyle}
        dir="rtl"
        lang="ar"
        data-testid="customer-page-text"
      >
        {mandate.text}
      </p>
      <div>
        <p style={cfLineStyle}>{t('m4CpLines')}</p>
        <ul style={customerPageLinesStyle} data-testid="customer-page-lines">
          {mandate.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p style={cfQuietStyle}>
          {mandate.endsOn === null
            ? t('m4PeriodOpen', { من: formatDate(mandate.startsOn, language) })
            : t('m4Period', {
                من: formatDate(mandate.startsOn, language),
                إلى: formatDate(mandate.endsOn, language),
              })}
        </p>
      </div>
      {refusal}
      {mandate.purpose === 'CONFIRM' ? (
        <div style={customerPageAnswersStyle}>
          <Button
            variant="primary"
            loading={busy}
            onClick={() => void answer('AGREE')}
            data-testid="customer-page-agree"
          >
            {t('m4CpAgree')}
          </Button>
          <Button
            variant="secondary"
            loading={busy}
            onClick={() => void answer('DISAGREE')}
            data-testid="customer-page-disagree"
          >
            {t('m4CpDisagree')}
          </Button>
        </div>
      ) : (
        <>
          <p style={cfLineStyle}>{t('m4CpWithdrawNote')}</p>
          <ConfirmButton
            triggerLabel={t('m4CpWithdraw')}
            heading={t('m4CpWithdrawTitle', office)}
            body={t('m4CpWithdrawNote')}
            confirmLabel={t('m4CpWithdraw')}
            cancelLabel={t('commonCancel')}
            onConfirm={withdraw}
            disabled={busy}
            testId="customer-page-withdraw"
          />
        </>
      )}
      {mandate.complaints ? (
        <Complaints mechanism={mandate.complaints} />
      ) : null}
    </Shell>
  );
}
