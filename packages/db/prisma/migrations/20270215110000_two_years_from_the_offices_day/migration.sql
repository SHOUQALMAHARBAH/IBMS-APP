-- The next review is two years at most after the day of this one, and that day is the office's own
-- (Asia/Amman): "reviewedAt" is written in universal time, where from midnight to three in the morning in
-- Jordan it is still yesterday, so a review set for two years to the day was refused by the database after
-- the service had accepted it. Looser by one day in those hours and never stricter.
ALTER TABLE "RiskRatingReview" DROP CONSTRAINT "RiskRatingReview_next_within_two_years";
ALTER TABLE "RiskRatingReview" ADD CONSTRAINT "RiskRatingReview_next_within_two_years"
  CHECK ("nextReviewDueOn" IS NULL
    OR "nextReviewDueOn" <= (("reviewedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Amman')::date + INTERVAL '2 years')::date);
