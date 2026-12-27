import { Injectable } from '@nestjs/common';

/**
 * ITEM 14 — text messages, behind an interface and switched off.
 *
 * There is no provider, so there is no cost and nothing leaves. The day the owner chooses one, a
 * second class implements this interface and `MandateModule` binds it; nothing that calls it moves.
 * ⛔ WhatsApp is not a channel («قرارات ٩ تشرين الأول» ٤٤).
 */
export type SmsOutcome = 'SENT' | 'NOT_ENABLED' | 'SEND_FAILED';

export interface SmsProvider {
  readonly enabled: boolean;
  send(message: { to: string; text: string }): Promise<{ outcome: SmsOutcome }>;
}

export const SMS_PROVIDER = Symbol('SMS_PROVIDER');

@Injectable()
export class NotEnabledSmsProvider implements SmsProvider {
  readonly enabled = false;

  send(): Promise<{ outcome: SmsOutcome }> {
    return Promise.resolve({ outcome: 'NOT_ENABLED' });
  }
}
