import { apiGet, apiPost } from '../auth/api-client';

/**
 * MODULE 0-ب ITEM (d) — the provider's registration client.
 *
 * ⚠️ THESE INTERFACES ARE HAND-COPIED OVER HTTP AND TYPESCRIPT CANNOT CHECK THEM. When the api view
 * shape changes, this file, the screen and every Playwright mock change in the SAME commit — the
 * customer-import panel shipped with two fields replaced by one, both read as `undefined`, and it
 * threw during render with nothing failing at compile time.
 */

/** One row of a provider-maintained vocabulary. */
export interface ReferenceRow {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  /**
   * Present on EVERY row of all eight lists since migration `20261130100000_value_descriptions`, each
   * enforced by its own `*_description_required` CHECK. It used to be legal forms and business models
   * alone, on the reasoning that a city and a bank are satisfied by their Arabic name; the owner
   * reversed that on 2026-10-15 with a rule pointing the other way — where a value carries NO
   * consequence the description says so, because a person who believes his choice changes the system's
   * behaviour and later finds it does not stops trusting every list after it.
   *
   * Rendered by `SelectedValueDescription` under whichever select the value was chosen in. Nullable
   * here rather than `string` deliberately: the CHECK is the authority and this interface is
   * hand-copied over HTTP, so a type promising more than the wire carries would be a claim the
   * compiler cannot keep (§ the api-view drift class).
   */
  descriptionAr: string | null;
}

export interface ReferenceData {
  countries: ReferenceRow[];
  cities: ReferenceRow[];
  banks: ReferenceRow[];
  currencies: ReferenceRow[];
  licensingAuthorities: ReferenceRow[];
  ratingAgencies: ReferenceRow[];
  legalForms: ReferenceRow[];
  businessModels: ReferenceRow[];
}

export function getReferenceData(): Promise<ReferenceData> {
  return apiGet('/reference-data');
}

/**
 * One bank from the office's register, as the BROKER-reachable route sends it — owner decision 197
 * ruling 4, message 71 item 8.
 *
 * ⛔ NO `descriptionAr`, which is the one difference from `ReferenceRow` and is deliberate: a
 * bank's description is the disclaiming line that belongs on a screen explaining a whole
 * vocabulary, and `/payment-channels`' bank field is one line in a seven-field form. Decision 170
 * ruling 3 bounds a widened route to what the picker DISPLAYS.
 */
export interface BankRow {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
}

/**
 * `GET /reference-data/banks` — gated on `/payment-channels`' OWN three codes, any-of.
 *
 * ⛔ NOT `getReferenceData()`, whose route carries `provider.office.register`: a broker does not
 * hold that, so a picker on it would 403 on every load (decision 170's own defect, measured in
 * message 70 §6).
 */
export function getBanks(): Promise<BankRow[]> {
  return apiGet('/reference-data/banks');
}

/**
 * MESSAGE 74 ROW 7b — the size bands a prospect is classified under.
 *
 * ⚠️ IT CARRIES `descriptionAr`, UNLIKE `BankRow` ABOVE, and the difference is the point. A bank's
 * description is a disclaiming line that belongs on a screen explaining a whole vocabulary; a size
 * band's description is where it says that its THRESHOLD is Central Bank circular 2513/3/28's and
 * not ours — the one sentence this list exists to carry, and the picker shows it as the option's
 * own detail line. Decision 170 ruling 3 bounds a widened route to what the picker DISPLAYS, and
 * this picker displays it.
 */
export interface BusinessSizeRow {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  descriptionAr: string | null;
}

/**
 * MESSAGE 74 ROW 7c — Jordan's twelve governorates.
 *
 * ⚠️ `BankRow`'s shape, not `BusinessSizeRow`'s: a governorate's name IS the value and there is no
 * sentence to carry beside it.
 */
export function listCities(): Promise<BankRow[]> {
  return apiGet('/reference-data/cities');
}

/**
 * MESSAGE 74 ROW 7i — a rating agency WITH its own scale.
 *
 * ⚠️ THE GRADES ARE NESTED, not a flat list with an agency key: a screen that groups a flat list
 * wrongly shows S&P's scale under AM Best's name, which is this row's own defect from the other
 * side. ⛔ No `nameAr` on a GRADE — «AA-» is the agency's published notation.
 */
