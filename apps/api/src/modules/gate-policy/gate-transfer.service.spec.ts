import { describe, expect, it, vi } from 'vitest';
import { GateTransferService } from './gate-transfer.service';

const CHEQUE = { id: 'line-1', paperCancelled: false };
const CANCELLED = { id: 'line-2', paperCancelled: true };

/** Only what the taking back reads: the lines whose money came back, and who records it. */
function service(
  lines: { id: string; paperCancelled: boolean }[],
  systemUserId: string | null,
) {
  const withdrawn = vi.fn().mockResolvedValue(undefined);
  const made = Object.create(
    GateTransferService.prototype,
  ) as GateTransferService;
  Object.assign(made, {
    transfers: {
      linesReceivedAndReturned: () => Promise.resolve(lines),
      transaction: (work: (tx: unknown) => Promise<void>) => work('tx'),
      withdrawItsReceipts: withdrawn,
    },
    policies: { officeSystemUserId: () => Promise.resolve(systemUserId) },
  });
  return { made, withdrawn };
}

describe('what a company had written as received from a cheque that came back', () => {
  it('is withdrawn by the system’s own account, with its reason', async () => {
    const { made, withdrawn } = service([CHEQUE], 'system-1');
    await made.takeBackWhatCameBack();
    expect(withdrawn).toHaveBeenCalledExactlyOnceWith('tx', ['line-1'], {
      userId: 'system-1',
      reason: 'رجع الشيك الذي دُفع به التحويل.',
    });
  });

  it('and a transfer the office cancelled is withdrawn with its own reason', async () => {
    const { made, withdrawn } = service([CHEQUE, CANCELLED], 'system-1');
    await made.takeBackWhatCameBack();
    expect(withdrawn).toHaveBeenCalledTimes(2);
    expect(withdrawn).toHaveBeenLastCalledWith('tx', ['line-2'], {
      userId: 'system-1',
      reason: 'ألغى المكتب سند التحويل.',
    });
  });

  it('🔴 is never passed over in silence where nobody can record it', async () => {
    const { made, withdrawn } = service([CHEQUE], null);
    await expect(made.takeBackWhatCameBack()).rejects.toThrow(
      'no system account',
    );
    expect(withdrawn).not.toHaveBeenCalled();
  });

  it('asks for nobody where nothing came back', async () => {
    const { made } = service([], null);
    await expect(made.takeBackWhatCameBack()).resolves.toBeUndefined();
  });
});
