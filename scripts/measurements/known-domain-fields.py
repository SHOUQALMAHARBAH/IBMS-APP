#!/usr/bin/env python
"""EVERY FIELD WHOSE VALUE SET IS KNOWN IS DECLARED HERE, WITH ITS SOURCE AND ITS STATE.

    python scripts/measurements/known-domain-fields.py             # report
    python scripts/measurements/known-domain-fields.py --check     # gate
    python scripts/measurements/known-domain-fields.py --self-test # prove it can fail

## HER RULING, AND WHY THIS IS A LIST RATHER THAN A SWEEP

Decision 195 ruling 5: *«every field whose value is known becomes a searchable pick-list, its
values written by the engineer from official sources under 191 and registered»* — Module B's work
brought forward, because *«بيزبط ندمج شغل مديول (ب) مع بعض مهو مش شغل كبير بينعمل مع التصميم»*.

⛔ AND IT CANNOT BE MEASURED BY A MATCHER, which is the whole reason this file exists. «Is this
field's value set known» is not a property of the source: `legalName` and `sector` are both
`@IsString()` optional text, and the difference between them is that one is a NAME and the other is
a classification somebody publishes. A regex cannot tell those apart, and a gate that guessed would
either demand a picker over customer names or miss every real case.

⟶ So the population is DECLARED, each row carrying the official source and one of three states,
and the gate enforces what it can actually check:

  * a `picked` row must name a reference file, and that file must exist and be imported by the
    screen that claims it — so a row cannot say «done» about a conversion nobody made;
  * a `blocked` row must say what it is blocked ON, in words;
  * a `free-text` row must say why the field is NOT a known domain, because «we decided this one
    stays typed» is a judgement that goes stale and should be re-read, not inherited.

## 🔴 AND THE HARDEST PART IS NOT THE PICKER, IT IS THE REGISTER BEHIND IT

A closed list over a register the engineer cannot verify is WORSE than the free text it replaces:
a broker whose bank is missing from the list cannot record the account at all, where before they
could type it. That is why `bankName` is `blocked` rather than `picked` — the CBJ's list of
licensed banks is a factual register that changes with every merger and licence, and this session
has no access to it. ⛔ Shipping a list from memory and calling it official is the one thing ruling
5 must not become.
"""
import io
import os
import pathlib
import sys

WEB = pathlib.Path("apps/web")

PICKED = "picked"
BLOCKED = "blocked"
FREE_TEXT = "free-text"


class Field:
    def __init__(self, where, label_key, state, source, reference=None, note="", via=None):
        self.where = where
        self.label_key = label_key
        self.state = state
        self.source = source
        self.reference = reference
        self.note = note
        # ⚠️ WHICH MECHANISM, DECLARED RATHER THAN SNIFFED. The first version of this check accepted
        # a `picked` row if the screen named EITHER its reference OR `EntitySearch` — and its own
        # self-test caught that: a row claiming a `PickList` over a reference the screen never
        # imports PASSED, because that screen happened to use `EntitySearch` for something else.
        # ⟶ The row says which, and the check reads only that.
        self.via = via