export interface RatingScale {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  grades: { code: string; symbol: string }[];
}

export function listRatingScales(): Promise<RatingScale[]> {
  return apiGet('/reference-data/rating-scales');
}

/**
 * MESSAGE 74 ROW 7h — why an insurer declined a quote request.
 *
 * ⚠️ `ReferenceRow`'s shape: this picker SHOWS each row's description, which is where it says
 * the reason binds the company to nothing.
 */
export function listDeclineReasons(): Promise<ReferenceRow[]> {
  return apiGet('/reference-data/decline-reasons');
}

/**
 * MESSAGE 74 ROW 7g — the categories a loss is registered under.
 *
 * ⚠️ `ReferenceRow`'s shape rather than `BankRow`'s: this picker SHOWS each row's description,
 * which is where it says the category is for reporting and decides no coverage question.
 */
export function listLossCauses(): Promise<ReferenceRow[]> {
  return apiGet('/reference-data/loss-causes');
}

/**
 * MESSAGE 74 ROW 7f — ISO 3166-1's 249 countries, for every field that asks a nationality.
 *
 * ⚠️ `BankRow`'s shape and the VALUE is the `code`: the column's CHECK is `^[A-Z]{2}$`,
 * so «JO» is what travels and the Arabic name is what the reader picks it by.
 */
export function listCountries(): Promise<BankRow[]> {
  return apiGet('/reference-data/countries');
}

/**
 * MESSAGE 74 ROW 7e — the currencies a premium may be quoted in.
 *
 * ⚠️ `BankRow`'s shape, and the VALUE is the `code` rather than the name: the api stores a
 * three-letter ISO 4217 code and `QuotationTermsDto` matches `^[A-Za-z]{3}$`, so «JOD» is what
 * travels and the Arabic name is what the reader picks it by.
 */
export function listCurrencies(): Promise<BankRow[]> {
  return apiGet('/reference-data/currencies');
}

/** `GET /reference-data/business-sizes` — gated on `/prospects/new`'s OWN two codes, any-of. */
export function listBusinessSizes(): Promise<BusinessSizeRow[]> {
  return apiGet('/reference-data/business-sizes');
}

export interface InsuranceLineOption {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  category: 'GENERAL' | 'LIFE';
}

/** The STANDARD catalogue only. A licence scope is chosen from the 32 standard lines; an office's
 *  own additional lines are recorded after it exists, so they cannot appear here. */
export function listStandardInsuranceLines(): Promise<InsuranceLineOption[]> {
  return apiGet('/insurance-lines');
}

export interface RegisterBrokerageOfficeInput {
  code: string;
  legalName: string;
  legalNameAr: string;
  tradeName?: string;
  legalFormId: string;
  nationalEstablishmentNo: string;
  commercialRegistrationNo: string;
  commercialRegistrationDate?: string;
  taxNumber: string;
  subdomain: string;
  brokerageKind: 'DIRECT' | 'REINSURANCE';
  brokerKind: 'NATURAL_PERSON' | 'CORPORATE';
  licenseNumber: string;
  licensingAuthorityId: string;
  licenseIssuedAt: string;
  licenseExpiresAt: string;
  certificateFileName: string;
  certificateStorageRef: string;
  renewalRequestedAt?: string;
  licensedLineIds: string[];
  /** DECISION 88 — art. 10/a/2 and art. 10/a/3. OPTIONAL: absence does not block the save, it makes
   *  the derived registration pack incomplete. */
  premisesTenureFileName?: string;
  premisesTenureStorageRef?: string;
  associationMembershipFileName?: string;
  associationMembershipStorageRef?: string;
  countryId: string;
  cityId: string;
  address: string;
  phone: string;
  email: string;
  website?: string;
  generalManagerName: string;
  complianceOfficerName: string;
  complianceOfficerEmail: string;
  complianceOfficerPhone?: string;
  bankGuaranteeNo?: string;
  bankGuaranteeBankId?: string;
  bankGuaranteeAmount?: string;
  bankGuaranteeExpiry?: string;
  piPolicyNumber: string;
  piInsurerName: string;
  piCoverageLimit: string;
  piExpiresAt: string;
  paidUpCapital?: string;
  bankId: string;
  iban: string;
  currencyId: string;
}

