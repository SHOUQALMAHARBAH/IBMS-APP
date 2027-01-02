-- The ledger's screens on five years of an office's work (owner decision 252). Whether a year's basis is used was
-- asked by comparing every commission with every entry: 1.2 seconds a year. The same question, by the index.
CREATE INDEX "JournalEntry_sourceId_idx" ON "JournalEntry"("sourceId");
CREATE OR REPLACE FUNCTION ledger_year_basis_is_used(p_from DATE, p_to DATE) RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
  WITH settled AS MATERIALIZED (
    SELECT DISTINCT l."settlementId" AS id FROM "CommissionMovement" m
      LEFT JOIN "CommissionMovement" o ON o."id" = m."originalId"
      JOIN "CommissionSettlementLine" l ON l."movementId" = m."id"
     WHERE COALESCE(o."occurredOn", m."occurredOn") BETWEEN p_from AND p_to
  ), sources AS (
    SELECT s.id FROM settled s
    UNION ALL SELECT r."id" FROM "CommissionReceipt" r JOIN settled s ON s.id = r."settlementId"
    UNION ALL SELECT x."id" FROM "CommissionSettlementLine" x JOIN settled s ON s.id = x."settlementId"
  )
  SELECT EXISTS (SELECT 1 FROM sources s JOIN "JournalEntry" e ON e."sourceId" = s.id
                  WHERE NOT EXISTS (SELECT 1 FROM "JournalEntry" r WHERE r."reversesEntryId" = e."id"))
$$;
