-- «Not after today» is judged on the office's own day (Asia/Amman). CURRENT_DATE is the day of the
-- database's own clock, which is universal time: from midnight to three in the morning in Jordan it is
-- still yesterday, and today's date was refused. Looser by those three hours and never stricter, so
-- every stored row passes it.
ALTER TABLE "Customer" DROP CONSTRAINT "Customer_registrationDate_not_future";
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_registrationDate_not_future"
  CHECK ("registrationDate" IS NULL OR "registrationDate" <= (now() AT TIME ZONE 'Asia/Amman')::date);

ALTER TABLE "Customer" DROP CONSTRAINT "Customer_dateOfBirth_not_future";
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_dateOfBirth_not_future"
  CHECK ("dateOfBirth" IS NULL OR "dateOfBirth" <= (now() AT TIME ZONE 'Asia/Amman')::date);

ALTER TABLE "UltimateBeneficialOwner" DROP CONSTRAINT "UltimateBeneficialOwner_dateOfBirth_not_future";
ALTER TABLE "UltimateBeneficialOwner" ADD CONSTRAINT "UltimateBeneficialOwner_dateOfBirth_not_future"
  CHECK ("dateOfBirth" IS NULL OR "dateOfBirth" <= (now() AT TIME ZONE 'Asia/Amman')::date);
