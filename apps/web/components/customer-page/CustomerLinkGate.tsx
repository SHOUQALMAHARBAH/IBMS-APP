'use client';

import {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import type {
  CustomerPageAnswer,
  CustomerPageFailure,
} from '../../lib/mandate/customer-page-api';
import { cfLineStyle } from '../claim/claim-follow.styles';
import {
  customerPageBoxStyle,
  customerPageCardStyle,
  customerPageDigitsStyle,
  customerPageHeadingStyle,
  customerPageShellStyle,
  customerPageWideCardStyle,
} from '../mandate/mandate.styles';
import { ActForm, Button, Field, Note, SkeletonList, TextInput } from '../ui';

/**
 * MODULE 4 PART 2, AND MODULE 17 — what stands before every page a customer opens from a message.
 *
 * Outside the sign-in wall: it reads no session and sends no credential. What opens it is the part of
 * the address after `#`, which a browser never sends to a server; it goes to the api in a body.
 *
 * ⛔ Before the four characters are right it knows the office's name and nothing else, because that is
 * all the api answered with. ⛔ And it carries no mark of this system: the customer knows the office.
 */
type Stage<T> =
  | { at: 'opening' }
  | { at: 'closed' }
  | { at: 'unreachable'; failure: CustomerPageFailure }
  | { at: 'digits'; officeName: string }
  | { at: 'reading'; digits: string; value: T };

export interface OpenedCustomerPage {
  link: string;
  digits: string;
  /** Its sentence, or nothing where the link is no longer good and the page said so instead. */
  refuse: (failure: CustomerPageFailure) => string | null;
}

const onHashChange = (listener: () => void) => {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
};
const linkInAddress = () => window.location.hash.slice(1);

interface GateProps<T> {
  open: (link: string) => Promise<CustomerPageAnswer<{ officeName: string }>>;
  view: (link: string, digits: string) => Promise<CustomerPageAnswer<T>>;
  title: (officeName: string) => string;
  /** What he is told before he uses the link up. */
  beforeOpening?: string;
  children: (value: T, page: OpenedCustomerPage) => ReactNode;
}

export function CustomerLinkGate<T>(props: GateProps<T>) {
  // `null` is the server's answer: it never sees the part of the address after `#`.
  const link = useSyncExternalStore(onHashChange, linkInAddress, () => null);
  if (link === null) return <CustomerPageShell>{null}</CustomerPageShell>;
  return <Opened key={link} link={link} {...props} />;
}

export function CustomerPageShell({
  children,
  wide = false,
}: {
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <main style={customerPageShellStyle}>
      <div
        style={wide ? customerPageWideCardStyle : customerPageCardStyle}
        data-testid="customer-page"
      >
        {children}
      </div>
    </main>
  );
}

function Opened<T>({
  link,
  open,
  view,
  title,
  beforeOpening,
  children,
}: GateProps<T> & { link: string }) {
  const { t } = useLanguage();
  const [stage, setStage] = useState<Stage<T>>({ at: 'opening' });
  const [digits, setDigits] = useState('');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  const start = useCallback(async () => {
    if (link === '') return setStage({ at: 'closed' });
    setStage({ at: 'opening' });
    const answer = await open(link);
    if (answer.ok)
      setStage({ at: 'digits', officeName: answer.value.officeName });
    else if (answer.failure.kind === 'NOT_USABLE') setStage({ at: 'closed' });
    else setStage({ at: 'unreachable', failure: answer.failure });
  }, [link, open]);

  useEffect(() => {
    void (async () => {
      await start();
    })();
  }, [start]);

  // The tab and a screen reader say whose page this is, once the api has said it.
  const heading = stage.at === 'digits' ? title(stage.officeName) : null;
  useEffect(() => {
    if (heading !== null) document.title = heading;
  }, [heading]);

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

  function refuse(failure: CustomerPageFailure): string | null {
    if (failure.kind !== 'NOT_USABLE') return failureText(failure);
    setStage({ at: 'closed' });
    return null;
  }

  async function read() {
    setBusy(true);
    setRefused(null);
    const typed = digits.trim();
    const answer = await view(link, typed);
    if (answer.ok)
      setStage({ at: 'reading', digits: typed, value: answer.value });
    else {
      setDigits('');
      setRefused(refuse(answer.failure));
    }
    setBusy(false);
  }

  if (stage.at === 'opening')
    return (
      <CustomerPageShell>
        <SkeletonList rows={3} label={t('m4CpOpening')} />
      </CustomerPageShell>
    );

  if (stage.at === 'closed')
    return (
      <CustomerPageShell>
        <p role="status" style={cfLineStyle} data-testid="customer-page-closed">
          {t('drCustomerLinkNotUsable')}
        </p>
      </CustomerPageShell>
    );

  if (stage.at === 'unreachable')
    return (
      <CustomerPageShell>
        <p role="alert" style={cfLineStyle}>
          {failureText(stage.failure)}
        </p>
        <div>
          <Button onClick={() => void start()}>{t('m4CpTryAgain')}</Button>
        </div>
      </CustomerPageShell>
    );

  if (stage.at === 'reading')
    return children(stage.value, { link, digits: stage.digits, refuse });

  const labels = { digits: t('m4CpDigits') };
  return (
    <CustomerPageShell>
      <h1 style={customerPageHeadingStyle}>{title(stage.officeName)}</h1>
      <p style={cfLineStyle}>{t('m4CpAskDigits')}</p>
      {beforeOpening ? (
        <p style={cfLineStyle} data-testid="customer-page-before">
          {beforeOpening}
        </p>
      ) : null}
      {refused ? <CustomerPageRefusal>{refused}</CustomerPageRefusal> : null}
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
    </CustomerPageShell>
  );
}

export function CustomerPageRefusal({ children }: { children: ReactNode }) {
  return (
    <Note tone="warning" role="alert" data-testid="customer-page-refusal">
      {children}
    </Note>
  );
}
