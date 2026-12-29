-- MODULE 8 (owner decision 241/6): «صورة الهوية: تحتاج الصلاحية والسبب نفسيهما اللذين يحتاجهما كشف
-- الرقم الوطني كاملاً، لأن الصورة تُظهر الرقم.»
--
-- A paper filed before this keeps NULL: nobody said what it is, so it is opened as an identity paper
-- until somebody does. Nothing is guessed from a file's name.
ALTER TABLE "Document" ADD COLUMN "customerPaperKind" "CustomerPaperKind";

ALTER TABLE "Document" ADD CONSTRAINT "Document_kind_is_a_customer_papers" CHECK (
  "customerPaperKind" IS NULL OR "category" = 'CUSTOMER_PAPER'
);
