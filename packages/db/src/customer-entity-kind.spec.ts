import { describe, expect, it } from "vitest";
import {
  CUSTOMER_ENTITY_KINDS,
  customerSegmentOf,
  ENTITY_FIELDS,
  ENTITY_KIND_RULES,
  ENTITY_PAPERS,
  entityRuleOf,
  fileKindOf,
  kindHoldsField,
} from "./customer-entity-kind";

describe("what each kind of entity is asked for", () => {
  it("asks a company for exactly what it was always asked for", () => {
    const company = ENTITY_KIND_RULES.COMPANY;
    expect(company.toApprove).toEqual([
      "registrationNumber",
      "registeredAddress",
      "natureOfBusiness",
      "legalFormCode",
      "capitalAmount",
      "registrationDate",
      "establishmentNationalNumber",
      "seniorManagementNames",
    ]);
    expect(company.papers).toEqual([]);
    expect(company.owners).toBe("REQUIRED_OR_REASON");
  });

  it("asks a government body for no owner and no registration", () => {
    expect(ENTITY_KIND_RULES.GOVERNMENT.owners).toBe("NONE");
    expect(kindHoldsField("GOVERNMENT", "registrationNumber")).toBe(false);
    expect(kindHoldsField("GOVERNMENT", "foundingInstrument")).toBe(true);
  });

  it("asks a non-profit for who registered it, who founded it and where its money comes from", () => {
    expect(ENTITY_KIND_RULES.NON_PROFIT.toApprove).toEqual(
      expect.arrayContaining([
        "registrationAuthority",
        "seniorManagementNames",
        "natureOfBusiness",
        "fundingSources",
      ]),
    );
  });

  it("asks any other entity what it is before it is saved", () => {
    expect(ENTITY_KIND_RULES.OTHER.toSave).toContain("entityDescription");
  });

  it.each(CUSTOMER_ENTITY_KINDS)(
    "%s: what it needs to be saved is part of what it needs to be approved, and nothing is asked twice",
    (kind) => {
      const rule = ENTITY_KIND_RULES[kind];
      expect(rule.toApprove).toEqual(expect.arrayContaining([...rule.toSave]));
      const all = [...rule.toApprove, ...rule.optional];
      expect(new Set(all).size).toBe(all.length);
    },
  );

  it("has no field and no paper that no kind asks for", () => {
    const kinds = CUSTOMER_ENTITY_KINDS.map((k) => ENTITY_KIND_RULES[k]);
    expect(
      ENTITY_FIELDS.filter(
        (f) => !CUSTOMER_ENTITY_KINDS.some((k) => kindHoldsField(k, f)),
      ),
    ).toEqual([]);
    expect(
      ENTITY_PAPERS.filter((p) => !kinds.some((k) => k.papers.includes(p))),
    ).toEqual([]);
  });
});

describe("which kind a customer is", () => {
  it("a person has none, and an entity without one is a company", () => {
    expect(fileKindOf({ customerType: "INDIVIDUAL" })).toBe("INDIVIDUAL");
    expect(entityRuleOf({ customerType: "INDIVIDUAL" })).toBeNull();
    expect(fileKindOf({ customerType: "CORPORATE", entityKind: null })).toBe(
      "COMPANY",
    );
  });

  it("counts a company in the group it always counted in, and the others apart", () => {
    const group = (entityKind: string) =>
      customerSegmentOf({ customerType: "CORPORATE", entityKind });
    expect(CUSTOMER_ENTITY_KINDS.map(group)).toEqual([
      "CORPORATE",
      "GOVERNMENT",
      "NON_PROFIT",
      "OTHER",
    ]);
  });
});