FIELDS = [
    Field(
        where="components/prospect/ProspectConversionForm.tsx",
        label_key="prosnSector",
        state=PICKED,
        source="ISIC Rev.4 sections A-U (the UN classification Jordan's statistics are published under)",
        reference="apps/web/lib/reference/isic-sections.ts",
        via="PickList",
        note=(
            "The field named its own source: `prosnIndustryPlaceholder` has shipped as "
            "«مثال: الصناعات التحويلية» / «e.g. Manufacturing» since the form was built, and "
            "Manufacturing is section C by name. Sections and not divisions - 419 classes in a "
            "picker is a worse field than free text."
        ),
    ),
    Field(
        where="app/(app)/payment-channels/page.tsx",
        label_key="pcBankNameLabel",
        state=PICKED,
        source="the office's own bank reference table, read from the api",
        reference="apps/web/app/(app)/payment-channels/page.tsx",
        via="PickList",
        note=(
            "✅ PICKED SINCE OWNER DECISION 197 RULING 4 (message 71 item 8), and the row it "
            "replaces is kept here because the CORRECTION is the interesting part. It read "
            "BLOCKED, with a reason that had itself been corrected once: the first note said the "
            "CBJ's list of licensed banks was a register this session could not read, and measured, "
            "the product HAS it. The second note said the block was a PERMISSION — "
            "`GET /reference-data` carries `provider.office.register`, which measured is held by "
            "ZERO seeded office roles — and that was right about the fact and wrong about the "
            "remedy. ⟶ Decision 170 ruling 1: the SCREEN'S OWN permission opens the list the "
            "screen needs. `GET /reference-data/banks` is gated on this screen's own three codes, "
            "any-of, admitting EXACTLY ONE role (FINANCE_COLLECTIONS_OFFICER), pinned by name in "
            "`route-role-reach.spec.ts`. ⛔ No code minted and no role granted anything, so "
            "decision 131 is untouched. ⛔ AND IT IS A NARROW SECOND ROUTE rather than an any-of "
            "on the eight-list one, which ruling 3 is what decides: that route answers with eight "
            "vocabularies, and a broker choosing a bank has no business being handed the licensing "
            "authorities and the rating agencies. ⚠️ The stored value is still the NAME — "
            "`PaymentChannel.bankName` is a `String?` and nothing on the wire changed — and the "
            "field falls back to free text when the register is empty, which is the only honest "
            "behaviour for a reference list that may not have been populated."
        ),
    ),
    Field(
        where="components/insurer/InsurerFormTemplatesPane.tsx",
        label_key="insFormsColLabel",
        state=FREE_TEXT,
        source="none - it is the wording printed on THIS company's own paper form",
        note=(
            "MESSAGE 75 ROW 2, owner decision 204 ruling 2. The office is transcribing the "
            "field names off an insurer's submission form, and every insurer words its form "
            "differently - that is the whole reason a form is mapped per company rather than "
            "once for the platform. A closed list here would be a list of what WE think the "
            "fields should be called, and the administrator's job is to record what THEY are "
            "called."
        ),
    ),
    Field(
        where="components/insurer/InsurerFormTemplatesPane.tsx",
        label_key="insFormsColKey",
        state=FREE_TEXT,
        source="none - a machine key the administrator mints for this mapping",
        note=(
            "A DIFFERENT REASON FROM ITS NEIGHBOUR, which is why it is a second entry. The "
            "label is what the paper says; the KEY is the handle a later submission is written "
            "against, and it is minted here because nothing else in the system knows this "
            "company's form exists yet. `MapInsurerFormFieldDto` bounds it at 1-100 characters "
            "and the database's unique index refuses a repeat within one template, so the "
            "constraint that matters is enforced where it can be."
        ),
    ),
    Field(
        where="components/insurer/InsurerFormTemplatesPane.tsx",
        label_key="insFormsSourceRefLabel",
        state=FREE_TEXT,
        source="none - and the API's own DTO says why",
        note=(
            "`MapOfficeInsurerFormDto` records it in the schema itself: «Free text: it is a "
            "reference an administrator types, not a resolvable id - this system has no object "
            "storage». A picker needs something to pick FROM, and there is no document store to "
            "read. "
            "\u26a0\ufe0f Recorded rather than left undecided, because the day object storage "
            "lands this is the first field that should become a picker."
        ),
    ),
    Field(
        where="components/prospect/ProspectConversionForm.tsx",
        label_key="prosnLocation",
        state=FREE_TEXT,
        source="Jordan's twelve governorates would be the closed set, IF that is what the field means",
        note=(
            "AMBIGUOUS BY DESIGN AND LEFT SO. «الموقع» is not «العنوان»: it could be the "
            "governorate (twelve values, official, stable) or the company's actual address, and "
            "decision 166's own line keeps «detailed addresses» free text. Nobody has decided "
            "which this field is, and a closed governorate list would silently drop «العبدلي» "
            "from a row that has it. ⟶ Reported rather than guessed."
        ),
    ),
    Field(
        where="components/prospect/ProspectConversionForm.tsx",
        label_key="prosnActivity",
        state=FREE_TEXT,
        source="none - this is the company's own description of what it does",
        note=(
            "It sits BESIDE the sector field and answers a different question: the sector is the "
            "classification, the activity is this company's own words for its business. Decision "
            "166 keeps «notes» free text, and this is one."
        ),
    ),
    Field(
        where="app/(app)/provider-register-insurer/page.tsx",
        label_key="regOfficeCity",
        state=PICKED,
        source="the office's own city reference table, read from the api",
        reference="apps/web/app/(app)/provider-register-insurer/page.tsx",
        via="EntitySearch",
        note=(
            "ALREADY PICKED before ruling 5, and through `EntitySearch` rather than `PickList` - "
            "correctly, because the cities are a SERVER table rather than a list the screen has. "
            "`PickList`'s own header draws that line."
        ),
    ),
    Field(
        where="app/(app)/audit-trail/page.tsx",
        label_key="atEntityTypeLabel",
        state=FREE_TEXT,
        source="the eighteen worded workflow entity types are SUGGESTED, and anything is accepted",
        note=(
            "A `datalist` and deliberately not a closed list: `AuditLogEntry.entityType` is a bare "
            "`String` with no enum - an OPEN set - so a closed list would make the field NARROWER "
            "than the data it searches. Message 70 §3 finding 9 records the measurement."
        ),
    ),
]


