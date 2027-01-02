# -*- coding: utf-8 -*-
"""EVERY TEXT INPUT AND TEXTAREA IN `apps/web`, WITH A DECISION AGAINST EACH.

    python scripts/measurements/module-b-field-census.py            # the table
    python scripts/measurements/module-b-field-census.py --write    # write docs/module-b-field-census.md
    python scripts/measurements/module-b-field-census.py --check    # gate
    python scripts/measurements/module-b-field-census.py --self-test

## 🔴 WHY THIS FILE EXISTS, WHICH IS THE WHOLE OF MESSAGE 74 ROW 7

Decision 195 ruling 5 ordered module B forward: *«every free-text field whose value is known becomes
a searchable pick-list»*. `check:known-domain-fields` was built to hold it, and it holds a list that
is DECLARED BY HAND — six rows. The owner's walk named about forty-five fields.

⟶ So the gate reported «6 declared, 0 blocked» truthfully, for three messages, while the work it
  was supposed to govern was barely started. That is message 74's premise in one gate: **a list
  shorter than the message it came from, going green about itself.**

## ⟶ THE POPULATION IS READ OFF THE SCREENS, AND THE DECISION IS DECLARED AGAINST IT

This script finds every text control in `apps/web` — `TextInput`, `TextArea`, and a bare `<input>`
or `<textarea>` of a texty type — and joins it to `DECISIONS` below. ⛔ A site whose field has NO
declared decision FAILS the gate: «we have not decided about this one» is the state row 7 exists to
end, and silence is how it survived.

## ⚠️ THE UNIT OF DECISION IS THE FIELD, NOT THE SITE

`legalName` is typed on six screens and it is one decision. So `DECISIONS` is keyed by the field's
IDENTITY — its label key where it has one, else its `name` — and the census lists every SITE under
it, so a reader can see where a decision lands. ⛔ Keyed by site, the table would be 350 rows of
which 290 repeat, and nobody would read it.
"""
from __future__ import annotations

import io
import os
import pathlib
import re
import sys

WEB = pathlib.Path("apps/web")
CENSUS = pathlib.Path("docs/module-b-field-census.md")

PICK = "pick-list"
FREE = "free text"
DONE = "pick-list ✓"

# Texty `<input>` types. A date, a number or a checkbox is a different control with its own gate
# (`check:native-date-inputs` owns the first), so they are not this census's population.
TEXTY = {"text", "email", "search", "tel", "url", "password", None}


def say(line: str = "") -> None:
    """`print`, on a console that cannot encode Arabic. The recorded cp1252 fault."""
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(encoding, "replace").decode(encoding))


def route_of(path: pathlib.Path) -> str:
    """The route a file belongs to, or the component's own name."""
    posix = path.as_posix()
    m = re.search(r"apps/web/app/\(\w+\)/(.*)/page\.tsx$", posix)
    if m:
        return "/" + m.group(1)
    if posix.endswith("apps/web/app/(app)/page.tsx"):
        return "/"
    m = re.search(r"apps/web/components/(.*)\.tsx$", posix)
    if m:
        return "components/" + m.group(1)
    return posix


def label_for(text: str, control_id: str) -> str:
    """The key of the `<label htmlFor="...">` that names this control, or the id itself.

    🔴 THIS BRANCH IS WHY THE FIRST CENSUS WAS WRONG. A bare `<input id="cust-nationality">` labelled
    by an adjacent `<label htmlFor="cust-nationality">{t('impFieldNationality')}</label>` has no
    `name` and no `placeholder`, so it fell into the «(unnamed)» bucket — and that is exactly the
    shape the customer wizard's profile step uses, which is where half the known-value fields in
    this product live. ⟶ The census reported 9 pick-lists against a walk naming about forty-five,
    and row 7 says in so many words that a census finding fewer than forty is the census being
    wrong rather than the walk.
    """
    # ⚠️ A TRIPLE-QUOTED RAW STRING, because this pattern contains BOTH quote characters: the
    # `htmlFor="…"` attribute and the `t('…')` call. A single-quoted raw string cannot hold the
    # apostrophe and a backslash escape is not available inside `r'…'` — the first draft produced a
    # SyntaxError, which is the loud version of the recorded «a regex that compiles and matches
    # nothing» fault.
    m = re.search(
        r"""<label[^>]*htmlFor="%s"[^>]*>\s*\{t\('([^']+)'\)\}""" % re.escape(control_id),
        text,
        re.S,
    )
    return m.group(1) if m else control_id


def sites() -> list[dict]:
    """Every text control on a screen, with the field identity it belongs to."""
    out: list[dict] = []
    files = sorted(
        list(WEB.glob("app/**/*.tsx")) + list(WEB.glob("components/**/*.tsx")),
        key=lambda p: p.as_posix(),
    )
    for path in files:
        text = io.open(path, encoding="utf-8").read()

        # ── 1. a control inside a `Field`, which is where the label lives ──────────────
        taken: list[tuple[int, int]] = []
        for m in re.finditer(r"<Field\b(.*?)>(.*?)</Field>", text, re.S):
            attrs, body = m.group(1), m.group(2)
            if not re.search(r"<(TextInput|TextArea|input|textarea|Select)\b", body):
                continue
            taken.append((m.start(), m.end()))
            is_select = bool(re.search(r"<Select\b", body))
            label = re.search(r"label=\{t\('([^']+)'\)\}", attrs)
            name = re.search(r'name="([^"]+)"', attrs)
            out.append(
                {
                    "field": label.group(1) if label else (name.group(1) if name else "(unnamed)"),
                    "label": label.group(1) if label else None,
                    "kind": "select" if is_select else "text",
                    "fed": ("data" if ".map(" in body else "literal") if is_select else None,
                    "file": path.as_posix(),
                    "line": text.count("\n", 0, m.start()) + 1,
                    "route": route_of(path),
                }
            )

        # ── 2a. a PICKLIST, which is a converted field and must stay VISIBLE ──────────
        #
        # 🔴 WITHOUT THIS, CONVERTING A FIELD REMOVES IT FROM THE CENSUS. `PickList` is neither a
        # text control nor a `<Select>`, so the moment row 7b turned the size band into one the
        # field vanished from the table and only its free-text FALLBACK remained — a census whose
        # «done» rows disappear as they are done can never report progress, which is the exact
        # failure this file replaced.
        for m in re.finditer(r"<PickList([ \n/>][^>]*)", text, re.S):
            attrs = m.group(1)
            tid = re.search(r'testId="([^"]+)"', attrs)
            lab = re.search(r"label=\{t\('([^']+)'\)\}", attrs)
            out.append(
                {
                    "field": lab.group(1) if lab else (tid.group(1) if tid else "(unnamed)"),
                    "label": lab.group(1) if lab else None,
                    "kind": "picklist",
                    "fed": "data",
                    "file": path.as_posix(),
                    "line": text.count(chr(10), 0, m.start()) + 1,
                    "route": route_of(path),
                }
            )

        # ── 2. a SELECT, which is a field whose values are known BY CONSTRUCTION ──────
        #
        # 🔴 THE POPULATION WAS TOO NARROW AND ROW 7 SAID SO IN ADVANCE: «if your census finds
        # fewer than 40 pick-list rows, the census is wrong, not the walk». Counting only TEXT
        # controls answers «which known-value fields are still typed» — a useful question, and not
        # the one decision 195 ruling 5 asks. A `<Select>` IS a field whose value set is known;
        # leaving it out made the census silent about the half of the work already done, and
        # therefore unable to say how much is left.
        #
        # ⚠️ AND WHERE THE OPTIONS COME FROM IS PART OF THE ANSWER. A select fed from a `.map()`
        # over data is maintained; one with literal `<option>`s is a list frozen in a release, and
        # «provider-maintained, retire-able» (row 7 sub-point 2) is exactly the difference.
        for m in re.finditer(r"<Select\b(.*?)</Select>", text, re.S):
            whole, attrs = m.group(0), m.group(1)
            if any(a <= m.start() < b for a, b in taken):
                # Inside a `Field`, so branch 1 already recorded it under its label.
                continue
            name = re.search(r'name="([^"]+)"', attrs)
            ident_attr = re.search(r'id="([^"]+)"', attrs)
            ident = (
                name.group(1)
                if name
                else (label_for(text, ident_attr.group(1)) if ident_attr else "(unnamed)")
            )
            out.append(
                {
                    "field": ident,
                    "label": None,
                    "kind": "select",
                    "fed": "data" if ".map(" in whole else "literal",
                    "file": path.as_posix(),
                    "line": text.count("\n", 0, m.start()) + 1,
                    "route": route_of(path),
                }
            )

        # ── 3. a bare control, outside any `Field` ────────────────────────────────────
        for m in re.finditer(r"<(TextInput|TextArea|input|textarea)\b([^>]*)", text, re.S):
            if any(a <= m.start() < b for a, b in taken):
                continue
            tag, attrs = m.group(1), m.group(2)
            if tag in ("input", "textarea"):
                ty = re.search(r'type="([^"]+)"', attrs)
                if (ty.group(1) if ty else None) not in TEXTY:
                    continue
            name = re.search(r'name="([^"]+)"', attrs)
            ident_attr = re.search(r'id="([^"]+)"', attrs)
            placeholder = re.search(r"placeholder=\{t\('([^']+)'\)\}", attrs)
            ident = (
                name.group(1)
                if name
                else (
                    label_for(text, ident_attr.group(1))
                    if ident_attr
                    else (placeholder.group(1) if placeholder else "(unnamed)")
                )
            )
            out.append(
                {
                    "field": ident,
                    "label": None,
                    "kind": "text",
                    "fed": None,
                    "file": path.as_posix(),
                    "line": text.count("\n", 0, m.start()) + 1,
                    "route": route_of(path),
                }
            )
    return out