export interface RegisteredOffice {
  id: string;
  code: string | null;
  legalName: string;
  legalNameAr: string;
  administratorRoleId: string;
  administratorGrantCount: number;
  /**
   * DECISION 88 — DERIVED, never stored, and it NAMES what is missing rather than counting it.
   *
   * `missing` lists the documents THIS SYSTEM does not hold. It is never a finding about the office:
   * an office licensed by the Central Bank has already submitted them to the regulator, so our not
   * holding a copy is a gap in our record.
   */
  registrationPack: {
    missing: ('premisesTenure' | 'associationMembership')[];
    complete: boolean;
  };
  /** DERIVED from the branch categories, never entered — decision 67. */
  licensedTypes: ('GENERAL' | 'LIFE')[];
  /**
   * Art. 4/a, as INFORMATION. `meetsRequirement: false` with `capitalIsUnrecorded: true` means
   * nobody typed a figure, which is a DIFFERENT FACT from a figure that is short — the screen must
   * render them differently or it tells an office it is undercapitalised when nobody entered a
   * number.
   */
  capital: {
    requiredCapital: string;
    paidUpCapital: string | null;
    shortfall: string | null;
    meetsRequirement: boolean;
    capitalIsUnrecorded: boolean;
  };
  /** Art. 10/b — false means the entered expiry is not a 31 December. A WARNING, never a block: the
   *  date is entered as printed on the certificate and the certificate is the authority. */
  expiryIsEndOfCalendarYear: boolean;
  /** Whether it matches the three-calendar-year term art. 10/b requires. NULL means no issue date
   *  on record, which is not the same as a mismatch. */
  expiryMatchesThreeYearTerm: boolean | null;
}

export function registerBrokerageOffice(
  input: RegisterBrokerageOfficeInput,
): Promise<RegisteredOffice> {
  return apiPost('/provider/brokerage-offices', input);
}

/**
 * MODULE 0-ب ITEM (e) — registering an INSURANCE COMPANY.
 *
 * ⚠️ HAND-COPIED OVER HTTP, like everything else in this file. When the api view shape changes, this
 * interface, the screen and every Playwright mock change in the SAME commit.
 */
export interface RegisterInsuranceCompanyInput {
  code: string;
  legalNameAr: string;
  legalName: string;
  shortName: string;
  legalFormId: string;
  nationalEstablishmentNo: string;
  commercialRegistrationNo: string;
  taxNumber: string;
  insurerLicenseNumber: string;
  /**
   * BATCH 5 GROUP 7d — the licence term's dates. The EXPIRY is required (it is the only date the
   * standing derivation cannot do without) and the issue date is not, because a certificate may not
   * print one. Hand-copied over HTTP, so this type and the DTO move together.
   */
  insurerLicenseExpiresAt: string;
  insurerLicenseIssuedAt?: string;
  licensingAuthorityId: string;
  businessModelId: string;
  licensedLineIds: string[];
  certificateFileName: string;
  certificateStorageRef: string;
  countryId: string;
  cityId: string;
  address: string;
  phone: string;
  email: string;
  website?: string;
  quotationEmail: string;
  claimsEmail: string;
  integrationMethod: 'API' | 'PORTAL' | 'EMAIL' | 'MANUAL';
  apiEndpoint?: string;
  bankId: string;
  iban: string;
  subdomain: string;
}

export interface RegisteredInsuranceCompany {
  id: string;
  code: string | null;
  legalName: string;
  legalNameAr: string;
  shortName: string | null;
  certificateDocumentId: string;
  licensedLineCount: number;
  /** DERIVED from the catalogue categories, never entered — decision 67. */
  licensedCategories: ('GENERAL' | 'LIFE')[];
}

export function registerInsuranceCompany(
  input: RegisterInsuranceCompanyInput,
): Promise<RegisteredInsuranceCompany> {
  return apiPost('/provider/insurance-companies', input);
}
