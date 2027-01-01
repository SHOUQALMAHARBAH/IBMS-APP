import { IsBoolean, IsOptional, IsUUID } from 'class-validator';

/**
 * Process 71 — `POST /vendors/:id/terminate` (`vendor.deactivate`).
 * `confirmDataReturnOrDestruction: true` is MANDATORY (checked in the
 * service, not by `class-validator`, the `FulfilDsrDto` staff-attestation
 * precedent) — there is no automated verification that a vendor actually
 * returned or destroyed the data it held, so this is a deliberate,
 * conscious attestation by the officer terminating the relationship, not a
 * system-verified fact.
 */
export class TerminateVendorDto {
  @IsOptional()
  @IsBoolean()
  confirmDataReturnOrDestruction?: boolean;

  /** The vendor's own confirmation or certificate. It may come after the end; until then it is missed. */
  @IsOptional()
  @IsUUID()
  returnProofPaperId?: string;
}