# ---------------------------------------------------------------------------------------------
# THE DECISIONS. One row per FIELD, and every field a screen renders must be here.
#
# ⚠️ A `free text` ROW SAYS WHY. «we decided this one stays typed» is a judgement that goes stale
# and should be re-read, which is `check:known-domain-fields`' own rule and is kept.
#
# ⛔ AND `pick-list` IS A PROMISE ABOUT WORK THAT IS NOT DONE YET. `pick-list ✓` is the done state;
# the difference is what makes this table a worklist rather than a wish.
DECISIONS: dict[str, tuple[str, str]] = {}


def _declare(state: str, note: str, fields: tuple[str, ...]) -> None:
    """Record one decision per field, and REFUSE a second.

    🔴 THIS GUARD EXISTS BECAUSE IT WAS NEEDED WITHIN AN HOUR OF THE TABLE BEING WRITTEN. Row 7b
    declared `prosnBusinessSize` as still-owed in one block and as done in another; `DECISIONS` is
    a dict, so the later writer won silently and the census reported a finished conversion as
    outstanding. ⛔ A decision recorded twice is a decision that can disagree with itself, which is
    the defect this whole table exists to prevent one level up.
    """
    for f in fields:
        if f in DECISIONS:
            raise SystemExit(
                "census: `%s` is declared twice — once as %r and again as %r. One field, one "
                "decision." % (f, DECISIONS[f][0], state)
            )
        DECISIONS[f] = (state, note)


def _free(reason: str, *fields: str) -> None:
    _declare(FREE, reason, fields)


def _pick(note: str, *fields: str) -> None:
    _declare(PICK, note, fields)


def _done(note: str, *fields: str) -> None:
    _declare(DONE, note, fields)


# ══════════════════════════════════════════════════════════════════════════════════════════
# 🔴 MESSAGE 74 ROW 9c — SEVENTEEN FIELDS THIS CENSUS COULD NOT SEE UNTIL THE SCREENS MOVED.
#
# This file reported «263 fields · 0 owed · 0 undecided» and that was true of the population it
# could open. It finds a field by reading `Field label={t('…')}` — and these seventeen were drawn
# as hand-rolled `<label>` + `<input>` pairs on screens that wore no board at all, so putting those
# screens on `ListPage` is what put their fields in front of the gate for the first time.
#
# ⚠️ THE CENSUS AND THE WORKLIST WERE SHORT IN THE SAME WAY, which is message 74's whole premise
# arriving twice in one row: `check:section-5-worklist` could not see thirty-five screens because
# its list was declared, and this census could not see their fields because they were not written
# in the shape it reads. A green gate over a short population, both times.
# ══════════════════════════════════════════════════════════════════════════════════════════

# ── the one that IS a known set, and is owed rather than done ───────────────────────────────
#
# ⛔ `pick-list`, NOT `pick-list ✓`, AND THE DIFFERENCE IS MEASURED. A cross-border transfer's
# destination is a COUNTRY, and the register exists — row 7 generated all 249 of ISO 3166-1 into
# `packages/db/prisma/seed-data/countries.generated.ts`, served at `GET /reference-data/countries`.
#
# ⚠️ BUT THAT ROUTE IS GATED ON `customer.create` / `customer.update`, MEASURED, and this screen's
# reader holds `cross-border-transfer.approve`. So the conversion needs a ROUTE WIDENING under
# decision 170 ruling 1, its narrowness spec under ruling 3, and the admitted role SET pinned by
# name in `route-role-reach.spec.ts` — which is a decision about who may read what, not a styling
# change, and it is NOT smuggled into the commit that moved this screen onto its board.
_pick(
    "the destination COUNTRY — the ISO 3166-1 register already ships (row 7, 249 rows) and is "
    "served at `GET /reference-data/countries`, but that route is gated on `customer.create` / "
    "`customer.update` and this screen's reader holds `cross-border-transfer.approve`, so the "
    "conversion is a route widening (170/1 + 170/3) rather than a swap of one control for another",
    "cbtDestinationLabel",
)

# ── free text, each with the reason this file demands ───────────────────────────────────────
_free(
    "a free description of what is being transferred, written by the person approving it — the "
    "PDPL record exists to capture a judgement in words, and a list of transfers somebody thought "
    "of first is the opposite of that",
    "cbtDescriptionLabel",
    "dpiaSubjectLabel",
    "ropaActivityLabel",
    "ropaPurposeLabel",
)
_free(
    "a reference to a document held outside this system — a contract clause, a decision number, a "
    "file reference — so the set is every reference the office has ever issued",
    "cbtEvidenceRefLabel",
)
_free(
    "a MOMENT, typed into a `datetime-local` control rather than chosen from a vocabulary; the "
    "set of valid values is every instant, and the control already constrains the shape",
    "crmWhenOptional",
)
_free(
    "what the customer actually said — the whole content of a feedback record, and the one field "
    "on that screen no list could contain",
    "fbCommentsLabel",
)
_free(
    "a 1-5 score, bounded by the control's own `min` and `max` rather than by a vocabulary. ⛔ Not "
    "a pick-list: five radio-shaped options for a figure a reader types in one keystroke is more "
    "furniture than the field is worth, and the bound is already enforced by the api",
    "fbScoreLabel",
)
_free(
    "the categories of personal data an activity touches and the parties it reaches — PDPL "
    "art. 10's own wording asks the controller to DESCRIBE these, and every office's processing "
    "is a different shape; a closed list would make the register describe our imagination",
    "ropaDataCategoriesLabel",
    "ropaRecipientsLabel",
)
_free(
    "a retention period in months, typed as a number — the set is every whole number of months, "
    "and the office's own schedule decides it rather than a vocabulary of ours",
    "ropaRetentionMonthsLabel",
)
_free(
    "why a flagged opportunity is not being pursued — a judgement in the broker's own words, "
    "recorded so somebody can read it later. ⛔ A list of reasons here would be the `DeclineReason` "
    "register's shape applied to a decision nobody has codified, and row 7h's register is about an "
    "INSURER declining a quote request, which is a different act by a different party",
    "upsWhyNotPursued",
    "upsdWhyNotPursued",
    "xsWhyNotPursued",
    "xsdWhyNotPursued",
)
# ⚠️ `rpSiteLabelField` IS NOT DECLARED HERE EITHER — same as `rpPriorClaimsField` below: both
# risk-profile fields already carry decisions further down this file, and converting that screen
# to its board changed only the CONTROL they are drawn with, not whether their values are a known
# set. The duplicate-declaration guard caught both within a minute of their being written.
# ⚠️ `rpPriorClaimsField` IS NOT DECLARED HERE. It already carries a decision further down this
# file, and the duplicate-declaration guard caught the second one within a minute of it being
# written — which is the second time that guard has earned its keep, the first being row 7b's own
# `prosnBusinessSize`.


# ══════════════════════════════════════════════════════════════════════════════════════════
# 🔴 WALK 37's CONVERSION MADE SIXTEEN MORE FIELDS VISIBLE — THE SECOND TIME THIS HAS HAPPENED.
#
# Message 74 row 9c recorded seventeen fields this census could not see «because they were
# hand-rolled `<label>`+`<input>` pairs on screens wearing no board». ⟶ Walk 37 gave every
# required control a `name`, because `Form` keys her «{الخانة} مطلوبة.» on it — and a `name` is
# exactly what this census identifies a field BY. So sixteen more arrived, all at once, on the
# commit that converted the forms.
#
# ⚠️ AND NOT ONE OF THEM IS A PICK-LIST, which is worth saying rather than assuming: they are
# passwords, a person's own name, an e-mail address, a free-written reason and two file
# references. ⛔ A census that reported «16 owed» here would be promising a vocabulary for things
# that have none.
# ══════════════════════════════════════════════════════════════════════════════════════════

_free(
    "a password, which is typed by the person it belongs to and is never shown, offered or "
    "stored in a readable form. ⛔ A pick-list of passwords is the one thing this census must "
    "never ask for",
    "newPassword", "confirmPassword", "currentPassword", "password",
    # ⚠️ THE SAME FIELD UNDER A SECOND IDENTITY, and the reason is this census's own rule: a
    # control inside a `Field` is identified by its LABEL KEY, and a bare `<input name=…>` by its
    # name. Walk 22's capture turned the provisioning panel's five hand-drawn stacks into
    # `Field`s, so three of them arrived here under their label keys. ⛔ Not a duplicate decision:
    # the decision is the same and the identity is what moved.
    "usrPasswordMin12CharsWith",
)
_free(
    "an e-mail address — the office types the mailbox it actually uses, and no register of this "
    "product's contains the set of addresses a person may own",
    "email",
    # ⚠️ `usrEmail` is `email` seen through its `Field` — see the password block.
    "usrEmail",
)
_free(
    "a person's own name, which is the thing a register exists to record and no list contains "
    "(the same reading as the twenty name fields declared above)",
    "fullName", "lead-full-name", "ubo-given-name", "ubo-family-name",
    "prospect-company-name",
    # ⚠️ `usrFullName` is `fullName` seen through its `Field` — see the password block above.
    "usrFullName",
    # ⚠️ AND FOUR MORE THAT WALK 37's CONVERSION MADE VISIBLE ON `/insurers/new`: an insurance
    # company's own legal name in each language. ⛔ Not the `Insurer` catalogue either — this is
    # the LOCAL identity path, the one a reader takes precisely because the company is NOT in the
    # master catalogue, so a picker over that catalogue would refuse the only case this path is
    # for.
    "legalName", "legalNameAr",
)
_free(
    "a company's own telephone number and e-mail address — the office types what the company "
    "actually answers on, and no register of this product's holds the set of numbers a company "
    "may own",
    "companyPhone", "companyEmail",
)

