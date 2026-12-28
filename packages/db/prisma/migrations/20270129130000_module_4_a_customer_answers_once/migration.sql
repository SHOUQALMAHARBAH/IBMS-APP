-- Module 4: a mandate is answered by the customer once. «لا أوافق» closes the link as answered too, so
-- without this the database would still have accepted «أوافق» after it. Nothing in the api does that;
-- the rule stands under the api as the others here do.
CREATE OR REPLACE FUNCTION "mandate_event_is_what_happened"() RETURNS TRIGGER AS $$
BEGIN
  IF NEW."kind"::text IN ('CONFIRMED_BY_CUSTOMER', 'DECLINED_BY_CUSTOMER') AND NOT EXISTS (
    SELECT 1 FROM "MandateLink" l
     WHERE l."mandateId" = NEW."mandateId" AND l."purpose"::text = 'CONFIRM'
       AND l."closeReason"::text = 'ANSWERED'
  ) THEN
    RAISE EXCEPTION 'MandateEvent: % is written only when the customer answered the link', NEW."kind";
  END IF;
  IF NEW."kind"::text IN ('CONFIRMED_BY_CUSTOMER', 'DECLINED_BY_CUSTOMER') AND EXISTS (
    SELECT 1 FROM "MandateEvent" e
     WHERE e."mandateId" = NEW."mandateId"
       AND e."kind"::text IN ('CONFIRMED_BY_CUSTOMER', 'DECLINED_BY_CUSTOMER')
  ) THEN
    RAISE EXCEPTION 'MandateEvent: the customer has already answered this mandate';
  END IF;
  IF NEW."kind"::text = 'WITHDRAWN_BY_CUSTOMER' AND NOT EXISTS (
    SELECT 1 FROM "MandateLink" l
     WHERE l."mandateId" = NEW."mandateId" AND l."purpose"::text = 'WITHDRAW'
       AND l."closeReason"::text = 'ANSWERED'
  ) THEN
    RAISE EXCEPTION 'MandateEvent: the customer withdraws from the link, not through an employee';
  END IF;
  IF NEW."kind"::text = 'CONFIRMED_BY_SIGNED_PAPER' AND NOT EXISTS (
    SELECT 1 FROM "Mandate" m
     WHERE m."id" = NEW."mandateId" AND m."method"::text = 'SIGNED_PAPER'
  ) THEN
    RAISE EXCEPTION 'MandateEvent: only a mandate that carries its signed paper is confirmed by one';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
