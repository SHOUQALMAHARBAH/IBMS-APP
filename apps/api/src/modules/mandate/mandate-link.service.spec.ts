import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MandateRepository } from '../../repositories/mandate.repository';
import type { TokenService } from '../auth/services/token.service';
import type { CustomerMessageService } from '../email/customer-message.service';
import type { EmailSendOutcome } from '../email/email-provider.types';
import type { OutboundEmailService } from '../email/outbound-email.service';
import type { EncryptionService } from '../security/encryption.service';
import type { SlaTimerService } from '../sla/sla-timer.service';
import { MandateLinkService } from './mandate-link.service';

/** Items 11 and 12 — the link leaves by the office's mailbox, and is shown on a screen in development only. */
function build(send: () => Promise<{ outcome: string }>) {
  const recordSend = vi.fn().mockResolvedValue(undefined);
  const emailSend = vi.fn(send);
  const service = new MandateLinkService(
    { recordSend } as unknown as MandateRepository,
    {} as TokenService,
    {
      appBaseUrl: 'https://office.example',
      send: emailSend,
    } as unknown as OutboundEmailService,
    {
      decrypt: () => Promise.resolve('customer@example.test'),
    } as unknown as EncryptionService,
    {
      deliver: async (input: {
        send: () => Promise<EmailSendOutcome>;
        record: (outcome: EmailSendOutcome) => Promise<unknown>;
      }) =>
        input.record(await input.send().catch(() => 'SEND_FAILED' as const)),
    } as unknown as CustomerMessageService,
    {} as SlaTimerService,
  );
  const go = (contactEmailEnc: string | null = 'sealed') =>
    service.send({
      mandateId: 'mandate-1',
      linkId: 'link-1',
      link: {
        raw: 'the-raw-value',
        row: {
          purpose: 'CONFIRM',
          tokenHash: 'hash',
          expiresAt: new Date('2027-01-03T00:00:00Z'),
          createdByUserId: 'employee',
        },
      },
      customer: { id: 'customer-1', contactEmailEnc },
      customerName: 'ليلى',
      officeName: 'مكتب تجريبي',
      actorUserId: 'employee',
    });
  return { go, recordSend, emailSend };
}

describe('MandateLinkService.send', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('⛔ never hands the link back in production, even with the development switch on', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ENABLE_DEV_RESET_TOKEN', 'true');
    const { go } = build(() => Promise.resolve({ outcome: 'NOT_CONNECTED' }));
    expect(await go()).toEqual({ outcome: 'NOT_CONNECTED' });
  });

  it('⛔ nor in development with the switch off', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('ENABLE_DEV_RESET_TOKEN', '');
    const { go } = build(() => Promise.resolve({ outcome: 'NOT_CONNECTED' }));
    expect(await go()).not.toHaveProperty('devLink');
  });

  it('shows it in development with the switch on, the token after the hash sign', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('ENABLE_DEV_RESET_TOKEN', 'true');
    const { go } = build(() => Promise.resolve({ outcome: 'NOT_CONNECTED' }));
    expect(await go()).toEqual({
      outcome: 'NOT_CONNECTED',
      devLink: 'https://office.example/customer-page#the-raw-value',
    });
  });

  it('a message that fails is recorded as failed and does not take the request down', async () => {
    vi.stubEnv('ENABLE_DEV_RESET_TOKEN', '');
    const { go, recordSend } = build(() =>
      Promise.reject(new Error('mail server said no')),
    );
    expect(await go()).toEqual({ outcome: 'SEND_FAILED' });
    expect(recordSend).toHaveBeenCalledWith('link-1', 'SEND_FAILED');
  });

  it('a customer with no e-mail is sent nothing', async () => {
    vi.stubEnv('ENABLE_DEV_RESET_TOKEN', '');
    const { go, emailSend } = build(() => Promise.resolve({ outcome: 'SENT' }));
    expect(await go(null)).toEqual({ outcome: 'SEND_FAILED' });
    expect(emailSend).not.toHaveBeenCalled();
  });
});