_free(
    "a national identity number — an identifier issued to one person, not a value chosen from a "
    "set. ⚠️ Its FORMAT is checked; its contents cannot be offered",
    "ubo-national-id",
)
_free(
    "the office's own mandate text, edited in versions exactly as its consent text is",
    "bodyAr",
)
_free(
    "the last four characters of the customer's own identity number, asked on the page he opens. "
    "Offering them would answer the question that opens the page",
    "digits",
)
_free(
    "why this office is being invited onto the platform, in the provider's own words, read by a "
    "person before the invitation is sent. ⛔ A list of reasons would turn an account of a "
    "decision into a tick box",
    "reason",
)
_free(
    "one asset of a risk survey: its insured value and yearly profit in dinars, its months of "
    "indemnity, its number of vehicles and the office's own words describing it",
    "annualGrossProfit",
    "declaredValue",
    "description",
    "fleetVehicleCount",
    "indemnityPeriodMonths",
)
_free(
    "why a recorded disability is corrected, in the employee's own words, kept in the audit row",
    "correctionReason",
)
_free(
    # 🔴 WALK FINDING S7 — why somebody's second factor is being cleared.
    "why this person's authenticator is being cleared, written by the administrator doing it and "
    "read in the audit trail afterwards. ⛔ A picker would collapse four different causes with "
    "four different follow-ups — a lost phone, a replaced phone, a STOLEN phone, and an app "
    "uninstalled during an office migration — into whichever option is nearest, and the stolen "
    "one is the case where what happens next is not the same at all",
    "usrMfaResetReason",
)
_free(
    "the file's own name and where it is stored — a reference to one document, which is the "
    "opposite of a value drawn from a vocabulary",
    "doc-file-name", "doc-storage-ref",
)
_free(
    "the version of the consent text that was SHOWN to this lead — decision 189 makes every edit "
    "a new immutable version, so the value is the office's own publication history rather than a "
    "register anybody maintains. ⚠️ It is written by the screen, not chosen by the reader",
    "lead-consent-text-version",
)
# ⚠️ `financialStrengthRating` IS NOT DECLARED HERE. Message 74 row 7i made it a PAIR of pickers
# — the agency, then that agency's own scale — and the census sees the one text box left on
# `/insurers/new`, which is the pre-row-7i screen for a LOCAL insurer. It is declared below with
# the rest of the rating work rather than twice.

# ── names, which are never a known set ─────────────────────────────────────────────────────
_free(
    "a person's or a company's own name — the thing a register exists to record, and no list "
    "contains it",
    "empGivenName", "empFatherName", "empGrandfatherName", "empFamilyName",
    "empGivenNameEn", "empFatherNameEn", "empGrandfatherNameEn", "empFamilyNameEn",
    "lineAdminNameAr", "lineAdminNameEn", "iassetColName", "venColName",
    "kbTitleAr", "kbTitleEn", "calHolidayNameArLabel", "calHolidayNameEnLabel",
    "pcLabelLabel", "legalValuesName", "slapCreateName", "incTitleLabel",
)

# ── free prose: a reason, a description, a note ────────────────────────────────────────────
_free(
    "prose somebody writes about THIS case — a closed list would make two different situations "
    "share one sentence, which is the opposite of what a reason is for",
    "calHolidayEndReasonLabel", "calWeekReasonLabel", "empRevealReasonLabel",
    "complaintsActionLabel", "complaintsEscalationReasonLabel", "complaintsIssueLabel",
    "complaintsResolutionLabel", "commMessageLabel", "commSubjectLabel",
    "dsaDescriptionLabel", "dsrRequestTextLabel", "incContainDescLabel",
    "incDescriptionLabel", "incRootCauseAria", "opEventDescriptionLabel",
    "opRiskDescriptionLabel", "srDetailLabel", "tmDetailLabel", "iafFindingLabel",
    "kbBodyArLabel", "kbBodyEn", "pnTextArLabel", "pnTextEnLabel",
    "legalValuesNote", "officeValuesNote", "slapCreateDescription",
    "incDataCategoriesLabel", "legalValuesInstrument", "slapCreateSourceDocument",
    "slapCreateSourceReference", "slapCreateSourceSection", "officeValuesReference",
    "m4ReasonLabel",
)

# ── a search box is not a field ────────────────────────────────────────────────────────────
_free(
    "a SEARCH box, not a stored field — it holds whatever the reader is looking for, and a closed "
    "list would make it impossible to search for anything not already in the data",
    "commonSearch", "customersSearchLabel", "claimsQueueSearchLabel", "policiesSearchLabel",
    "insSearchLabel", "insDirSearchLabel", "empRevealSearchLabel", "search",
)

# ── identifiers, codes and figures ─────────────────────────────────────────────────────────
_free(
    "an identifier or a figure this office types from a document in front of it — not a value set "
    "anybody publishes",
    "docFileName", "docStorageReference", "empNationalId",
    "empAccountEmail", "empTempPassword", "authPasswordLabel", "emailMailboxLabel",
    "emailRedirectLabel", "emailTenantLabel", "pcAccountLabel", "legalValuesCode",
    "legalValuesColArticle", "legalValuesColPage", "legalValuesValue", "officeValuesValue",
    "slapCreateCode", "slapCreateDuration", "bcpRpoHours", "bcpRtoHours",
    "incSubjectsEstimateLabel", "spTargetNewProspects", "opPiCoverageLimitLabel", "opPiDeductibleLabel",
    "leadsStaleSettingLabel", "dpolRenewalWindowLabel", "crateRateAria", "crateVatAria",
)

# ── periods, which are dates in disguise ───────────────────────────────────────────────────
_free(
    "a PERIOD, which `MonthInput`/`DateField` own — `check:native-date-inputs` is that field's "
    "gate, at budget zero, and a second answer here would be a second rule for one control",
    "dashPeriodLabel", "ipPeriodOptionalLabel", "spPeriodOptionalLabel",
    "iafAuditPeriodFieldLabel",
)

# ── the lines, which are ALREADY a pick-list ───────────────────────────────────────────────
_done(
    "the office's own insurance lines, read from `OfficeInsuranceLine` — a `Select` already",
    "dashInsuranceLineLabel", "execInsuranceLine", "crateLineLabel", "slapCreateProcess",
    "slapCreateWorkflowState",
)

_done(
    "the office's own bank reference table, read from the api (`GET /reference-data/banks`, "
    "message 71 item 8)",
    "pcBankNameLabel",
)

# ── THE ELEVEN LISTS ROW 7 NAMES, each with its sub-row ────────────────────────────────────
_done("7a — ISIC Rev.4 sections A-U, shipped before message 74", "prosnSector")
_done(
    "7b — the four size bands, read from `GET /reference-data/business-sizes`, which is gated on "
    "this screen's own two codes (170/1). ⛔ Their THRESHOLDS are not ours: the products "
    "instruction art. 2/ب defers the definition of «المتناهية الصغر» and «الصغيرة» to Central "
    "Bank circular 2513/3/28 of 3/2/2026, which is not in this repository — so each band's "
    "DESCRIPTION carries that sentence and is shown as the option's detail line, and no "
    "headcount is invented. ⚠️ Falls back to free text on an empty register (the `bankName` "
    "call), and the stored value stays the NAME because the column holds free text on existing "
    "rows",
    "prosnBusinessSize",
)
_done(
    "7c — the twelve GOVERNORATES, read from `GET /reference-data/cities`. 🔴 The reason "
    "recorded for leaving this free was «a closed governorate list would drop العبدلي» — and "
    "العبدلي is an AREA of Amman, so the objection was to the wrong LEVEL of a two-level "
    "answer. ⟶ The governorate is picked and `prosnLocationArea` beside it stays typed. ⛔ "
    "Nothing is migrated: rows written before this hold a whole address here",
    "prosnLocation", "regOfficeCity",
)
_free(
    "7c's SECOND LEVEL — the area, quarter or street. ⛔ This is the half that cannot be a "
    "list and is the whole reason the field was free text; only the level above it moved",
    "prosnLocationArea",
)
_free(
    "7c's free-text FALLBACK for the governorate, kept for an empty register — the `bankName` "
    "call, where a closed list over a register nobody populated is a field a reader cannot "
    "fill at all",
    "prospect-location-text",
)
_pick("7e — ISO 4217, the currencies this office actually transacts in", "currencyCode")
_pick("7f — ISO 3166-1 complete, with Arabic names. Jordan alone is not it", "nationality")
_pick("7g — the loss causes a claim is registered under", "claimLossCause")
_pick("7h — why an insurer declined to quote", "rfqRefusalReason")
_done(
    "7i — the AGENCY and then that agency's own scale, read from `GET /reference-data/"
    "rating-scales`. 🔴 And the sharper half: `Insurer.ratingAgencyId` existed, the update DTO "
    "accepted it and NO SCREEN rendered a control for it (measured 2026-12-16) — so every rating "
    "was a bare symbol with "
    "nothing saying whose scale it is, and an «A» from AM Best is its THIRD grade where S&P's is "
    "its SIXTH. ⛔ The grade picker is empty until an agency is chosen",
    "insDetailRatingLabel", "insDetailRatingAgencyLabel",
    # 🔴 `/insurers/new` HELD A FREE TEXT RATING BOX UNTIL WALK 37, and only this census could see
    # it: converting the form gave the control a `name`, which is what a field is identified BY
    # here. `insurer-api.ts` had recorded the gap in its own words — «`ratingAgencyId` is
    # DELIBERATELY still absent … Counted, not built» — and row 7i's picker is what expired that
    # reason. ⛔ Two screens cannot disagree about whether a grade needs its scale.
    "financialStrengthRating",
)
_pick("7j — the legal forms a Jordanian company may take", "legalForm")
_done(
    "7k — owner decision 167 ruling 12, «قائمة جاهزة لكل عامل وملاحظة اختيارية». Each of the six "
    "factors is a reason picked from THAT FACTOR'S OWN list, read from "
    "`GET /recommendations/rationale-reasons`, with an optional note beside it. ⛔ The obligation "
    "to address all six is unchanged — Part 3.3's «never price alone» control — only how each is "
    "answered",
    "recFactorCoverage", "recFactorPrice", "recFactorFinancialStrength",
    "recFactorClaimsService", "recFactorDeductible", "recFactorPolicyConditions",
)
_free(
    "7k's optional NOTE beside each factor's reason (167/12). ⛔ Free by design, and it is also "
    "the fallback: with no list the reason cannot be picked, and a drafting form that takes "
    "nothing at all is worse than one that takes the broker's sentence",
    "recFactorNoteLabel",
)
_free(
    "7l — FREE TEXT, and the earlier decision here («`Insurer` is a register it keeps, so the name "
    "is a lookup») was wrong about WHICH set. \U0001f534 A professional-indemnity policy insures "
    "the BROKER, where `Insurer` is the register of companies the office PLACES BUSINESS WITH — "
    "the two overlap and are not the same, so a picker over that register would refuse the "
    "office's own PI insurer whenever it is not one of its markets. \u26d4 And "
    "`ProfessionalIndemnityPolicy` carries no `insurerId` to resolve against: the column is a "
    "NAME because the company may be anyone",
    "opPiInsurerLabel",
)
_free(
    "7l — FREE TEXT, and the earlier decision here («the licensed roles article 3 names, which is "
    "a closed legal set») was wrong about this field. \U0001f534 Module 0 item (g) MIGRATED the "
    "CBJ capacity OUT of this column into a structured approval of its own, and "
    "`looksLikeCbjApproval` refuses it here by name; what is left is OTHER regulated "
    "certifications, which no instrument enumerates. \u26d4 A closed list here would rebuild the "
    "second home item (g) removed. \u26a0\ufe0f And its PLACEHOLDER suggested «CBJ-licensed "
    "Broker Representative» — verbatim one of the two spellings item (g) migrated out, and the "
    "one the validator refuses on sight",
    "empLicensedRole",
)
_free(
    "the person's own job title, which is the office's to write — distinct from `empLicensedRole`, "
    "the legal capacity beside it",
    "empPosition",
)
_done(
    "7b — the four size bands, read from `GET /reference-data/business-sizes`. ⛔ Their THRESHOLDS "
    "are not ours: the products instruction art. 2/ب defers them to Central Bank circular "
    "2513/3/28, so each band's description says so and no headcount is invented. ⚠️ This id is the "
    "FREE-TEXT FALLBACK the field keeps for an empty register — the `bankName` call, where a closed "
    "list over a register nobody populated is a field a reader cannot fill at all",
    "prospect-business-size-text",
)

