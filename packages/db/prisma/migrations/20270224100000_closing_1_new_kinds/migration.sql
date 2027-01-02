-- CLOSING STAGE 1. A new value of a type cannot be used in the transaction that adds it, so these come first.
ALTER TYPE "DocumentCategory" ADD VALUE 'OFFICE_FORM_SOURCE';
ALTER TYPE "DocumentCategory" ADD VALUE 'SIGNED_FORM';
ALTER TYPE "DocumentCategory" ADD VALUE 'FORM_ATTACHMENT';
ALTER TYPE "DocumentCategory" ADD VALUE 'PRIVACY_PAPER';
ALTER TYPE "DataTransferKind" ADD VALUE 'APPLICATION_FORM';
