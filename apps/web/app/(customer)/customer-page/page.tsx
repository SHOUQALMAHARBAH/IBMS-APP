'use client';

/**
 * MODULE 4 PART 2 — the mandate a customer reads, answers and takes back. What stands before it, and
 * the rules of its link, are `CustomerLinkGate`'s.
 */
import { useState } from 'react';

import {
  CustomerLinkGate,
  CustomerPageRefusal,
  CustomerPageShell,
  type OpenedCustomerPage,
} from '../../../components/customer-page/CustomerLinkGate';
import { Button, ConfirmButton } from '../../../components/ui';
import {
  customerPageAnswersStyle,
  customerPageHeadingStyle,
  customerPageLinesStyle,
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
  type CustomerPageMandate,
} from '../../../lib/mandate/customer-page-api';

const inWords = (names: string[], language: string) =>
  new Intl.ListFormat(language === 'AR' ? 'ar' : 'en').format(names);

export default function CustomerPage() {
  const { t } = useLanguage();
  return (
    <CustomerLinkGate<CustomerPageMandate>
      open={openCustomerPage}
      view={viewCustomerPage}
      title={(officeName) => t('m4CpTitle', { المكتب: officeName })}
    >
      {(mandate, page) => <Mandate mandate={mandate} page={page} />}
    </CustomerLinkGate>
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

function Mandate({
  mandate,
  page,
}: {
  mandate: CustomerPageMandate;
  page: OpenedCustomerPage;
}) {
  const { t, language } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [done, setDone] = useState<string[] | null>(null);
  const office = { المكتب: mandate.officeName };

  async function during(work: () => Promise<void>) {
    setBusy(true);
    setRefused(null);
    await work();
    setBusy(false);
  }

  const answer = (choice: 'AGREE' | 'DISAGREE') =>
    during(async () => {
      const result = await answerCustomerPage(page.link, page.digits, choice);
      if (!result.ok) return setRefused(page.refuse(result.failure));
      setDone(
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
      );
    });

  const withdraw = () =>
    during(async () => {
      const result = await withdrawFromCustomerPage(page.link, page.digits);
      if (!result.ok) return setRefused(page.refuse(result.failure));
      const still = result.value.stillInForce ?? [];
      setDone([
        t('m4CpWithdrawnDone', office),
        ...(still.length > 0
          ? [t('m4CpStillInForce', { الفروع: inWords(still, language) })]
          : []),
      ]);
    });

  if (done !== null)
    return (
      <CustomerPageShell>
        <div role="status" data-testid="customer-page-done">
          {done.map((line) => (
            <p key={line} style={cfLineStyle}>
              {line}
            </p>
          ))}
        </div>
      </CustomerPageShell>
    );

  return (
    <CustomerPageShell>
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
      {refused ? <CustomerPageRefusal>{refused}</CustomerPageRefusal> : null}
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
    </CustomerPageShell>
  );
}