_free(
    "the company's own description of what it does — the sector beside it is the classification",
    "prosnActivity",
)


# =============================================================================================
# THE REST OF THE POPULATION, after the `<label htmlFor>` branch surfaced it.
#
# 🔴 THE FIRST CENSUS FOUND NINE PICK-LISTS AND ROW 7 SAYS WHY THAT IS WRONG: «if your census
# finds fewer than 40 pick-list rows, the census is wrong, not the walk». It was the POPULATION
# that was wrong — a bare `<input id="cust-nationality">` named by an adjacent `<label htmlFor>`
# has no `name` and no `placeholder`, and that is the shape the customer wizard, the claim
# notification, the quotation panel and the prospect conversion all use.
# =============================================================================================

# ── THE ELEVEN LISTS, AT THE SITES THAT ACTUALLY RENDER THEM ──────────────────────────────
_done(
    "7f — ISO 3166-1's 249, read from `GET /reference-data/countries` and named in Arabic from "
    "CLDR through Node's own ICU. 🔴 It was TWO LETTERS a reader had to KNOW, over a register "
    "holding ONE row: `Country` carried Jordan and nothing else. ⚠️ The option shows the name "
    "and the code, because the code is the value the column's `^[A-Z]{2}$` CHECK stores",
    "impFieldNationality", "correct-nationality",
)
_free(
    "7f's free-text FALLBACK for a nationality, kept for an empty register — the `bankName` call. "
    "⛔ It keeps `maxLength={2}`, the pattern and the upper-casing, because on this branch it IS "
    "the old box",
    "cust-nationality-text", "correct-nationality-text",
)
_free(
    "7g — the NARRATIVE, which stays free text and stays REQUIRED. It is HIGHLY_CONFIDENTIAL by "
    "classification — `claim.config.ts` records that it «may describe a medical event or name an "
    "injured person», which is why the audit snapshot stores its PRESENCE and never its content. "
    "⛔ No closed list can hold that sentence, and a cause nobody listed goes here",
    "claimCauseOfLossLabel",
)
_done(
    "7h — WHY an insurer declined, read from `GET /reference-data/decline-reasons`. 🔴 The product "
    "recorded the DECLINE and not the reason: `RFQInsurer` carried `status: DECLINED` and no "
    "column for why, so a broker could see that four companies had said no and nothing about "
    "whether they say no to THIS risk, this customer, or everything this quarter",
    "rfqDeclineReasonLabel",
)
_free(
    "7h's optional NOTE beside the reason — decision 167/12's «قائمة جاهزة … وملاحظة اختيارية». "
    "⛔ Free by design: the reason is what a report groups by and this is what a person reads, "
    "which is why the ready list may stay short",
    "rfqDeclineNoteLabel",
)
_done(
    "7g — the reporting CATEGORY beside the narrative, read from `GET /reference-data/loss-causes`. "
    "⚠️ OPTIONAL where the narrative is required, which is the right way round: a required "
    "category would turn a reporting convenience into a reason a loss cannot be notified at all",
    "claimCauseCategoryLabel",
)
_done(
    "7e — ISO 4217, read from `GET /reference-data/currencies`. It was a three-letter box that "
    "upper-cased whatever was typed, so a quote could carry a currency the invoice cannot read "
    "back: the api's `^[A-Za-z]{3}$` accepts «ZZZ» as readily as «JOD». ⚠️ The option shows the "
    "CODE and the name, because the code is the value the api stores",
    "quoteCurrencyLabel",
)
_free(
    "7e's free-text FALLBACK for the currency, kept for an empty register — the `bankName` call. "
    "⛔ It keeps `maxLength={3}` and the upper-casing, because on this branch it IS the old box",
    "quote-currency-text",
)
_done(
    "7l — the office's own insurance lines, picked (MULTIPLE), from `GET /insurance-lines` with "
    "`prospect.create` added to its any-of. It was a free box with examples, so one prospect read "
    "\u00abتأمين مركبات\u00bb and the next \u00abمركبات شامل\u00bb and nothing could count "
    "either. \u26d4 The stored value stays a STRING — `Prospect.productsOfInterest` is prose "
    "today, and joining the chosen names keeps every row already written readable exactly as it is",
    "prosnProductsOfInterest",
)
_free(
    "7l's free-text FALLBACK for the lines, kept for an empty catalogue — the `bankName` call",
    "prospect-products-text",
)

# ── NAMES AND CONTACT DETAILS, which no list contains ─────────────────────────────────────
_free(
    "a person's or a company's own name, or their contact details — the thing a register exists "
    "to record, and no published list contains it",
    "authEmailLabel", "authFullNameLabel", "leadsEmailLabel", "leadsFullNameLabel",
    "leadsPhoneLabel", "prosnCompanyName", "prosnContactPerson", "dpoAssignNameLabel",
    "claimThirdPartyName", "claimThirdPartyContact", "customerFieldContactEmail",
    "customerFieldContactPhone", "customerFieldFamilyName", "customerFieldGivenName",
    "customerWizardFatherNameOptionalLabel", "customerWizardGrandfatherNameOptionalLabel",
    "customerWizardLegalNameLabel", "policyDeliveryRecipientLabel", "correct-email",
    "correct-phone", "correct-address", "customerFieldRegisteredAddress",
    # Module 3 — an owner's address, and the names of a company's senior management.
    "address", "m3OwnerAddress", "m3SeniorManagement",
)

# ── CREDENTIALS ───────────────────────────────────────────────────────────────────────────
_free(
    "a credential the reader chooses or types — the one field in this product whose value must "
    "NOT come from any list",
    "authConfirmPasswordLabel", "authNewPasswordLabel", "secCurrentPasswordLabel",
)

# ── PROSE: a reason, a note, a description, a disclosure ──────────────────────────────────
_free(
    "prose somebody writes about THIS case — a closed list would make two different situations "
    "share one sentence, which is the opposite of what a reason is for",
    "c1ReconNote", "cdNotesLabel", "coiRegDisclosureLabel", "commonReasonLabel",
    "commonTransferReasonLabel", "correct-reason", "correct-identifiers-reason", "crmWhatHappened",
    "dpoAssignReasonLabel", "dutyModeReasonLabel", "endorsementCancellationReasonLabel",
    "iafRemediationActionLabel", "nadReviewReasonLabel", "opClaimsHistoryLabel",
    "opMitigationActionLabel", "quoteNegotiationNotesLabel", "rec-coi", "rec-rationale",
    "retrieve-note", "reveal-reason", "rfqCommBodyLabel", "rfqCommSubjectLabel",
    "m7InvCancelReason", "smCaseEscalateReason", "smCaseNotePlaceholder", "srOutcomeNoteLabel",
    "dsrTextPlaceholder", "nanPriorClaims", "rpPriorClaimsField", "rpAssetDescription",
)

