import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const user = {
  id: 'u1',
  languagePreference: 'AR',
  permissions: ['rfq.insurer.update', 'insurer.read'],
};
vi.mock('../lib/auth/auth-context', () => ({ useAuth: () => ({ user }) }));
vi.mock('next/link', () => ({
  default: ({
    href,
    children,
  }: {
    href: string;
    children: React.ReactNode;
  }) => <a href={href}>{children}</a>,
}));
/** A word of this test and of nothing else, in the place of the one the api makes. */
const api = vi.hoisted(() => ({
  word: 'made-up-for-this-test',
  mailbox: true,
  line: {} as Record<string, unknown>,
  draft: {} as Record<string, unknown>,
  outcome: 'SENT',
  sent: [] as unknown[],
  arrived: 0,
}));
vi.mock('../lib/rfq/module-6-api', () => ({
  getSendReadiness: () =>
    Promise.resolve({
      customerId: 'c1',
      mailboxConnected: api.mailbox,
      lines: [api.line],
    }),
  getRfqMail: () => Promise.resolve(api.draft),
  sendRfqMail: (_: string, input: unknown) => {
    api.sent.push(input);
    return Promise.resolve({
      outcome: api.outcome,
      password: api.outcome === 'SEND_FAILED' ? null : api.word,
    });
  },
  rfqMailArrived: () => {
    api.arrived += 1;
    return Promise.resolve({ arrived: true });
  },
}));

import { SendReadinessPanel } from '../components/module6/SendReadinessPanel';
import { LanguageProvider } from '../lib/i18n/language-context';
import { translate } from '../lib/i18n/translations';

/** ط٥٩ — a request for quotes leaves from the office's own mailbox, and never twice in silence. */
let root: Root;
const at = (testId: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
const settle = () =>
  act(async () => new Promise((done) => setTimeout(done, 5)));
async function press(testId: string) {
  await act(async () => at(testId)!.click());
  await settle();
}
const said = (key: Parameters<typeof translate>[1]) => translate('AR', key);
let refreshed = 0;
async function draw() {
  await act(async () => {
    root.render(
      <LanguageProvider>
        <SendReadinessPanel
          rfqId="r1"
          names={{ s1: 'شركة أ' }}
          heldSubmissionId={null}
          heldSentence={null}
          reloadSignal={0}
          onChanged={() => undefined}
          onSent={() => (refreshed += 1)}
        />
      </LanguageProvider>,
    );
  });
  await settle();
}

beforeEach(() => {
  Object.assign(api, {
    mailbox: true,
    outcome: 'SENT',
    sent: [],
    arrived: 0,
    line: {
      submissionId: 's1',
      insurerId: 'i1',
      status: 'READY_TO_SEND',
      consent: {
        id: 'k1',
        channel: 'IN_PERSON',
        consentTextVersion: '1',
        grantedAt: '2027-01-01T08:00:00.000Z',
      },
      agreementSuspended: false,
      suspensionNote: null,
      followUpThresholdDays: 5,
      thresholdSource: 'OFFICE',
      formSource: 'OFFICE_FORM',
      formFilled: false,
      onPortal: false,
      mail: null,
    },
    draft: {
      addresses: [
        { of: 'RFQ', name: 'لينا', email: 'quotes@a.example.test' },
        { of: 'COMPANY', name: null, email: 'desk@a.example.test' },
      ],
      fromAddress: 'office@example.test',
      mayHaveArrived: null,
      subject: 'طلب عرض سعر رقم 7',
      body: 'نرفق لكم الطلب.',
    },
  });
  refreshed = 0;
  const page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = '';
});

describe('a request for quotes from the office’s own mailbox', () => {
  it('with no mailbox the button says so, and the download stays', async () => {
    api.mailbox = false;
    await draw();
    expect(at('rfq-mail-open-s1')!.getAttribute('aria-disabled')).toBe('true');
    expect(document.body.textContent).toContain(said('c2MailNoMailbox'));
    expect(at('rfq-package-s1')).not.toBeNull();
    await press('rfq-mail-open-s1');
    expect(at('rfq-mail-panel')).toBeNull();
  });

  it('⛔ a company on the portal, and one it was sent to, are not offered it', async () => {
    api.line = { ...api.line, onPortal: true };
    await draw();
    expect(at('rfq-mail-open-s1')).toBeNull();
    api.line = { ...api.line, onPortal: false, status: 'SENT' };
    await act(async () => root.render(null));
    await draw();
    expect(at('rfq-readiness-s1')).not.toBeNull();
    expect(at('rfq-mail-open-s1')).toBeNull();
  });

  it('it is read before it leaves, and what opens the file is shown once after it', async () => {
    await draw();
    await press('rfq-mail-open-s1');
    expect(at('rfq-mail-from')!.textContent).toContain('office@example.test');
    expect((at('rfq-mail-to') as HTMLSelectElement).value).toBe(
      'quotes@a.example.test',
    );
    await press('rfq-mail-send');
    expect(api.sent).toEqual([
      {
        to: 'quotes@a.example.test',
        subject: 'طلب عرض سعر رقم 7',
        body: 'نرفق لكم الطلب.',
        evenIfArrived: false,
      },
    ]);
    expect(at('rfq-mail-panel')).toBeNull();
    expect(at('package-password-value')!.textContent).toBe(api.word);
    expect(at('package-password')!.textContent).toContain(
      'quotes@a.example.test',
    );
    expect(refreshed).toBe(1);
    await press('package-password-close');
    expect(document.body.innerHTML).not.toContain(api.word);
  });

  it('one that did not leave says so, and the panel stays with what was written', async () => {
    api.outcome = 'SEND_FAILED';
    await draw();
    await press('rfq-mail-open-s1');
    await press('rfq-mail-send');
    expect(at('rfq-mail-panel')!.textContent).toContain(said('c2MailNotSent'));
    expect(at('package-password-value')).toBeNull();
    expect(refreshed).toBe(0);
  });

  it('one that may have arrived asks: «it arrived», or send it again knowingly', async () => {
    api.draft = {
      ...api.draft,
      mayHaveArrived: { at: '2027-01-01T08:00:00.000Z', byName: 'سامر' },
    };
    await draw();
    await press('rfq-mail-open-s1');
    expect(at('rfq-mail-may-have-arrived')!.textContent).toContain('سامر');
    expect(at('rfq-mail-send')!.textContent).toContain(said('c2MailSendAgain'));
    await press('rfq-mail-arrived');
    expect(api.arrived).toBe(1);
    expect(api.sent).toEqual([]);
    expect(at('package-password-value')).toBeNull();
    await press('rfq-mail-open-s1');
    await press('rfq-mail-send');
    expect(api.sent).toMatchObject([{ evenIfArrived: true }]);
  });

  it('a company with no address says where it is recorded', async () => {
    api.draft = { ...api.draft, addresses: [] };
    await draw();
    await press('rfq-mail-open-s1');
    const note = at('rfq-mail-no-address')!;
    expect(note.textContent).toContain(said('c2MailNoAddress'));
    expect(note.querySelector('a')!.getAttribute('href')).toBe('/insurers/i1');
    expect(at('rfq-mail-send')).toBeNull();
  });
});
