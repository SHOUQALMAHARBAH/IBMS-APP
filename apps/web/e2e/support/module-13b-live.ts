import { expect, type Locator, type Page } from '@playwright/test';
import { A_PDF, apiFor } from './broker-relations-live';
import { day } from './claims-live';
import type { LiveActor } from './live';
import {
  aContract,
  aPolicyToIssue,
  putInForce,
  read,
  send,
  shoot as shootInto,
  type LiveCompany,
  type PlacedPolicy,
} from './module-7-live';
import type { LiveInsurer } from './module-9-live';

/**
 * MODULE 13 part 2 — what the live acts of a shared commission use. The acts bring their own company, customer
 * and partner, so no demo figure moves. ⛔ Nothing intercepts a request.
 */

export const shoot = (page: Page, name: string) =>
  shootInto(page, `shares-${name}`, '13');

export interface LivePartnerRow {
  partner: { id: string; name: string };
  owed: string;
  paid: string;
  left: string;
  toGiveBack: string;
}
export const partnersNow = async (
  actor: LiveActor = 'finance',
): Promise<LivePartnerRow[]> =>
  (
    await read<{ items: LivePartnerRow[] }>(
      actor,
      '/partner-shares?series=GENERAL',
    )
  ).items;
export async function partnerNamed(name: string): Promise<LivePartnerRow> {
  const found = (await partnersNow()).find((p) => p.partner.name === name);
  expect(found, `«${name}» is one of the office’s partners`).toBeDefined();
  return found!;
}

/** 12 percent and its 16 percent tax, from a day on: a premium of 1,000 earns 120 and 19.200. */
export const aRate = (insurer: LiveInsurer) =>
  send('manager', '/commission/agreements', {
    insurerId: insurer.id,
    insuranceLine: 'PROPERTY_ALL_RISKS',
    ratePercent: '12',
    vatRatePercent: '16',
    effectiveFrom: day(-120),
  });

/** A policy the customer agreed to and nobody issued yet. */
export async function aPolicyNotIssued(
  customer: LiveCompany,
  insurer: LiveInsurer,
  site: string,
): Promise<PlacedPolicy> {
  const placed = await aPolicyToIssue(
    customer,
    site,
    '1000.000',
    { inceptionDate: day(0), expiryDate: day(364) },
    { insurerId: insurer.id },
  );
  expect(placed.insurerId, 'the company of the act').toBe(insurer.id);
  return placed;
}
export async function issuedToday(policyId: string): Promise<void> {
  await send(
    'placement',
    `/policies/${policyId}/issuance`,
    aContract({
      inceptionDate: day(0),
      expiryDate: day(364),
      content: { concludedOn: day(0) },
    }),
  );
  await putInForce(policyId);
}

/** A signed agreement recorded through the routes, for an act that is about something else. */
export async function aSignedAgreement(
  customer: LiveCompany,
  insurer: LiveInsurer,
  partner: string,
  { signedOn = day(-1), ours = '60', theirs = '40', actor = 'manager' } = {},
): Promise<string> {
  const api = await apiFor(actor as LiveActor);
  const paper = async (): Promise<string> => {
    const res = await api.post('/co-brokerage-agreements/papers', {
      multipart: { customerId: customer.id, file: A_PDF },
    });
    expect(res.ok(), await res.text()).toBe(true);
    return ((await res.json()) as { documentId: string }).documentId;
  };
  try {
    const papers = [await paper(), await paper(), await paper()];
    const made = await send<{ id: string }>(
      actor as LiveActor,
      '/co-brokerage-agreements',
      {
        customerId: customer.id,
        insurerId: insurer.id,
        subject: 'وساطة مشتركة في وثيقة الممتلكات',
        otherBrokerName: partner,
        otherBrokerLicenseNumber: `LIC-${partner.replace(/\D/g, '')}`,
        otherBrokerLicenseExpiresOn: day(200),
        customerConsentDocumentId: papers[0],
        insurerConsentDocumentId: papers[1],
        agreementDocumentId: papers[2],
        signedOn,
        ourSharePercent: ours,
        otherSharePercent: theirs,
      },
    );
    return made.id;
  } finally {
    await api.dispose();
  }
}

/** The insurer pays part of a settlement: the whole is 139.200, of which 19.200 is tax. */
export const insurerPaid = (
  settlementId: string,
  amount: string,
  reference: string,
) =>
  send('finance', `/commission/settlements/${settlementId}/receipts`, {
    amount,
    receivedOn: day(0),
    means: 'bank_transfer',
    reference,
  });

/** What a statement says under its figures. */
export const figure = (page: Page, key: string): Locator =>
  page.locator(`[data-partner-figures] [data-fact="${key}"]`);
