import { prisma } from '../tenant-prisma';

/**
 * A FIXTURE: the customer's disclosure consent for ONE insurance company, by name.
 *
 * Module 6 items 1–2 (owner decision 218 rulings 1 and 3): the api refuses to mark a request for
 * quotes sent to a company the customer has not agreed to (`RFQ_SEND_HELD_NO_CONSENT`). A spec
 * that is about something else — a quotation, a deactivated insurer, art. 15/d — needs its
 * companies sent, so it records what the officer would have recorded first.
 *
 * ⚠️ WRITTEN DIRECTLY, as these specs write their customers and opportunities, and only here:
 * the route's own behaviour — the unticked box, the channel, the version shown, one company never
 * covering another — is `module-6-rfq-send.e2e-spec.ts`, through HTTP.
 */
export async function grantInsurerConsent(
  rfqId: string,
  insurerId: string,
): Promise<void> {
  const rfq = await prisma.rFQ.findUniqueOrThrow({
    where: { id: rfqId },
    select: { opportunity: { select: { customerId: true } } },
  });
  const customerId = rfq.opportunity.customerId;
  const already = await prisma.consentRecord.findFirst({
    where: {
      customerId,
      insurerId,
      purpose: 'SHARING_WITH_INSURER',
      granted: true,
      withdrawnAt: null,
    },
    select: { id: true },
  });
  if (already) return;
  await prisma.consentRecord.create({
    data: {
      customerId,
      insurerId,
      purpose: 'SHARING_WITH_INSURER',
      granted: true,
      consentTextVersion: 'fixture',
      channel: 'IN_PERSON',
      grantedAt: new Date(),
    },
  });
}
