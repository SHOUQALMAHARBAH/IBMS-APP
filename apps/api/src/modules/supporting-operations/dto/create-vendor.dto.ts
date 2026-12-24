import { IsIn, IsOptional, IsString, IsUUID, Length } from 'class-validator';
import { VENDOR_TYPES, type VendorType } from '../vendor.config';

/** Process 67 — `POST /vendors` (`vendor.create`). Procurement's own use
 * case is `vendorType: 'other'`; the other six values exist for #71 (Vendor
 * Management) and Part D's third-party-governance register, the SAME
 * shared `Vendor` model. */
export class CreateVendorDto {
  @IsString()
  @Length(1, 200)
  name!: string;

  @IsIn(VENDOR_TYPES)
  vendorType!: VendorType;

  /**
   * MODULE 5 PART 2 — the office's insurer record this vendor row IS.
   *
   * Module paper §٤.١ asks for a data-processing agreement per insurer. `DataProcessingAgreement`
   * hangs off a vendor, so an insurer gets one by being registered as a vendor that NAMES it —
   * and from there the existing assess → sign → DPO-approve flow applies unchanged.
   *
   * Optional, and only meaningful with `vendorType: 'insurer'` (refused otherwise, by name). An
   * id from another office answers exactly as an id that does not exist.
   */
  @IsOptional()
  @IsUUID()
  insurerId?: string;
}
