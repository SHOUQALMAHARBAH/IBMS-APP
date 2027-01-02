/**
 * What a customer who is not a person IS, and what its file is asked for (owner message «closing 2»,
 * request 185). The api and the screens both read this file, so they cannot ask for two things.
 *
 * `Customer.customerType` still says «a person or not»: everything that screens, prices or matches a
 * legal person reads it and did not change. `Customer.entityKind` says which kind of legal person.
 *
 * No sentence built on this list says the law obliges the office.
 */
export const CUSTOMER_ENTITY_KINDS = [
  "COMPANY",
  "GOVERNMENT",
  "NON_PROFIT",
  "OTHER",
] as const;
export type CustomerEntityKindCode = (typeof CUSTOMER_ENTITY_KINDS)[number];

/** A customer's kind in one word: a person, or which kind of entity. */
export const CUSTOMER_FILE_KINDS = ["INDIVIDUAL", ...CUSTOMER_ENTITY_KINDS] as const;
export type CustomerFileKind = (typeof CUSTOMER_FILE_KINDS)[number];

/** The fields that belong to an entity and not to a person. */
export const ENTITY_FIELDS = [
  "registrationNumber",
  "registeredAddress",
  "natureOfBusiness",
  "legalFormCode",
  "capitalAmount",
  "registrationDate",
  "establishmentNationalNumber",
  "seniorManagementNames",
  "foundingInstrument",
  "registrationAuthority",
  "fundingSources",
  "authorizedSignatory",
  "entityDescription",
] as const;
export type EntityField = (typeof ENTITY_FIELDS)[number];

/** The papers a kind is asked for before its KYC file is approved. */
export const ENTITY_PAPERS = [
  "FOUNDING_INSTRUMENT",
  "REGISTRATION_CERTIFICATE",
  "SIGNATORY_AUTHORISATION",
  "PROOF_OF_EXISTENCE",
] as const;
export type EntityPaper = (typeof ENTITY_PAPERS)[number];

/**
 * Who stands behind it:
 *   REQUIRED_OR_REASON  an owner, or a written reason why there is none;
 *   MAY_BE_RECORDED     not asked for, and recorded when there is one;
 *   NONE                there is none, and none can be recorded.
 */
export type OwnersRule = "REQUIRED_OR_REASON" | "MAY_BE_RECORDED" | "NONE";

export interface EntityKindRule {
  /** Without these the file is not saved at all. */
  toSave: readonly EntityField[];
  /** Without these its KYC file is not approved. Holds `toSave` too. */
  toApprove: readonly EntityField[];
  /** Accepted and shown, and its absence stops nothing. */
  optional: readonly EntityField[];
  papers: readonly EntityPaper[];
  owners: OwnersRule;
}

export const ENTITY_KIND_RULES: Readonly<
  Record<CustomerEntityKindCode, EntityKindRule>
> = {
  /** Exactly what a company was asked for before the other kinds existed. */
  COMPANY: {
    toSave: ["registrationNumber", "registeredAddress", "natureOfBusiness"],
    toApprove: [
      "registrationNumber",
      "registeredAddress",
      "natureOfBusiness",
      "legalFormCode",
      "capitalAmount",
      "registrationDate",
      "establishmentNationalNumber",
      "seniorManagementNames",
    ],
    optional: [],
    papers: [],
    owners: "REQUIRED_OR_REASON",
  },
  GOVERNMENT: {
    toSave: ["registeredAddress", "natureOfBusiness"],
    toApprove: [
      "registeredAddress",
      "natureOfBusiness",
      "foundingInstrument",
      "authorizedSignatory",
    ],
    optional: ["establishmentNationalNumber"],
    papers: ["FOUNDING_INSTRUMENT", "SIGNATORY_AUTHORISATION"],
    owners: "NONE",
  },
  NON_PROFIT: {
    toSave: ["registrationNumber", "registeredAddress", "natureOfBusiness"],
    toApprove: [
      "registrationNumber",
      "registrationAuthority",
      "registrationDate",
      "registeredAddress",
      "natureOfBusiness",
      "seniorManagementNames",
      "fundingSources",
      "authorizedSignatory",
    ],
    optional: ["establishmentNationalNumber"],
    papers: ["REGISTRATION_CERTIFICATE", "SIGNATORY_AUTHORISATION"],
    owners: "MAY_BE_RECORDED",
  },
  OTHER: {
    toSave: ["entityDescription", "registeredAddress", "natureOfBusiness"],
    toApprove: [
      "entityDescription",
      "registeredAddress",
      "natureOfBusiness",
      "foundingInstrument",
      "authorizedSignatory",
    ],
    optional: ["registrationNumber", "establishmentNationalNumber"],
    papers: ["PROOF_OF_EXISTENCE", "SIGNATORY_AUTHORISATION"],
    owners: "REQUIRED_OR_REASON",
  },
};

interface KindColumns {
  customerType: string;
  entityKind?: string | null;
}

/** An entity with no kind written is a company: that is what every one of them was. */
export function fileKindOf(customer: KindColumns): CustomerFileKind {
  if (customer.customerType === "INDIVIDUAL") return "INDIVIDUAL";
  return (
    CUSTOMER_ENTITY_KINDS.find((k) => k === customer.entityKind) ?? "COMPANY"
  );
}

/** The rule of an entity's kind, or null for a person. */
export function entityRuleOf(customer: KindColumns): EntityKindRule | null {
  const kind = fileKindOf(customer);
  return kind === "INDIVIDUAL" ? null : ENTITY_KIND_RULES[kind];
}

/** Whether a field has a place in this kind's file at all. */
export function kindHoldsField(
  kind: CustomerEntityKindCode,
  field: string,
): boolean {
  const rule = ENTITY_KIND_RULES[kind];
  return [...rule.toApprove, ...rule.optional].some((f) => f === field);
}

/**
 * The group a customer counts in on the reports «by kind of customer». A company keeps the name its
 * group always had.
 */
export type CustomerSegment =
  "INDIVIDUAL" | "CORPORATE" | Exclude<CustomerEntityKindCode, "COMPANY">;
export function customerSegmentOf(customer: KindColumns): CustomerSegment {
  const kind = fileKindOf(customer);
  return kind === "COMPANY" ? "CORPORATE" : kind;
}

/** Who stands behind him; a person is his own, so none is recorded beside him. */
export function ownersRuleOf(customer: KindColumns): OwnersRule {
  return entityRuleOf(customer)?.owners ?? "NONE";
}
