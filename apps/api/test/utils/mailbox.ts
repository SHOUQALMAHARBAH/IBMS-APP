import type { INestApplication } from '@nestjs/common';
import { vi } from 'vitest';
import type { App } from 'supertest/types';
import { rawPrisma } from '../tenant-prisma';
import type { OutboundMessage } from '../../src/modules/email/email-provider.types';
import { OrgContextService } from '../../src/common/org-context/org-context.service';
import { EncryptionService } from '../../src/modules/security/encryption.service';
import { EmailProviderRegistry } from '../../src/modules/email/email-provider.registry';

/**
 * The offices' mailboxes, replaced by one that keeps the message instead of sending it, so what a test
 * asserts is what a customer would have received. An office is connected by `connect`, as a real one is.
 */
export class TestMailbox {
  readonly outbox: OutboundMessage[] = [];
  /** What it answers for the next message; anything but «sent» once. */
  next: 'SENT' | 'SEND_FAILED' | 'THROWS' | 'NEVER_ANSWERS' = 'SENT';
  private readonly connected = new Set<string>();

  constructor(app: INestApplication<App>) {
    const real = app.get(EmailProviderRegistry);
    const untouched = Object.assign(
      Object.create(EmailProviderRegistry.prototype) as EmailProviderRegistry,
      real,
    );
    vi.spyOn(real, 'resolve').mockImplementation(async (actorUserId) => {
      const answer = await untouched.resolve(actorUserId);
      if (!answer.integration) return answer;
      return {
        integration: answer.integration,
        provider: {
          send: (message: OutboundMessage) => {
            const now = this.next;
            this.next = 'SENT';
            if (now === 'THROWS') return Promise.reject(new Error('mailbox'));
            if (now === 'NEVER_ANSWERS') {
              this.outbox.push(message);
              return Promise.resolve({
                outcome: 'SEND_FAILED',
                mayHaveLeft: true,
              });
            }
            if (now === 'SENT') this.outbox.push(message);
            return Promise.resolve({ outcome: now });
          },
        } as unknown as Awaited<
          ReturnType<EmailProviderRegistry['resolve']>
        >['provider'],
      };
    });
  }

  async connect(organizationId: string): Promise<void> {
    if (this.connected.has(organizationId)) return;
    await rawPrisma.organizationEmailIntegration.create({
      data: {
        organizationId,
        provider: 'MICROSOFT365',
        connectedEmail: `office-${organizationId}@example.test`,
        oauthRefreshTokenEnc: 'fixture',
        status: 'ACTIVE',
      },
    });
    this.connected.add(organizationId);
  }

  /** The token a customer received, from the last message with a link to this page. */
  token(path: string): string {
    for (const message of [...this.outbox].reverse()) {
      const found = message.bodyText.split(`${path}#`)[1]?.split(/\s/)[0];
      if (found) return found;
    }
    throw new Error(`no customer link to ${path} was sent`);
  }
}

/** An address to write to, and a number whose last four digits open the link. */
export async function giveContact(
  app: INestApplication<App>,
  organizationId: string,
  customerId: string,
  userId: string,
  data: { email?: string; number?: string },
): Promise<void> {
  const contactEmailEnc =
    data.email === undefined
      ? undefined
      : await app.get(OrgContextService).runAs(organizationId, () =>
          app.get(EncryptionService).encrypt('pii', data.email ?? '', {
            userId,
            entityType: 'Customer',
            entityId: customerId,
            field: 'contactEmailEnc',
          }),
        );
  await rawPrisma.customer.update({
    where: { id: customerId },
    data: {
      customerType: 'CORPORATE',
      ...(data.number ? { registrationNumber: data.number } : {}),
      ...(contactEmailEnc ? { contactEmailEnc } : {}),
    },
  });
}