# ── A POLICY'S AGREED TERMS, which are the CONTRACT's own words ───────────────────────────
_free(
    "a term of THIS contract, copied from the policy the insurer issued. ⚠️ Recorded for module 6 "
    "rather than picked: decision 175 puts the sums insured, the perils and the extensions on the "
    "QUOTE so policy checking can compare them, and «الأخطار والتوسعات قوائم» is that module's "
    "own note — a list invented here would be a second vocabulary for the same terms",
    "policyExtensionsLabel", "policyLimitsLabel", "policyNamedPerilsLabel",
    "policySumsInsuredLabel", "quoteConditionsLabel", "quoteDeductibleLabel",
    "quoteExclusionsLabel", "quoteLiabilityLimitLabel",
)

# ── IDENTIFIERS, REFERENCES AND FIGURES ───────────────────────────────────────────────────
_free(
    "an identifier, a reference or a figure this office types from a document in front of it — "
    "not a value set anybody publishes",
    "cdEvidenceRefLabel", "claimEstimatedLossLabel", "correct-dsr", "correct-identifiers-dsr",
    "cycle-label", "dsrRetentionRefPlaceholder", "endorsementPremiumUnsigned",
    "customerFieldNationalId", "customerWizardFileNameLabel", "customerWizardRegistrationNumberLabel",
    "customerWizardStorageRefLabel", "customerWizardTaxRegLabel",
    "ownerId", "policy-search", "policyDocFileNamePlaceholder", "policyDocStorageRefPlaceholder",
    "policyIssuedPremiumLabel", "policyPolicyNumberLabel", "prosnExpectedPremium",
    "quoteCommissionRateLabel", "quotePremiumLabel", "rec-threshold", "retrieve-records",
    "rpAnnualGrossProfit", "rpDeclaredValue", "dashPeriodLabelPlaceholder", "quoteBiPeriodLabel",
    # Module 3 — identity numbers copied from the document in front of the employee.
    "correct-passport-number", "customerFieldRegistrationNumber", "nationalId", "passportNumber",
)

# ── PLACES AND DESCRIPTIONS THE OFFICE WRITES ─────────────────────────────────────────────
_free(
    "a place or a description this office writes about one record. ⚠️ `claimLocationLabel` is "
    "where a loss happened — an address, not a city: 7c picks the GOVERNORATE on the fields that "
    "ask for one, and an address field that forced a governorate would lose the rest of it",
    "claimLocationLabel", "nanNewProfileSite", "rpSiteLabelField",
    "customerFieldNatureOfBusiness", "retrieve-category",
)


# ── MESSAGE 75 ROW 2 — TRANSCRIBING AN INSURER'S OWN PAPER FORM ────────────────────────────
_free(
    "the office is transcribing a form THIS company prints, and every insurer words its own "
    "differently — which is the whole reason a form is mapped per company rather than once for "
    "the platform (owner decision 204 ruling 2). ⛔ A closed list of field names would be a list "
    "of what WE think an insurer's form says, against an administrator whose job is to record "
    "what it DOES say. ⚠️ `insFormsColKey` is free for a DIFFERENT reason worth keeping "
    "separate: it is not transcribed at all, it is the handle a later submission is written "
    "against, minted here because nothing else in the system knows this form exists yet. ⚠️ And "
    "`insFormsSourceRefLabel` is free because the API's own DTO says so — «a reference an "
    "administrator types, not a resolvable id: this system has no object storage» — so a picker "
    "would have nothing to pick from; it is the first field that should become one the day "
    "object storage lands. 🔴 AND `insFormsColKey` IS GONE FROM THIS LIST AS A FIELD AT "
    "ALL (walk finding A9, 2026-12-22): the panel no longer asks an office administrator for a "
    "programmer's key — it is DERIVED from the field's name at save. What replaced it is "
    "`insFormsColLabelEn`, the OPTIONAL English half of the same transcription, free for exactly "
    "the reason `insFormsColLabel` is: it is what this insurer's own paper says, and a closed "
    "list would be a list of what WE think it says. ⚠️ AND `insFormsOptionsLabel` "
    "(module 5's last part, owner decision 215, 2026-12-24) is the CHOICES of one «قائمة "
    "اختيار» field — the words printed beside this insurer's own checkboxes, proposed from "
    "its Word file and corrected by the reviewer. It is the one box in the product where a "
    "pick-list's values are WRITTEN, so it cannot itself be a pick-list",
    "insFormsColLabel", "insFormsColLabelEn", "insFormsSourceRefLabel",
    "insFormsOptionsLabel",
)

# ══════════════════════════════════════════════════════════════════════════════════════════
# 🔴 WALK PATTERN ن٧, 22 DECEMBER — THE DATE BOX BECAME VISIBLE TO THIS CENSUS BY BEING BUILT.
#
# `DateBox` draws the product's own text input now, with the owner's «سنة-شهر-يوم» as a real
# `placeholder` — and a `placeholder={t(…)}` is one of the shapes this census identifies a field
# by, so `dashDatePlaceholder` arrived as a new, undecided row the moment the control shipped.
#
# ⚠️ IT IS NOT A FIELD AT ALL, which is why it is declared rather than counted. It is ONE
# primitive's placeholder, shared by every date in the product; the census's question — «are this
# field's values a known set that should become a pick-list?» — has no meaning for it. ⛔ And the
# answer could not be «pick-list» in any case: a date's values are every date.
# ══════════════════════════════════════════════════════════════════════════════════════════
_free(
    "not a field — the ONE date primitive's placeholder, shared by every date control in the "
    "product. ⛔ A date is not a closed set and never becomes a pick-list: `DateBox` already "
    "offers the browser's own calendar behind a button, which is the picker a date has. ⚠️ It "
    "appears here only because walk pattern ن٧ replaced `<input type=\"date\">` with the "
    "product's own box, and a real `placeholder` is one of the shapes this census reads a field "
    "by — the same way message 74 row 9c's seventeen fields became visible by being converted.",
    "dashDatePlaceholder",
)

# ══════════════════════════════════════════════════════════════════════════════════════════
# MODULE 6, 2026-12-24 — eleven typed boxes, each decided. The fields of this module whose values
# ARE a known set were built as pick-lists from the start and so never arrive here undecided: the
# consent channel, the confirmation method, the company's answer, and the perils, extensions and
# sum-insured kinds of a quotation (decision 175), which are lists per line of insurance.
# ══════════════════════════════════════════════════════════════════════════════════════════
_free(
    "a reference the INSURANCE COMPANY assigns to its own paper — the application's number, the "
    "cover note's number. No register of them exists outside the company, and decision 219 says "
    "of the neighbouring product reference that the instrument is still a draft and no format "
    "rule is applied.",
    "m6AppReference",
    "m6CnNumber",
)
_free(
    "a note in the employee's own words about what the company said. Free by nature.",
    "m6AppRespNote",
    "m6ConfirmNote",
)
_free(
    "the NAME of the person at the insurance company who confirmed the quotation still stands "
    "(decision 218 ruling 4: who, when, how). The office keeps no register of every insurer's "
    "staff; the insurer file's contacts are the people the office writes to, and the one who "
    "answers a telephone need not be among them.",
    "m6ConfirmWho",
)
_free(
    "a money amount in dinars — the office's own split of its ONE recorded paid-up capital "
    "between general and life (v5 field 45). ⛔ Never a list and never pre-filled: the brief's "
    "own words are «never guess the split».",
    "m6CapGeneral",
    "m6CapLife",
)
_free(
    "an instant, by hour and minute — when a cover note starts and ends (module 6 item 14). "
    "Every instant is a possible value; the browser's own date-and-time control is the picker.",
    "m6CnStarts",
    "m6CnEnds",
)
_free(
    "not a typed value at all — the file chooser for the stamped cover note. It reaches this "
    "census because it is an input inside a `Field`.",
    "m6CnFile",
)
_free(
    "a whole number of days the OFFICE decides — how long a quotation stands when the company "
    "gave no date (decision 218 ruling 4). Any number from 1 to 365; empty means the office has "
    "stated none, and then nothing is assumed.",
    "m6OvdLabel",
)
_free(
    "the employee's own reason for correcting a mistyped receipt date or withdrawing a mistyped "
    "company answer (module 19 part 0 item 5). At least ten characters; free by nature — it is "
    "what explains the difference between two rows.",
    "m19AppReason",
)
_free(
    "a whole number of hours the OFFICE decides — how long before a cover note's end it is "
    "alerted (decision 221 ruling 2). Any number from 1 to 720; the default is 48.",
    "m19SetHours",
)
_free(
    "a legal hold's own scope and reason, in the words of the person who places it — which case, "
    "which investigation. ⚠️ They were raw boxes until module 3 made them `Field`s, which is when "
    "this census first saw them; what a hold is ABOUT (a category, a person) is chosen by name.",
    "rdScopeAria",
    "rdReasonAria",
)
_free(
    "the office's own written reason for unlinking an insurer record from a registered company "
    "(module 19 part 1, what was left). At least ten characters; free by nature — it is kept in "
    "the audit row beside the act and no list of reasons exists.",
    "insUnlinkReasonLabel",
)
# MODULE 19 PART 1 — the insurer's portal. Every one is prose or a company's own identifier.
_free(
    "a written REASON, at least ten characters, free by nature: why a company declines a request, "
    "returns a price to its preparer, amends a quotation the customer already chose, or refuses an insurance application (a written refusal is "
    "what the law asks for). No list can hold a reason.",
    "m19CoDeclineReason",
    "m19CoPrReturnReason",
    "m19CoApRefuseReason",
    "amendmentReason",
)
_free(
    "what a company ASKS the office for and what it says about it: the name of a missing box or "
    "document that is NOT on the company's form (the form's own boxes are ticked from a list "
    "beside it), and a note on the question. The office's answer note is the same kind.",
    "m19CoAskLabel",
    "m19CoAskNote",
    "m19OfAnswerNote",
)
_free(
    "a company's INTERNAL note on a request — never sent to the office; prose by nature.",
    "m19CoHiNoteField",
)
_free(
    "the company's OWN quotation number, and the office's own reference on the application it "
    "sends: identifiers minted by whoever types them, with no format this system knows "
    "(the same ruling as decision 219's product reference number).",
    "quotationNumber",
    "m19OfApplicationReference",
)
_free(
    "a quotation's exclusions and conditions as the COMPANY words them — the same two free-text "
    "boxes module 6's own quotation form carries; the perils, extensions and sums insured beside "
    "them ARE pick-lists (decision 175).",
    "exclusions",
    "conditions",
)

