import { prisma } from '../tenant-prisma';

/**
 * Fills what module 3 made KYC approval ask for (owner decision 213/1), for a test whose subject is
 * something else — the screening hold, segregation of duties, the re-KYC cadence.
 *
 * ⛔ Written straight to the row ON PURPOSE and only here: `module-3-customer-file.e2e-spec.ts` is the
 * test that fills a file through the real routes and proves the refusal while it is incomplete.
 */
export async function completeCustomerFile(customerId: string): Promise<void> {
  const customer = await prisma.customer.findUniqueOrThrow({
    where: { id: customerId },
    select: { customerType: true },
  });
  const legalForm = await prisma.legalForm.findFirstOrThrow({
    select: { code: true },
  });
  await prisma.customer.update({
    where: { id: customerId },
    data: {
      relationshipPurpose: 'تأمين ممتلكاته',
      country: 'JO',
      ...(customer.customerType === 'INDIVIDUAL'
        ? {
            placeOfBirth: 'عمّان',
            currentAddress: 'عمّان، شارع المدينة المنورة',
            permanentAddress: 'إربد، شارع الجامعة',
          }
        : {
            legalFormCode: legalForm.code,
            capitalAmount: '50000.000',
            registrationDate: new Date('2015-01-01'),
            establishmentNationalNumber: '200012345',
            seniorManagementNames: ['سامر الخطيب'],
          }),
    },
  });
  await prisma.ultimateBeneficialOwner.updateMany({
    where: { customerId, address: null },
    data: { address: 'عمّان، جبل عمّان' },
  });
}
