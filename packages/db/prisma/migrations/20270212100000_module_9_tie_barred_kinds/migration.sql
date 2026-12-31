-- Module 9, left from module 8 item 1 (owner decision 244).
--
-- Module 8's migration gave every office of its day the eleven kinds of art. 16/ي/٨. Where the
-- catalogue of insurance lines was still empty (it is written by the seed, after every migration), the
-- kinds were tied to nothing, and the writer that runs afterwards adds missing LETTERS only. So an
-- office could hold all eleven and collect a premium of aviation with no declaration.
--
-- Tied here: a kind the instrument names, that covers no line and that nobody of the office has saved.
-- On a database built from nothing the catalogue is empty on this line too, and the seed ties them.
DO $$
DECLARE tied INT;
BEGIN
  INSERT INTO "PremiumCollectionBarredLine" ("id", "organizationId", "kindId", "insuranceLineId")
    SELECT gen_random_uuid()::text, k."organizationId", k."id", l."id"
      FROM "PremiumCollectionBarredKind" k
      JOIN (VALUES ('ب', 'AVIATION'), ('د', 'AVIATION'), ('ج', 'MARINE_HULL'), ('هـ', 'MARINE_HULL'),
                   ('و', 'LIFE_PENSION_ANNUITY'), ('ز', 'LIFE_SAVINGS_INVESTMENT')) AS t(letter, code) ON t.letter = k."letter"
      JOIN "InsuranceLine" l ON l."code" = t.code
     WHERE k."changedByUserId" IS NULL
       AND NOT EXISTS (SELECT 1 FROM "PremiumCollectionBarredLine" x WHERE x."kindId" = k."id");
  GET DIAGNOSTICS tied = ROW_COUNT;
  RAISE NOTICE 'module 9: % barred kind(s) tied to the line the instrument names', tied;
END $$;