# MODULE 10 — CLAIMS IN THE LIGHT FORM, 2026-12-25. The claim's KNOWN sets (the company's
# decision, the channel the customer was told by, the line of insurance, the employee) were built
# as pick-lists from the start; what arrives here is what a person types.
_free(
    "the amount the COMPANY approved, in dinars to three places — a figure copied off the "
    "company's own paper; no list can hold it.",
    "m10ApprovedAmount",
)
_free(
    "the date AND TIME the customer was told (a `datetime-local` box, which this census reads as "
    "text); the stamp of decision 43's «يُختم تبليغ العميل بوقته».",
    "m10ToldAt",
)
_free(
    "the NAME of a paper the office requires for a line of insurance — the office writes its own "
    "list (module 10 item 11), so the title is the office's words.",
    "m10PaperTitle",
)
_free(
    "why a claim passes to another employee — a written reason of ten characters, prose by nature "
    "(decision 223/3).",
    "m10ReassignReason",
)
_free(
    "after how many working days a company that has not answered a request for quotes is chased — "
    "a number the employee may type for this request; empty takes the company's own figure from "
    "its agreement (decision 211).",
    "followUpThresholdDays",
)
_free(
    "the office's own number of days after which a claim reads «راكد» (decision 188) — a number "
    "box; no figure is offered because the office owns it.",
    "m10StaleLabel",
)
_free(
    "a FILE picker on the claim record (the company's paper, or a paper for the claim); the "
    "browser's own control, named `file` on the wire, and it holds no typed value at all.",
    "file",
)


# ══════════════════════════════════════════════════════════════════════════════════════════
# 🔴 WALK 2 ROW 14 — TWENTY-EIGHT FIELDS THIS CENSUS COULD NOT SEE UNTIL THE BUTTONS WERE FIXED.
#
# ⚠️ THE THIRD TIME THIS HAS HAPPENED, AND THE CAUSE IS THE SAME EACH TIME. A field is identified
# here by its `name` (or by `Field label={t('…')}`), and row 14's repair gives a `name` to every
# control whose emptiness used to be tested in a BUTTON'S `disabled` — because `name` is what
# `Form` keys «{الخانة} مطلوبة.» on. ⟶ Fixing the refusals made the fields countable. Message 74
# row 9c (seventeen fields) and message 75 item 5 (sixteen) are the same mechanism.
#
# ⛔ NOT ONE OF THEM IS A PICK-LIST, and that is the finding rather than an omission: a money
# figure, a free sentence a person writes, a reference number from another system, and a file
# name are all open sets. The census's job here is to RECORD that, with the reason, so the next
# reader does not re-ask.

_free(
    "a MONEY figure the person types, in the system's one currency. ⛔ Never a closed set — a "
    "premium, an instalment, a sum insured and a threshold are amounts, and the only thing a "
    "pick-list could offer is a guess at a round number. ⚠️ Each of these became visible when "
    "walk 2 row 14 moved its emptiness check out of a button's `disabled` and onto the box as "
    "`required`, which is also what gave it a `name`.",
    "amount",
    "approvedAmount",
    "deductible",
    "estimatedLoss",
    "premium",
    "premiumAmount",
    "targetPremiumThreshold",
)

_free(
    "a REFERENCE issued by somebody else's system — a bank's payment reference, an insurer's "
    "claim number, a regulator's decision number, a storage locator, the evidence a submission "
    "happened. ⛔ A pick-list would need this office to hold the other party's register, which it "
    "does not and must not: the value's authority is that it was copied from the document it "
    "appears on.",
    "decisionRef",
    "evidenceOfSubmissionRef",
    "evidenceRef",
    "insurerRef",
    "reference",
    "storageRef",
)

_free(
    "a SENTENCE a person writes about this record and no other — why a case was escalated, why a "
    "KYC file was rejected, what will be done about a finding or a risk, why no retention floor "
    "applies, what a conflict of interest consists of, and the body of a message to an insurer. "
    "⛔ Each is the reason FOR THIS ONE, which is the opposite of a value from a list; several "
    "carry a minimum length precisely because a word from a menu would not be an answer.",
    "body",
    "disclosureText",
    "escalateReason",
    "mitigationAction",
    "noFloorReason",
    "rejectReason",
    "remediationAction",
)

_free(
    "a PERSON'S OR A FILE'S OWN NAME, typed. The adjuster an insurer appointed, the person a "
    "policy was handed to, and the name of an attached document. ⚠️ `adjusterName` is NOT the "
    "office's own staff list — the adjuster is the insurer's appointee and this office holds no "
    "register of them, which is exactly why it is typed.",
    "adjusterName",
    "fileName",
    "recipient",
)

_free(
    "an ORGANISATION UNIT'S name, in each language. ⛔ The office invents its own structure — that "
    "is what the screen is for — so there is no list to choose from. ⚠️ Both halves appear here "
    "because walk 2 row 51 corrected which of the two is mandatory (decision 151/3: the Arabic), "
    "and giving the panel its refusal is what gave both boxes a `name`.",
    "orgUnitNameAr",
    "orgUnitNameEn",
)

_free(
    "a FREE DESCRIPTION of history the broker summarises for a professional-indemnity renewal, "
    "and the CAUSE OF LOSS as the client described it. ⚠️ `causeOfLoss` is the one on this list "
    "with a real case for a pick-list one day — a loss cause is a classifiable thing — ⛔ and it "
    "is NOT invented here: the classification an insurer uses is the insurer's, and decision "
    "191 leaves that word to the owner. Recorded as a question rather than answered.",
    "causeOfLoss",
    "claimsHistory",
)

_free(
    "a NOTE a reviewer adds to one record — a screening case's working note and a disposal "
    "batch's. ⚠️ The two share a `name` because they are the same KIND of thing, and the "
    "census counts by name: one decision covers both, which is correct here and is why the "
    "duplicate-declaration guard did not fire. ⛔ Never a list: a note that could be chosen "
    "from a menu is a status, and both screens already have one of those.",
    "note",
)

# MODULE 13 PART 1 — customers moving between brokers, co-brokerage, the wind-down, 2026-12-27.
# The KNOWN sets here (the customer, the company, the lines, the company's answer, who follows a
# contract) were built as pick-lists from the start; what arrives is what a person types.
_free(
    "a written NOTE or REASON, free by nature: what the company answered about an arrival, why a "
    "customer left, why a co-brokerage condition is missing (at least ten characters), and a note "
    "on a wind-down arrangement. No list can hold a reason.",
    "m13CompanyAnswerNote",
    "m13DepartureNote",
    "m13CondWhyMissing",
    "m13WdNote",
)
_free(
    "what a co-brokerage CASE is about and each broker's duties in it, as the two offices word "
    "them — prose by nature.",
    "m13CoSubject",
    "m13Duties",
)
_free(
    "ANOTHER broker's name and licence number, typed off his own licence. ⛔ Not a pick-list: no "
    "data moves between two offices inside the system (owner decision 224/1), so the other "
    "broker is never chosen from a list of offices — and the register of licensed brokers is the "
    "Central Bank's, which this system does not hold.",
    "m13OtherBrokerName",
    "m13LicenceNumber",
)
_free(
    "the number of a policy issued through ANOTHER broker — an identifier minted by the company, "
    "with no format this system knows (the same ruling as decision 219's product reference).",
    "m13PolicyNumberElsewhere",
)
_free(
    "the two halves of a co-brokerage split, a percentage each as the agreement states it; "
    "stored and computed by nothing until part 2.",
    "m13OurShare",
    "m13TheirShare",
)

# MODULE 15 PART 3 — THE NOTIFICATION OFFICER, THE YEARLY ASSESSMENT, THE SUSPICION REGISTER.
_free(
    "the name of the person or body that approved the yearly risk assessment, and of the person "
    "who sent the notice to the Unit — a name as the paper states it; the approver need not be a "
    "user of this system, so it is not a pick-list of employees.",
    "m15pApprovedByName",
    "m15pSrNoticeBy",
)
_free(
    "a search box: what the reader types to find a customer by name on the three broker-relations "
    "lists; the server matches it, and nothing typed there is stored.",
    "m13SearchByCustomer",
)
_free(
    "a number the office chooses: the oldest a sanctions list may be before the screening result "
    "says so (decision 224/3) — days for the automatic lists, months for the national one. The "
    "bounds are the api's; the value is the office's own.",
    "m15AgeDaysAutomatic",
    "m15AgeMonthsNational",
)
_free(
    "a written reason in the writer's own words: why a customer is not screened, why an imported "
    "list is rejected, why a risk rating was reviewed. Each is the declaration reason, ten "
    "characters at least, and a list of reasons would be this office's reasons invented for it.",
    "m15CovReasonLabel",
    "m15NatRejectReason",
    "m15RiskReason",
)
_free(
    "the public position the customer names in his own answer (decision 224/2): the instructions "
    "define the CLASS of position (art. 2) and list no positions, in Jordan or abroad.",
    "m15PepPosition",
)
_free(
    "who or what a suspicion report is about when it is not a customer on file — a name the "
    "employee heard or read, which by definition this system does not hold.",
    "m15pRnSubjectName",
)
_free(
    "prose in the writer's own words: what the employee saw, and the officer's reason for filing "
    "a report without notifying the Unit (art. 15 asks for the reason, not for a category).",
    "m15pRnDescription",
    "m15pSrReason",
)
_free(
    "the day and time the Unit was notified — a moment, entered as one; no list of values.",
    "m15pSrNoticeAt",
)