def check() -> int:
    errors = []
    for f in FIELDS:
        if f.state == PICKED:
            if not f.reference:
                errors.append(
                    "%s is `picked` and names no reference file. A row cannot say «done» about a "
                    "conversion with nothing behind it." % f.label_key
                )
                continue
            if not os.path.isfile(f.reference):
                errors.append(
                    "%s names `%s`, which does not exist. Either the file moved or the row is "
                    "stale." % (f.label_key, f.reference)
                )
                continue
            screen = WEB / f.where
            if not screen.is_file():
                errors.append("%s names `%s`, which does not exist." % (f.label_key, f.where))
                continue
            src = io.open(screen, encoding="utf-8").read()
            if f.via == "PickList":
                stem = pathlib.Path(f.reference).stem
                if stem not in src or "PickList" not in src:
                    errors.append(
                        "%s is declared as a `PickList` over `%s`, and `%s` does not name both. A "
                        "declared conversion the screen does not make is the one failure this file "
                        "exists to catch." % (f.label_key, f.reference, f.where)
                    )
            elif f.via == "EntitySearch":
                if "EntitySearch" not in src:
                    errors.append(
                        "%s is declared as an `EntitySearch`, and `%s` does not use one."
                        % (f.label_key, f.where)
                    )
            else:
                errors.append(
                    "%s is `picked` and declares no mechanism. It is `PickList` (a list the screen "
                    "has) or `EntitySearch` (a table the server has) — `PickList`'s own header "
                    "draws that line, and using one where the other belongs is the expensive "
                    "mistake." % f.label_key
                )
        elif f.state in (BLOCKED, FREE_TEXT):
            if len(f.note.strip()) < 40:
                errors.append(
                    "%s is `%s` and says nothing about why. «We decided it stays typed» is a "
                    "judgement that goes stale, so it is written down or it is not declared."
                    % (f.label_key, f.state)
                )
        else:
            errors.append("%s has an unknown state `%s`." % (f.label_key, f.state))

    if errors:
        print("REFUSED:")
        for e in errors:
            print("  - %s" % e)
        return 1
    return 0


def report() -> None:
    by_state = {}
    for f in FIELDS:
        by_state.setdefault(f.state, []).append(f)
    print()
    print("  known-domain fields declared        %d" % len(FIELDS))
    for state in (PICKED, BLOCKED, FREE_TEXT):
        rows = by_state.get(state, [])
        print("    %-10s %d" % (state, len(rows)))
        for f in rows:
            print("      %-26s %s" % (f.label_key, f.source[:70]))
    print()


def self_test() -> int:
    global FIELDS
    cases = []

    keep = FIELDS
    # 1. a `picked` row naming no reference must fail
    FIELDS = [Field("components/prospect/ProspectConversionForm.tsx", "x", PICKED, "s")]
    cases.append(("a picked row with no reference file is refused", check() == 1))
    FIELDS = [
        Field(
            "components/prospect/ProspectConversionForm.tsx",
            "x",
            PICKED,
            "s",
            reference="apps/web/lib/reference/isic-sections.ts",
        )
    ]
    cases.append(("a picked row declaring no mechanism is refused", check() == 1))
    # 2. a `picked` row whose reference does not exist must fail
    FIELDS = [
        Field(
            "components/prospect/ProspectConversionForm.tsx",
            "x",
            PICKED,
            "s",
            reference="apps/web/lib/reference/does-not-exist.ts",
        )
    ]
    cases.append(("a picked row whose reference is missing is refused", check() == 1))
    # 3. a `picked` row the screen does not import must fail
    FIELDS = [
        Field(
            "app/(app)/payment-channels/page.tsx",
            "x",
            PICKED,
            "s",
            reference="apps/web/lib/reference/isic-sections.ts",
            via="PickList",
        )
    ]
    cases.append(("a picked row the screen never imports is refused", check() == 1))
    # 4. a blocked row with no reason must fail
    FIELDS = [Field("w", "x", BLOCKED, "s", note="short")]
    cases.append(("a blocked row with no stated reason is refused", check() == 1))
    # 5. the real population must pass
    FIELDS = keep
    cases.append(("the declared population passes", check() == 0))

    passed = 0
    for title, ok in cases:
        passed += 1 if ok else 0
        print("  %-4s %s" % ("ok" if ok else "FAIL", title))
    print("\n  self-test: %d/%d" % (passed, len(cases)))
    return 0 if passed == len(cases) else 1


def main(argv: list[str]) -> int:
    if "--self-test" in argv:
        return self_test()
    report()
    if "--check" in argv:
        rc = check()
        if rc == 0:
            print("  OK: every known-domain field is declared with its source and its state.")
        return rc
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
