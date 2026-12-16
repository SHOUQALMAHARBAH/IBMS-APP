-- ---------------------------------------------------------------------------------------------
-- MESSAGE 74 ROW 7c — THE GOVERNORATE IS PICKED, THE AREA IS TYPED.
--
-- Row 7c, verbatim: «a closed governorate list would drop العبدلي» was your reason for leaving it
-- free text. Then two levels: governorate (pick-list, the twelve) and area (free text). Do not
-- leave the governorate free.»
--
-- 🔴 AND THE OBJECTION WAS RIGHT ABOUT THE WRONG LEVEL. العبدلي is an AREA of Amman, not a
-- governorate — so «a closed list would drop it» is true of a one-level answer and says nothing
-- about picking the level that IS closed. Jordan has twelve governorates and the `City` table has
-- held all twelve since it was seeded.
--
-- ⛔ NOTHING IS MIGRATED. Rows written before this hold a whole typed address in `location`
-- («عمّان - العبدلي»), and splitting them on a separator nobody agreed would invent a governorate
-- for every one of them — the kind of silent re-interpretation this repository refuses by name.
-- ⟶ Old rows keep reading exactly as entered; new ones put the governorate's NAME in `location`
--   and the rest here.
-- ---------------------------------------------------------------------------------------------

ALTER TABLE "Prospect" ADD COLUMN "locationArea" TEXT;