# MODULE 7 — INSTALMENTS AND RECEIPTS (5 fields, none a list).
_free(
    "a figure copied from the bank's own advice of this one payment: the amount of an instalment, "
    "the payment's reference, and the day's exchange rate. A closed set of any of them would be "
    "this product inventing the figure.",
    "financeInstalmentAmountLabel",
    "financePaymentReferenceLabel",
    "m7PayRate",
)
# MODULE 9 — COMMISSION AND A CUSTOMER'S FEE (4 fields, none a list).
_free(
    "a figure or a number copied from the paper in the employee's hand: what the insurer's transfer "
    "says, the fee agreed with the customer, the amount of a manual override, and the insurer's own "
    "tax number. A closed set of any of them would be this product inventing it.",
    "c1CurAmount", "m14sRequiredCapital", "m9cReceiveAmount", "m9cFeeAmount", "polCommOverrideAmount", "m9cTaxNumber",
)
# MODULE 13 PART 2 — A PARTNER'S TAX NUMBER (1 field, not a list).
_free(
    "another broker's own tax number, copied from his invoice. The tax department gives it: a closed "
    "set would be this product inventing it.",
    "m13sTaxNumber",
)
# MODULE 8 — THE TRANSFER TO AN INSURER (1 field, not a list).
_free(
    "the bank's own reference of a transfer to an insurer, copied from the bank's advice (owner "
    "decision 241/3). It is the bank's numbering: a closed set would be this product inventing it.",
    "m8RemReference",
)
# MODULE 17 — WHAT REACHED THE INSURER OF A TRANSFER (1 field, not a list).
_free(
    "the amount an insurance company found in its own bank account (owner decision 247/2): a figure "
    "copied from its bank's statement, which no list could hold.",
    "m17TrArrivedAmount",
)
# MODULE 17 — THE NOTICE A COMPANY SENDS (1 field, not a list).
_free(
    "the number of the endorsement at the insurance company, where it has given it one already: its "
    "own numbering, copied from its paper.",
    "m17CnNumber",
)
# MODULE 8 — THE OTHER MONEY FORMS (4 fields, none a list).
_free(
    "a figure or a number copied from the paper in the employee's hand: the amount on a cheque, on a "
    "payment or on the insurer's credit, the bank's own reference, and the share of a beneficiary as "
    "the customer gave it. A closed set of any of them would be this product inventing it.",
    "m7InsColAmount", "m9mDirectAmount",
    "m8MeansReference", "rcRenewalReferenceLabel",
    "m7PartyShare",
)
_free(
    "who stands on the other side of a payment, as the means asks: the name on a cheque or a card, "
    "the employer who deducted, the company that financed. People and firms the office does not list.",
    "meansParty",
)
_free(
    "the written reason of a declared act (owner decision 126), in the words of whoever declares it.",
    "declarationReason",
)
_free(
    "who published the exchange rate of that day, as the bank's paper names it. Asked of the owner "
    "as a question: no list of sources is held.",
    "m7PayRateSource",
)
_free(
    "the written reason for paying compulsory motor insurance in parts, in the writer's own words.",
    "splitReason",
)
# MODULE 12 — COMPLAINTS, TRAINING AND WHAT THE CENTRAL BANK IS GIVEN (26 fields, none a list).
_free(
    "a written reason in the writer's own words: why a customer request moves to another "
    "employee, why a course is withdrawn, why the office deals with few insurers, why a company "
    "has no recorded owner, why an operation goes on over a screening warning, why a KYC file is "
    "held or rejected. Each is the declaration reason; a list of reasons would be this office's "
    "reasons invented for it.",
    "m12SrReason",
    "m12bTrWithdrawReason",
    "m12cReasonLabel",
    "m12lNoOwnerReasonLabel",
    "m12lOpWarnReasonLabel",
    "kycHoldReasonLabel",
    "kycQueueRejectReasonPlaceholder",
)

# MODULE 11 — THE OFFICIAL IMPACT ASSESSMENT AND THE NOTICES OF A BREACH (9 fields, none a list; the
# closed lists of the form are lists on the screen already).
_free(
    "a moment, entered as one: when the incident was discovered and when each notice was given.",
    "m11dDiscoveredAtLabel",
    "m11dNoticeGivenAt",
)
_free(
    "what the writer himself says: why serious harm is or is not likely, what a notice said and how "
    "it was given (the source names no channel), and the notes and the officer's recommendation on "
    "the official form, which prints a line and no list.",
    "m11dHarmReason",
    "m11dNoticeChannel",
    "m11dNoticeText",
    "notes",
    "summary",
)
_free(
    "the subject of an impact assessment, and the job a signer writes beside his name: his listed "
    "title is offered in the box, and an outside officer has none here.",
    "m11dDpiaSubject",
    "m11dDpiaSignJob",
)

_free(
    "the serial number of ONE customer, typed to find him in the audit log. A search box and not a "
    "known set: a list of every customer's number is the customer register itself",
    "m11aCustomerNumberFilter",
)

_free(
    "after how many days another person may approve in an absent approver's place (owner decision 253/3): a number the "
    "office chooses, between the two the api names.",
    "c2ChDays",
)

_free(
    "what a letter to an insurance company is called and what it says, offered ready and the "
    "employee's to change.",
    "c2MailSubject",
    "c2MailBody",
)

_free(
    "who founded or runs the entity, and what an entity that is neither a company, a government body "
    "nor a non-profit is: people's names and a sentence only the employee can write.",
    "seniorManagementNames",
    "entityDescription",
)

_free(
    "a search over the blocked customer files (module 11 item 4): a name or a customer's number, to "
    "find a file. It offers no list because the names of blocked files are not offered anywhere.",
    "m11BlockedSearch",
)

# MODULE 18 — RENEWAL, AND WHAT WAS LEFT FROM MODULE 11 (5 fields, none a list).
_free(
    "what the insurer wrote under exclusions in its offer, as it wrote it. The policy's own box for "
    "exclusions is a text for the same reason: no list of them exists.",
    "m18kFieldExclusions",
)
_free(
    "a reason or a note in the writer's own words: why a renewal is made without new quotations "
    "(art. 15/d asks for the office's reason), and what he adds to a list-chosen outcome.",
    "m18kFieldNotRemarketed",
    "m18kFieldOutcomeNote",
)
_free(
    "how many days before a policy ends the office starts, between one and 365. A count is not a "
    "vocabulary.",
    "m18wWinDaysLabel",
)
_free(
    "the job of an officer from outside the office, copied off the paper he signed. He is not an "
    "employee, so none of the office's titles is his.",
    "m18bDpiaOfficerPaperJob",
)

# MODULE 19 PART 2 — THE COMPANY ISSUES, AND WHAT WAS LEFT FROM MODULE 18.
_free(
    "a written REASON, at least ten characters, free by nature: why a price is paid in parts, why a "
    "change is refused, why a recorded amount or statement is withdrawn, why the office sends a "
    "policy back, and what a corrected version puts right. No list can hold a reason.",
    "m19CiCorrectionNote",
    "m19CiRefusalReason",
    "m19CiSplitReason",
    "m19CiWithdrawReason",
    "m19OiReturnReason",
    "m19OiSplitReason",
    "m18kWithdrawReason",
)
_free(
    "a number the COMPANY mints: its policy, its endorsement, and the reference of a payment as its "
    "own books write it. No format this system knows (decision 219's product reference is the same).",
    "m19CiPolicyNumber",
    "m19CiEndorsementNumber",
    "m19CiReference",
)
_free(
    "the name of a limit as the policy words it («per accident»), beside its amount. The kinds of "
    "sums insured, the perils and the extensions ARE lists on the same form; a limit has none, and "
    "module 7's own schedule takes it as text for the same reason.",
    "m19CiLimitName",
    "m18kNewLimitName",
)
_free(
    "an amount or a percentage a person types: what a limit is worth, and a beneficiary's share. A "
    "figure is not a vocabulary.",
    "m18kNewAmount",
    "m19CiShare",
)
_free(
    "the company's own address, telephone and web address on the card its offices read, as it "
    "writes them.",
    "m19CiCardAddress",
    "m19CiCardPhone",
    "m19CiCardWebsite",
)
_free(
    "a search over the statements and the messages already on the page, by the customer's name or "
    "number: it narrows a list and stores nothing.",
    "m17StSearch",
)
_free(
    "a search over the policies the company itself issued: a number or a customer's name, to find "
    "one row of a list already on the page.",
    "m19CiSearch",
)
_free(
    "a name typed to find one row of a choice list the provider keeps: it narrows a list already on "
    "the page and stores nothing.",
    "c2RefSearch",
)
_free(
    "the letter to the customer about the end of his policy (decision 243): ready when it opens, and "
    "the employee reads and edits it before it is sent.",
    "m18kSendBody",
)

# MODULE 16 — A VACANT POST AND THE DATA-PROTECTION OFFICER (3 fields, none a list).
_free(
    "the declaration's reason: why the office goes on with an act while a post is vacant, in the "
    "words of whoever declares it (decision 126). A list would write the declaration for him.",
    "m16oWinReason",
)
_free(
    "what proves that a condition of the data-protection officer is met — a certificate, a "
    "decision, an identity card. The law names five conditions and no list of proofs.",
    "evidence",
)
_free(
    "how many days the Central Bank extended the term by: a number read off its approval, bounded "
    "by the register's longest extension. A count is not a vocabulary.",
    "days",
)
_free(
    "the complainant when he is not the customer — his name, what he is to the customer, and how "
    "to reach him, as he gave them. He is by definition not a person this system holds, and the "
    "relation is whatever he says it is.",
    "m12ComplainantName",
    "m12ComplainantRelation",
    "m12ComplainantContact",
)
_free(
    "the reference number printed on a paper — the letter a complaint went up a level with, a "
    "letter to or from the Central Bank. It is the sender's own numbering.",
    "m12LevelMoveRefLabel",
    "m12bRcReference",
)
_free(
    "prose in the writer's own words: a note on a complaint's move, a letter's subject and its "
    "summary, a course's content, what an insurer did, a note on what was sent.",
    "m12LevelMoveNote",
    "m12bRcSubject",
    "m12bRcSummary",
    "m12bTrContent",
    "m12cEvent",
    "m12cNote",
)
_free(
    "the office's own complaints contact (art. 15/س asks the office to tell the customer whom to "
    "reach): a name or a department, a phone, an e-mail and an address, each as the office "
    "publishes it.",
    "m12MechContactName",
    "m12MechContactPhone",
    "m12MechContactEmail",
    "m12MechContactAddress",
)
_free(
    "a job title an office writes before it has made its own list (module 16 item 1). Once the list "
    "exists the box IS a pick-list, `m16eTitleField`, and this one is not drawn.",
    "position",
)
_free(
    "the Central Bank's complaints contact as the provider reads it from the Bank's own publication, "
    "and where it was read (owner decision 236, M12/4): no paper this repository holds states it.",
    "m12lCbContactText",
    "m12lCbContactSource",
)
_free(
    "a course's title and who gave it. RECORDED AS A QUESTION rather than settled: no instrument "
    "this repository holds lists approved courses or approved providers, so there is nothing to "
    "pick from; the day the Central Bank publishes such a list this becomes a pick-list.",
    "m12bTrTitle",
    "m12bTrProvider",
)
_free(
    "a number the office enters: a course's hours as its certificate states them, and the "
    "office's own concentration percentage (art. 15/م names no figure; the screen says the "
    "percentage is the office's).",
    "m12bTrHoursField",
    "m12cThresholdLabel",
)

_free(
    "module 7 item 9: what the insurer's own contract says, copied from it. Its address, what it "
    "covers, the nature of the risks and the time cover begins are the contract's words; the "
    "period for reporting a loss is a number, with its unit chosen from a list beside it.",
    "m7ContentInsurerAddress",
    "m7ContentOther",
    "m7ContentPeriod",
    "m7ContentRisks",
    "m7ContentSubject",
    "m7ContentTime",
)
_free(
    "module 7 item 16: an old debt as the office's own books hold it: how much, its number there, "
    "and where it comes from.",
    "m7ObAmount",
    "m7ObOldRef",
    "m7ObReason",
)

_free(
    "module 7 item 5: what the insurer's own invoice adds to the premium, and why a compulsory motor "
    "policy is paid in parts; the number of parts is chosen from a list.",
    "financeFeesAmountLabel",
    "financeTaxAmountLabel",
    "m7InsSplitReason",
)

_free(
    "who a customer is, as his own identity card or commercial register says it: his four names, "
    "the company's number, address, business and tax number, and the e-mail he gives.",
    "givenName",
    "fatherName",
    "grandfatherName",
    "familyName",
    "registrationNumber",
    "registeredAddress",
    "natureOfBusiness",
    "taxRegistrationNumber",
    "contactEmail",
)


def rows() -> list[dict]:
    """One row per FIELD, carrying every site it appears at."""
    by_field: dict[str, list[dict]] = {}
    for site in sites():
        by_field.setdefault(site["field"], []).append(site)
    out = []
    for field, found in sorted(by_field.items()):
        decision, reason = DECISIONS.get(field, ("", ""))
        if not decision and all(
            f.get("kind") in ("select", "picklist") for f in found
        ):
            """
            ⚠️ A SELECT IS ALREADY A PICK-LIST, so it does not need a declaration to say so — what
            it needs is to be COUNTED, which is the half the first census missed. ⛔ The one thing
            still worth declaring about one is where its options come from, and that is measured
            rather than declared: `literal` means a list frozen in a release.
            """
            literal = any(f.get("fed") == "literal" for f in found)
            if any(f.get("kind") == "picklist" for f in found):
                literal = False
            decision = DONE
            reason = (
                "already a pick-list — ⚠️ its options are LITERAL, so the list is frozen in a "
                "release rather than maintained as reference data (row 7 sub-point 2)"
                if literal
                else "already a pick-list, fed from data"
            )
        out.append(
            {
                "field": field,
                "decision": decision,
                "reason": reason,
                "sites": found,
                "routes": sorted({s["route"] for s in found}),
            }
        )
    return out


def undecided(all_rows: list[dict]) -> list[dict]:
    """Fields a screen renders and nobody has decided about."""
    return [r for r in all_rows if not r["decision"] and r["field"] != "(unnamed)"]


def markdown(all_rows: list[dict]) -> str:
    counts = {PICK: 0, FREE: 0, DONE: 0}
    for r in all_rows:
        if r["decision"] in counts:
            counts[r["decision"]] += 1
    lines = [
        "# Module B — the field census",
        "",
        "**GENERATED. Do not hand-edit** — run `npm run census:module-b` after changing a screen.",
        "",
        "Message 74 row 7, and decision 195 ruling 5: *«every free-text field whose value is known",
        "becomes a searchable pick-list»*. The population here is read off the SCREENS; the decision",
        "against each field is declared in `scripts/measurements/module-b-field-census.py`.",
        "",
        "🔴 **Why it is generated.** `check:known-domain-fields` held a list declared by hand — six",
        "rows — and reported «6 declared, 0 blocked» truthfully while the owner's walk named about",
        "forty-five fields. A list shorter than the message it came from goes green about itself.",
        "",
        "| figure | count |",
        "|---|---|",
        "| text controls on screens | %d |" % sum(len(r["sites"]) for r in all_rows),
        "| distinct fields | %d |" % len(all_rows),
        "| decided `pick-list ✓` (done) | %d |" % counts[DONE],
        "| decided `pick-list` (owed) | %d |" % counts[PICK],
        "| decided `free text` | %d |" % counts[FREE],
        "| **undecided** | **%d** |" % len(undecided(all_rows)),
        "",
        "| field | decision | where it is rendered | why |",
        "|---|---|---|---|",
    ]
    for r in all_rows:
        if r["field"] == "(unnamed)":
            continue
        where = " · ".join(r["routes"][:4]) + (" …" if len(r["routes"]) > 4 else "")
        lines.append(
            "| `%s` | %s | %s | %s |"
            % (r["field"], r["decision"] or "**—**", where, r["reason"] or "**not decided**")
        )
    lines.append("")
    return "\n".join(lines)


def run_self_test() -> int:
    failed = 0
    cases = [
        ("a field with no decision is undecided", [{"field": "zzz", "decision": "", "sites": [], "routes": []}], True),
        ("a decided field is not", [{"field": "zzz", "decision": FREE, "sites": [], "routes": []}], False),
        ("the unnamed bucket is never undecided", [{"field": "(unnamed)", "decision": "", "sites": [], "routes": []}], False),
    ]
    for name, rs, must in cases:
        got = bool(undecided(rs))
        ok = got == must
        failed += 0 if ok else 1
        say("  %s %s" % ("ok  " if ok else "FAIL", name))

    # The population finder must actually find something, or every check below is vacuous.
    found = sites()
    ok = len(found) > 200
    failed += 0 if ok else 1
    say("  %s the scan finds a real population (%d sites)" % ("ok  " if ok else "FAIL", len(found)))

    # And a route must resolve to a route rather than to a path.
    ok = route_of(pathlib.Path("apps/web/app/(app)/customers/page.tsx")) == "/customers"
    failed += 0 if ok else 1
    say("  %s a page path resolves to its route" % ("ok  " if ok else "FAIL"))

    say()
    say("  %d/%d" % (5 - failed, 5))
    return 1 if failed else 0


def main() -> None:
    argv = sys.argv[1:]
    if "--self-test" in argv:
        say("census:module-b self-test")
        say()
        raise SystemExit(run_self_test())

    all_rows = rows()
    text = markdown(all_rows)

    if "--write" in argv:
        # ⚠️ `write_bytes`, NEVER `write_text`: the recorded fault on this host is that `write_text`
        # writes CRLF for every newline, so a regenerated file commits as every line changed.
        CENSUS.write_bytes(text.encode("utf-8"))
        say("wrote %s" % CENSUS.as_posix())
        raise SystemExit(0)

    missing = undecided(all_rows)
    say("module B field census")
    say()
    say("  text controls on screens   %d" % sum(len(r["sites"]) for r in all_rows))
    say("  distinct fields            %d" % len(all_rows))
    for state in (DONE, PICK, FREE):
        say("  %-26s %d" % (state, sum(1 for r in all_rows if r["decision"] == state)))
    say("  undecided                  %d" % len(missing))
    say()

    if "--check" in argv:
        problems = []
        if missing:
            for r in missing[:40]:
                problems.append(
                    "`%s` is rendered at %s and nobody has decided whether its values are known"
                    % (r["field"], " · ".join(r["routes"][:3]))
                )
        on_disk = CENSUS.read_bytes().decode("utf-8") if CENSUS.is_file() else ""
        if on_disk != text:
            problems.append(
                "%s is stale — run `npm run census:module-b` and commit it. A generated table "
                "nobody regenerates is the hand-written list this replaced."
                % CENSUS.as_posix()
            )
        if problems:
            say("REFUSED -- %d finding(s):" % len(problems))
            for p in problems:
                say("  - %s" % p)
            raise SystemExit(1)
        say("OK -- every field a screen renders carries a decision, and the census is current.")
        raise SystemExit(0)

    say(text)


if __name__ == "__main__":
    main()
