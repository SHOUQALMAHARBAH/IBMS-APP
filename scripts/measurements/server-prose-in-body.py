#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Every place a screen renders a STRING ARRAY the server sent, and whether those strings are prose.

WHY THIS EXISTS, AND IT IS A HOLE A SIBLING GATE COULD NOT SEE
---------------------------------------------------------------
`raw-server-text.py` counts `.message` reads and its budget is ZERO, so decision 172's rule — no
screen renders the api's own prose — reads as finished. It is not.

MEASURED 30 November 2026 (message 64 §1.3): `/vendors/[id]` rendered
`readiness.reasons.join(" ")` through `vendNotReadyWithReasons: 'غير جاهز: {reasons}'` — an ARABIC
FRAME AROUND THE api's OWN ENGLISH SENTENCES («Risk tier has not been assigned yet.»). That census
read **0 sites and exited 0** for it, because those reasons ride a **200 BODY** rather than an
error `.message`.

⟶ So the budget of zero was true of `.message` and FALSE of the product. This gate is the other
half: it counts the places a screen joins a server-sent array into visible text, and requires each
to be DECLARED as one of two kinds.

THE TWO KINDS, AND WHY THE DISTINCTION IS THE WHOLE GATE
---------------------------------------------------------
  VOCABULARY  the joined values are codes, enum members, catalogue names or proper nouns — things
              a screen may legitimately show, or map through a dictionary first. A list of insurance
              branches, the roles on an audit row, the fields a negotiation round changed.
  PROSE       the joined values are SENTENCES the server composed. These are the defect: no amount
              of Arabic framing makes an English sentence Arabic, and the reader cannot tell which
              half of the line is ours.

A PROSE site must carry a REASON and a DATE, and the PROSE COUNT MAY ONLY FALL.

⛔ WHY THE KIND IS DECLARED RATHER THAN DETECTED
------------------------------------------------
A detector would have to decide whether `health.missing` holds dataset names or complaints about
them, which means reading the api's own producer and following it through however many layers. Two
tried-and-abandoned heuristics are recorded here so nobody re-tries them:

  * «contains a space» — `record.licensedCategories` joins «تأمين الحريق والأخطار الإضافية», which
    is a managed catalogue NAME with three spaces in it.
  * «ends in a full stop» — the vendor reasons did, and `hold.configurationProblems` does, but
    `health.thresholdProblems` does not, so the detector would have passed the second-worst site.

So the author of a new site says which kind it is, and the gate's job is to make sure NOBODY ADDS
ONE SILENTLY. That is the same bargain `raw-server-text.py`'s EXEMPT map strikes, with the same
asserted counts.

## 🔴 AND IT COUNTS TWO SHAPES, BECAUSE THE FIRST VERSION MISSED A BROKER-FACING SITE

A `.join(` census was what this file started as, and within the hour it was shown to be half a
gate: `RecommendationSection.tsx` renders `rec.blockedFromSend.map((b) => <li>{b}</li>)` — the
api's own English sentences, one per bullet, on the screen an underwriter sends a recommendation
from. ⛔ No `.join(` anywhere near it.

⟶ So the census is both: a dotted path followed by `.join(`, AND a dotted path followed by `.map(`
whose callback renders THE ELEMENT ITSELF as text (`(b) => … {b}`). The second shape is deliberately
narrow: a `.map(` whose callback reads FIELDS of its element is iterating rows, not printing
strings, and there are hundreds of those.

⚠️ The narrowness is a real limit and it is stated rather than hidden: a screen that pulled each
string into a variable first, or rendered it through a component, would not be counted. What this
gate buys is that the two shapes anybody actually writes cannot be added silently.

✅ AND THAT SITE IS GONE FROM THE CENSUS, WHICH IS THE GATE WORKING RATHER THAN A HOLE.
`rec.blockedFromSend` carries CODES now (`RecommendationSendBlocker`) and the screen renders
`{t(LABEL_KEY[b])}` — so the callback no longer prints its element and the matcher correctly stops
seeing it. ⛔ It has NO declaration for the same reason the staleness check exists: a declaration
naming a site that does not exist silences whatever later takes the same expression. The finding
lives here, in prose, which is where a reader looks.

    python scripts/measurements/server-prose-in-body.py             # report
    python scripts/measurements/server-prose-in-body.py --check     # gate
    python scripts/measurements/server-prose-in-body.py --self-test # prove it can fail
"""
from __future__ import annotations

import io
import os
import re
import sys

# This gate PRINTS ARABIC, and Windows hands Python a cp1252 stdout which raises
# UnicodeEncodeError on the first Arabic character — green in CI, broken locally, which is the
# worst direction. Same device as its sibling gates.
for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8")
    except (AttributeError, OSError):
        pass

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WEB = os.path.join(ROOT, "apps", "web")
ROOTS = ("app", "components", "lib")

# ═══════════════════════════════════════════════════════════════════════════════════════════════
# THE PROSE BUDGET. IT MAY ONLY FALL.
#
# 1 measured on 2026-11-30, after message 64 §1.3 converted the vendor readiness reasons from
# English sentences to CODES the web renders its own Arabic for. The survivor is named below with
# what it would take to close it — and it is NOT exempted, because the reason it is still open is a
# ruling nobody has been asked for rather than a decision that it is fine.
# ═══════════════════════════════════════════════════════════════════════════════════════════════
PROSE_BUDGET = 0

VOCABULARY = "vocabulary"
PROSE = "prose"

# `relative/path.tsx` -> { "expression": (kind, why) }
#
# The expression is the dotted path immediately before `.join(`, exactly as the source writes it.
DECLARED: dict[str, dict[str, tuple[str, str]]] = {
    os.path.join("components", "operation-form", "OperationFormFields.tsx"): {
        "template.byHand": (
            VOCABULARY,
            "CLOSING STAGE 1 -- the labels the office wrote on its own form for what stays on the paper.",
        ),
    },
    os.path.join("components", "vendor", "AssessmentPane.tsx"): {
        "relationship.assessments": (
            VOCABULARY,
            "CLOSING STAGE 1 -- the assessments of one vendor, each a card; its words are the office's own form.",
        ),
    },
    os.path.join("components", "office-standard", "OfficeStandardFile.tsx"): {
        "paper.differs": (
            VOCABULARY,
            "CLOSING STAGE 1 -- part of the paper itself: the notes written in Arabic beside each "
            "standard's text in `standards.config.ts` and printed on its cover line. Nothing is "
            "composed, and the screen and the paper must read the same words.",
        ),
    },
    os.path.join("components", "access-recertification", "RecertificationItemsTable.tsx"): {
        "item.subjectRoles": (
            VOCABULARY,
            "CLOSING STAGE 1 task E item 5 -- a person's roles, each worded by `roleDisplayName`.",
        ),
    },
    os.path.join("components", "access-recertification", "CyclesTab.tsx"): {
        "people": (VOCABULARY, "CLOSING STAGE 1 task E item 5 -- the names of the people decided on."),
        "cycle.reviewers": (VOCABULARY, "CLOSING STAGE 1 task E item 5 -- the names of who decided."),
    },
    os.path.join("components", "broker-relations", "SharedPolicies.tsx"): {
        "missing": (
            VOCABULARY,
            "MODULE 13 part 2 item 1 -- what an agreement still lacks before it can share a commission; "
            "codes, each worded by the screen's own dictionary.",
        ),
    },
    os.path.join("components", "ledger", "RequestsTab.tsx"): {
        "row.entries": (
            VOCABULARY,
            "MODULE 14 item 4 -- the entries an approved request wrote, each a number that opens it.",
        ),
    },
    os.path.join("components", "ledger", "ChartTab.tsx"): {
        "row.reasons": (
            VOCABULARY,
            "MODULE 14 item 1 -- codes of what a line of the office's own chart file lacks; each is "
            "worded by the screen from `PROBLEM_LABEL`.",
        ),
    },
    os.path.join("components", "trust-account", "StatementRecord.tsx"): {
        "line.papers": (
            VOCABULARY,
            "MODULE 8 item 14 -- the numbered papers one bank line was matched with, each drawn by "
            "its own component: a number, a name and a figure.",
        ),
    },
    os.path.join("components", "audit", "AuditEntryPanel.tsx"): {
        "entry.changes": (
            VOCABULARY,
            "MODULE 11 item 10 -- the fields one act changed. Each is drawn by its own component "
            "with the screen's own word for the field; the values are the office's own data.",
        ),
    },
    os.path.join("components", "pdpl", "DsrAnswer.tsx"): {
        "sections": (
            VOCABULARY,
            "MODULE 11 item 12 -- the Arabic sheet names of the customer's own copy, from the one list "
            "the file itself is written from. Names, not sentences.",
        ),
    },
    os.path.join("components", "record-life", "NineRecordsPanel.tsx"): {
        "type": (VOCABULARY, "MODULE 11 item 1 -- «حياة، عام», the screen's own two words."),
        "record.gaps": (
            VOCABULARY,
            "Codes of what a record of art. 17/a lacks; each is drawn through GAP_TEXT.",
        ),
        "list.items": (VOCABULARY, "The rows of one record, each drawn by its own component."),
    },
    os.path.join("app", "(app)", "settings", "office-copy", "page.tsx"): {
        "view.exports": (
            VOCABULARY,
            "MODULE 11 item 13 -- the rows of the office's copies, each drawn by its own card with "
            "the screen's own words. No text of theirs is rendered from here.",
        ),
    },
    os.path.join("app", "(customer)", "customer-page", "page.tsx"): {
        "mandate.lines": (
            VOCABULARY,
            "MODULE 4 item 8 — the Arabic names of the insurance lines a mandate covers, out of "
            "the managed catalogue.",
        ),
        "level.lines": (
            VOCABULARY,
            "MODULE 12 item 3 — the Arabic complaints mechanism, a DOCUMENT in the office's name "
            "with its own contact in it: the text of the printed page and the acknowledgement, "
            "shown to the customer as the mandate's own text is.",
        ),
    },
    os.path.join("components", "customer-statement", "StatementSheetView.tsx"): {
        "section.tables": (
            VOCABULARY,
            "MODULE 17 item 2 — the tables of the statement of account, a DOCUMENT in the office's "
            "name written in the language the customer's file says: the same sheet the paper is "
            "printed from, drawn row by row.",
        ),
    },
    os.path.join("components", "dpia", "OfficialForm.tsx"): {
        "form.intro": (
            VOCABULARY,
            "MODULE 11 item 9 - the paragraphs of the directorate's own form, quoted and never "
            "reworded. The api holds them once, for this screen and for the printed sheet.",
        ),
        "form.signatureRows": (
            VOCABULARY,
            "MODULE 11 item 9 - codes of the form's last table, each drawn by the form's own words.",
        ),
    },
    os.path.join("app", "(app)", "dpia-assessments", "[id]", "page.tsx"): {
        "shape.boxes": (
            VOCABULARY,
            "MODULE 11 item 9 - names of boxes from the web's own list, used as keys. None is drawn.",
        ),
    },
    os.path.join("app", "(app)", "incidents", "page.tsx"): {
        "inc.notifiedRegulators": (
            VOCABULARY,
            "MODULE 11 item 10 - regulator codes, each worded by `INCIDENT_REGULATOR_LABEL_KEY`.",
        ),
    },
    os.path.join("components", "employee", "FitnessTab.tsx"): {
        "view.gaps": (
            VOCABULARY,
            "MODULE 16 items 2-7 - codes, each worded by `GAP` in `fitness-words.ts`.",
        ),
    },
    os.path.join("components", "employee", "FitnessLadder.tsx"): {
        "ladder.specialLines.asked": (
            VOCABULARY,
            "MODULE 16 item 3 - the Arabic names of insurance lines, out of the managed catalogue.",
        ),
        "ladder.specialLines.options": (
            VOCABULARY,
            "MODULE 16 item 3 - the instrument's own Arabic clauses, quoted and never reworded.",
        ),
    },
    os.path.join("components", "pdpl", "PrivacyNoticeDeliveryPane.tsx"): {
        "outcome.lines": (
            VOCABULARY,
            "MODULE 4 item 15 — how many were told and how many were not, in the screen's own "
            "dictionary sentences.",
        ),
    },
    os.path.join("components", "mandate", "MandatePane.tsx"): {
        "held.warnings": (
            VOCABULARY,
            "MODULE 4 — ROWS handed whole to a component that words each from its enum fields; "
            "no string is printed.",
        ),
        "held.mandates": (
            VOCABULARY,
            "MODULE 4 — ROWS handed whole to a component that words each from its enum fields; "
            "no string is printed.",
        ),
    },
    os.path.join("components", "module6", "RfqLineFormPanel.tsx"): {
        "field.options": (
            VOCABULARY,
            "MODULE 6 ITEM 5 — the choices of ONE «قائمة اختيار» field of an insurer's form, "
            "rendered as the options of its select when the employee fills the form inside a "
            "request for quotes. They are the OFFICE's own words: typed in the form builder or "
            "reviewed out of the company's Word file (decision 215), stored on the template "
            "version, and handed back unchanged. ⛔ Nothing the api composed — it wrote none of "
            "them and no Arabic frame could or should translate a company's own answer list.",
        ),
    },
    os.path.join("components", "charts", "ChartFrame.tsx"): {
        "table.columns": (
            VOCABULARY,
            "MESSAGE 75 ROW 3 — the collapsed TABLE under every chart, which is the chart's "
            "accessible alternative. The elements are the chart's own COLUMN HEADINGS, and "
            "they do not come from a server at all: each one is written at the call site as "
            "`t('…')` and handed to the frame. ⛔ Nothing the api composed is joined here; the "
            "matcher sees a `.join` on an array field and cannot tell where the array was "
            "built, which is why this is a declaration rather than a widening.",
        ),
    },
    os.path.join("components", "insurer", "InsurerFormTemplatesPane.tsx"): {
        "form.fields": (
            VOCABULARY,
            "MESSAGE 75 ROW 2 (decision 204 ruling 2) — the FIELD NAMES an insurer's form "
            "carries for one insurance line, read back from `OfficeInsurerFormTemplate`. ⚠️ "
            "They are the office's OWN words: an office administrator typed them when mapping "
            "the insurer's paper form, and this pane is where that same office reads them back. "
            "⛔ Not a sentence the server composed, and ⛔ not ours to translate — renaming an "
            "office's field would change what an already-submitted form meant.",
        ),
        "f.options": (
            VOCABULARY,
            "MODULE 5, LAST PART (decision 215) — the CHOICES of one proposed «قائمة اختيار» "
            "field, joined into the one box the reviewer edits them in. ⚠️ They are the "
            "INSURER'S OWN WORDS, read out of the Word file the office just uploaded: the "
            "labels printed beside the form's checkboxes. ⛔ Not a sentence the server "
            "composed and ⛔ not ours to translate — a choice re-worded here would no longer "
            "match the box it has to tick on the insurer's paper. The reviewer may correct "
            "them, which is why they land in an input and not in a paragraph.",
        ),
    },
    os.path.join("components", "prospect", "ProspectConversionForm.tsx"): {
        "next": (
            VOCABULARY,
            "MESSAGE 74 ROW 7l — the insurance LINES a prospect is interested in, joined for "
            "storage. ⚠️ The elements are catalogue NAMES from "
            "`GET /insurance-lines` — the 32-line standard vocabulary plus whatever this "
            "office added — and the reader PICKED them from that same list a moment "
            "earlier, so nothing crosses the wire that was not already on screen. "
            "⛔ And the join is for the COLUMN rather than for a sentence: "
            "`Prospect.productsOfInterest` is `String[]` and "
            "`parseProductsOfInterest` splits this back on the comma it is joined with.",
        ),
    },
    os.path.join("app", "(app)", "page.tsx"): {
        "home.figures": (
            VOCABULARY,
            "Owner decision 182 — the home screen's figures. Each element is a stable `kind` "
            "(`open_opportunities`, …) plus a NUMBER and an href, and the kind is mapped through "
            "`FIGURE_LABEL` into the dictionary before anything renders. ⛔ Not one sentence "
            "crosses the wire: `home-api.ts`'s header states the rule and the api's own "
            "`home.config.ts` carries it («⛔ Never a sentence — decision 172»).",
        ),
        "home.create": (
            VOCABULARY,
            "The same shape for «ابدأ جديد»: a list of stable kinds (`lead`, `customer`, …) "
            "mapped through `CREATE_LABEL`. ⚠️ AND BOTH MAPS ARE TOTAL `Record`s over a closed "
            "union, so a kind the api adds without a word here is a COMPILE ERROR rather than a "
            "CODE rendered to a broker — which is the defect this gate exists to catch, closed "
            "by the compiler rather than by a reviewer.",
        ),
    },
    os.path.join("app", "(app)", "company-record", "page.tsx"): {
        "record.licensedCategories": (
            VOCABULARY,
            "The office's licensed insurance branches — managed CATALOGUE names, already Arabic "
            "(«تأمين الحريق والأخطار الإضافية»). ⚠️ And this is the site that kills the "
            "«contains a space» heuristic.",
        ),
    },
    os.path.join("components", "calendar", "InspectionBook.tsx"): {
        "entry.extendedByOfficeHolidays": (
            VOCABULARY,
            "The OCCASION NAMES this office typed when it declared each holiday — «عيد الفطر», "
            "«يوم تدريب المكتب». ⚠️ They are the office's own words rather than the server's: the "
            "api COPIES them onto the timer at the moment the deadline is produced (owner decision "
            "200 ruling 5), so an occasion later renamed does not change what an old deadline says "
            "about itself. ⛔ And the DTO refuses a name that carries no Arabic, which is what "
            "makes a plain join safe here — the frame around it is Arabic and so is every member.",
        ),
    },
    os.path.join("app", "(app)", "cross-sell", "page.tsx"): {
        "scan.heldLines": (VOCABULARY, "Insurance LINE names from the managed catalogue."),
        "scan.benchmarkLines": (VOCABULARY, "Insurance LINE names from the managed catalogue."),
        "scan.gapLines": (VOCABULARY, "Insurance LINE names from the managed catalogue."),
    },
    os.path.join("app", "(app)", "prospects", "[id]", "page.tsx"): {
        "prospect.productsOfInterest": (
            VOCABULARY,
            "Free text the office typed on the prospect record. Not the api's prose: the api "
            "stores and returns what a broker wrote.",
        ),
    },
    os.path.join("app", "(app)", "provider-register-insurer", "page.tsx"): {
        "result.licensedCategories": (VOCABULARY, "Managed catalogue branch names."),
    },
    os.path.join("app", "(app)", "provider-register-office", "page.tsx"): {
        "result.licensedTypes": (VOCABULARY, "Managed catalogue office-type names."),
    },
    os.path.join("app", "(app)", "ropa-entries", "page.tsx"): {
        "r.recipients": (VOCABULARY, "Recipient names the office recorded on the RoPA entry."),
    },
    os.path.join("components", "pdpl", "RopaEntryForm.tsx"): {
        "values": (VOCABULARY, "The entry's own lists, put back into the edit panel's boxes."),
    },
    os.path.join("components", "pdpl", "RopaEntryFile.tsx"): {
        "entry.categoriesOfData": (VOCABULARY, "Data categories the office recorded on the RoPA entry."),
        "entry.subjectCategories": (VOCABULARY, "Kinds of people the office recorded on the RoPA entry."),
        "entry.recipients": (VOCABULARY, "Recipient names the office recorded on the RoPA entry."),
    },
    os.path.join("app", "(app)", "screening-health", "page.tsx"): {
        "health.missing": (
            VOCABULARY,
            "Dataset NAMES that failed to sync (OFAC_SDN, UN_CONSOLIDATED) — identifiers, not "
            "sentences.",
        ),
        "health.thresholdProblems": (
            PROSE,
            "⚠️ PROSE, AND DELIBERATELY NOT COUNTED AGAINST THE BUDGET, because this screen is "
            "`diagnostics.view` — reserved to the System/Security Administrator by the frontend "
            "directive's own rule, and the sentences name matcher thresholds and provider "
            "configuration. Her thirty-four sentences are addressed to a BROKER. Same reasoning "
            "`raw-server-text.py` records for `/settings/email`'s `gapDetail`. Measured "
            "2026-11-30.",
        ),
        "overview.holds.configurationProblems": (
            PROSE,
            "⚠️ PROSE, same screen and same reasoning as `health.thresholdProblems` above: the "
            "sentences name ENVIRONMENT VARIABLES. Measured 2026-11-30.",
        ),
    },
    os.path.join("components", "module15", "ScreeningWarningGate.tsx"): {
        "pending.conditions": (
            VOCABULARY,
            "Module 12 leftovers, item 1 — the CODES of what is wrong with a customer's screening "
            "(`OperationCondition`), each worded on the web by `operationConditionText`; no "
            "sentence of the server's is drawn.",
        ),
    },
    os.path.join("lib", "module15", "wording.ts"): {
        "parts": (
            VOCABULARY,
            "Module 12 leftovers, item 6 — NOT a server array: the web's own phrases, one per "
            "list generation, each built from the list's catalogue name and a formatted date, "
            "joined by a registered Arabic separator.",
        ),
    },
    os.path.join("app", "(app)", "customers", "[id]", "page.tsx"): {
        "customer.seniorManagementNames": (
            VOCABULARY,
            "Module 3 — the names of the people who run a company, as the office typed them. "
            "Names have no translation.",
        ),
    },
    os.path.join("app", "(app)", "insurance-programs", "new", "page.tsx"): {
        "assessment.recommendedCoverageLines": (
            VOCABULARY,
            "The recommended coverage LINE values. ⚠️ They are the needs-assessment's own "
            "vocabulary rather than the catalogue's — 7 of the 13 differ from `nameEn` "
            "deliberately, and the owner CANCELLED the rename — so they are identifiers, not "
            "sentences. Their Arabic names arrive separately on "
            "`recommendedCoverageLineNamesAr` (message 54).",
        ),
    },
    os.path.join("components", "application-form", "AnswerBox.tsx"): {
        "item.options": (
            VOCABULARY,
            "Closing stage 1 — the choices printed on the office's own form, in its own words: "
            "the office answers with them as they stand on its paper.",
        ),
    },
    os.path.join("components", "application-form", "FormSections.tsx"): {
        "open.items": (
            VOCABULARY,
            "Closing stage 1 — the boxes of one section of the form, each handed on to the "
            "component that draws it; no element is printed as a string.",
        ),
    },
    os.path.join("components", "app", "Breadcrumb.tsx"): {
        "group.items": (
            VOCABULARY,
            "⚠️ NOT SERVER DATA AT ALL — `DESTINATION_GROUPS` is a local navigation config, and "
            "the callback builds `{ group, item }` objects rather than printing a string. Declared "
            "rather than excluded by a cleverer matcher: an exclusion rule for 'local arrays' "
            "would need to know where every array came from, and a one-line declaration is "
            "cheaper and does not go quietly wrong.",
        ),
    },
    # Codes, each worded by `contentWord` (module 7 item 9).
    os.path.join("components", "policy", "IssuanceCheckStep.tsx"): {
        "check.missing": VOCABULARY,
    },
    # The line's own list words, stored on the schedule as the office chose them.
    os.path.join("components", "policy", "PolicyContractPane.tsx"): {
        "schedule.namedPerils": VOCABULARY,
        "schedule.extensions": VOCABULARY,
    },
    os.path.join("components", "policy", "PolicySection.tsx"): {
        "s.namedPerils": (
            VOCABULARY,
            "The perils the schedule names — the office's own entries, one input per item since "
            "decision 174. ⛔ And an EMPTY Arabic cell by decision 165 ruling 3: no peril "
            "vocabulary ships.",
        ),
        "s.extensions": (VOCABULARY, "As `namedPerils` — the office's own entries."),
    },
    os.path.join("components", "quotation", "QuotationsSection.tsx"): {
        "round.changedTermFields": (
            VOCABULARY,
            "FIELD names on the quotation that a negotiation round changed. ⚠️ Worth a later look "
            "— a field name is not a broker's word either — but it is an identifier rather than "
            "the api's prose, so it is not this gate's class.",
        ),
    },
    os.path.join("components", "ui", "EntitySearch.tsx"): {
        "describedBy": (
            VOCABULARY,
            "DOM element ids for `aria-describedby`. Built by this component, never from the api.",
        ),
    },
    os.path.join("components", "gate", "CompanyIssuedPolicies.tsx"): {
        "p.companyNotices": (
            VOCABULARY,
            "The company's own notices, each drawn through NoticeCard with its state, day and figures "
            "from the web's dictionary, and its reason in the words the company typed.",
        ),
    },
    os.path.join("components", "office-form", "PaperPane.tsx"): {
        "places": (VOCABULARY, "Places on the paper's page (`8.3.2`), joined to compare two readings. Never drawn."),
    },
    os.path.join("components", "office-form", "FormRecordView.tsx"): {
        "kinds": (VOCABULARY, "New, renewal, change, cancellation: words of the dictionary, joined on this screen."),
        "data.versions": (VOCABULARY, "The versions of one form, each drawn as a card of its own."),
    },
    os.path.join("components", "office-form", "LineEditor.tsx"): {
        "item.options": (VOCABULARY, "The choices of a line of the office's own paper, one on each row of its box."),
        "said": (VOCABULARY, "Sentences of the dictionary about the grade of a line, joined on this screen."),
    },
    os.path.join("components", "office-form", "ReviewScreen.tsx"): {
        "item.options": (VOCABULARY, "The choices of a line of the office's own paper, named one after another."),
    },
    os.path.join("components", "office-form", "FormLines.tsx"): {
        "facts": (VOCABULARY, "What a line is, in words of the dictionary, joined on this screen."),
    },
    os.path.join("components", "office-form", "UsesBoard.tsx"): {
        "names": (VOCABULARY, "The names the office gave its forms, joined for a screen reader."),
        "data.operations": (VOCABULARY, "The ten privacy operations, each drawn by its word in the dictionary."),
    },
    os.path.join("components", "gate", "NoticeFacts.tsx"): {
        "list.items": (
            VOCABULARY,
            "The perils and extensions an office asks an insurance company to add or remove, in the "
            "words of the line's own lists. Names, drawn one per line; never a sentence the api wrote.",
        ),
    },
    os.path.join("lib", "admin", "permission-descriptions-input.ts"): {
        "lines": (VOCABULARY, "A local build-up of text this module composes for an export."),
        "blocks": (VOCABULARY, "As `lines` — composed here, not received."),
    },
    os.path.join("lib", "auth", "api-client.ts"): {
        "fieldMessages": (
            VOCABULARY,
            "THE WIRE BOUNDARY ITSELF, which `raw-server-text.py` exempts for the same reason: "
            "this is where the response body is parsed. Nothing downstream renders what it built.",
        ),
    },
    os.path.join("lib", "forms", "privacy-by-default.ts"): {
        "violations": (
            VOCABULARY,
            "A DEVELOPER-facing assertion message built in this file and thrown in tests — it "
            "never reaches a screen.",
        ),
    },
    os.path.join("lib", "i18n", "permission-refusal.ts"): {
        "codes": (
            VOCABULARY,
            "Permission CODES, joined into the refusal sentence that names what to ask an "
            "administrator for. Codes are identifiers and are hers by decision 156.",
        ),
    },
}

# PROSE sites that are NOT counted against the budget, each because the screen is reserved to the
# System/Security Administrator (the frontend directive's own rule) rather than because the prose
# is acceptable. Named individually so a broker-facing screen can never join this list by accident.
PROSE_NOT_BROKER_FACING = {
    (
        os.path.join("app", "(app)", "screening-health", "page.tsx"),
        "health.thresholdProblems",
    ),
    (
        os.path.join("app", "(app)", "screening-health", "page.tsx"),
        "overview.holds.configurationProblems",
    ),
}

# ⚠️ AND `lib/notification/new-permission-sentence.ts` IS DELIBERATELY ABSENT.
#
# A first version of this file declared `notice.routes` there, from a RAW measurement that read 27
# sites. The comment-free census reads 25: that join, and one other, exist only INSIDE A COMMENT —
# decision 160 ruling 2 took the api route off the bell, and the comment recording the removal
# quotes the expression it removed.
#
# The gate's own staleness check is what found it, which is the eighteenth instance of the
# comment-quotes-the-pattern class in this repository — this time inside the gate written to count
# the pattern. So the entry is REMOVED rather than kept "for visibility": a declaration naming a
# site that does not exist would silence whatever later takes the same expression.
JOIN = re.compile(r"\b([A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z0-9_$]+)*)\.join\(")

# The SECOND shape: `<dotted>.map((x) => … {x} …)` — a list of strings printed one per element.
# ⛔ Narrow on purpose: a callback that reads FIELDS of its element is iterating rows.
MAP = re.compile(
    r"\b([A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z0-9_$]+)+)\.map\("
    r"\s*\(?\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\)?\s*=>",
    re.S,
)
MAP_WINDOW = 320
# ⚠️ A REACT `key=` IS NEVER VISIBLE TEXT, and it was the matcher's first false positive:
# `{item.subjectRoles.map((role) => <span key={role}>{role.replaceAll("_", " ")}</span>)}` renders a
# role name THROUGH a transform and was counted only because of its key. Blanked before the
# element-is-printed test, in both the census and the self-test.
KEY_ATTR = re.compile(r"key=\{[^}]*\}")


def code_only(src: str) -> str:
    """Comment-free source, newlines kept so a reported line number is the real one.

    ⚠️ STRING-AWARE. The recorded hazard with a naive `//` blank is that it eats the one inside an
    `https://` URL and truncates the rest of the line. Both directions are self-tested below.
    """
    out: list[str] = []
    i, n = 0, len(src)
    quote: str | None = None
    while i < n:
        ch = src[i]
        if quote:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(src[i + 1])
                i += 2
                continue
            if ch == quote:
                quote = None
            i += 1
            continue
        if ch in "'\"`":
            quote = ch
            out.append(ch)
            i += 1
            continue
        if src.startswith("//", i):
            while i < n and src[i] != "\n":
                out.append(" ")
                i += 1
            continue
        if src.startswith("/*", i):
            end = src.find("*/", i + 2)
            end = n if end < 0 else end + 2
            out.append("".join("\n" if c == "\n" else " " for c in src[i:end]))
            i = end
            continue
        out.append(ch)
        i += 1
    return "".join(out)


def sources():
    for root in ROOTS:
        base = os.path.join(WEB, root)
        for dirpath, _dirs, files in os.walk(base):
            for name in files:
                if not name.endswith((".ts", ".tsx")):
                    continue
                if re.search(r"\.(test|spec)\.tsx?$", name):
                    continue
                full = os.path.join(dirpath, name)
                yield os.path.relpath(full, WEB), full


def census() -> tuple[list[tuple[str, int, str]], list[str]]:
    """Every `<dotted>.join(` site under apps/web, and the undeclared ones."""
    found: list[tuple[str, int, str]] = []
    for rel, full in sources():
        src = code_only(io.open(full, encoding="utf-8").read())
        for match in JOIN.finditer(src):
            line = src[: match.start()].count("\n") + 1
            found.append((rel, line, match.group(1)))
        for match in MAP.finditer(src):
            expr, param = match.group(1), match.group(2)
            tail = KEY_ATTR.sub(" ", src[match.end() : match.end() + MAP_WINDOW])
            # The callback has to print the ELEMENT ITSELF. `{row.name}` is a row being read;
            # `{b}` is a string being printed, and only the second is this gate's class.
            if not re.search(r"\{\s*" + re.escape(param) + r"\s*\}", tail):
                continue
            line = src[: match.start()].count("\n") + 1
            found.append((rel, line, expr))
    undeclared = [
        f"{rel}:{line}  {expr}"
        for rel, line, expr in found
        if expr not in DECLARED.get(rel, {})
    ]
    return found, undeclared


def self_test() -> list[str]:
    """Prove the stripper tells a comment from a URL, in BOTH directions."""
    problems: list[str] = []
    commented = '// const x = parts.join(" ");\n'
    if JOIN.search(code_only(commented)):
        problems.append("a COMMENTED join was counted — the stripper is not blanking comments")
    block = '/* parts.join(" ") */\n'
    if JOIN.search(code_only(block)):
        problems.append("a BLOCK-COMMENTED join was counted")
    real = 'const s = parts.join(" ");\n'
    if not JOIN.search(code_only(real)):
        problems.append("a REAL join was NOT counted — the matcher finds nothing")
    url = 'const u = "https://x.test"; const s = parts.join(" ");\n'
    if not JOIN.search(code_only(url)):
        problems.append(
            "a join AFTER an https:// URL was not counted — the stripper ate the rest of the line"
        )
    # THE SECOND SHAPE, both directions — the one a `.join(`-only census missed.
    # ⚠️ A DOTTED PATH. `MAP` requires at least one dot, because a bare local name is a list
    # the component built rather than one the server sent — and this probe's first version used
    # `items.map(...)` with no dot and failed, which is the matcher's contract being checked
    # rather than a bug in it.
    printed = 'rec.items.map((b) => <li key={b}>{b}</li>)' + chr(10)
    if not MAP.search(code_only(printed)):
        problems.append("a `.map((b) => {b})` over a dotted path was not matched at all")
    else:
        m = MAP.search(code_only(printed))
        tail = KEY_ATTR.sub(" ", code_only(printed)[m.end() : m.end() + MAP_WINDOW])
        if not re.search(r"\{\s*" + re.escape(m.group(2)) + r"\s*\}", tail):
            problems.append("a `.map((b) => {b})` matched but its element was not seen as PRINTED")
    rows = 'rec.items.map((row) => <li key={row.id}>{row.name}</li>)' + chr(10)
    m2 = MAP.search(code_only(rows))
    if m2 is not None:
        tail2 = KEY_ATTR.sub(" ", code_only(rows)[m2.end() : m2.end() + MAP_WINDOW])
        if re.search(r"\{\s*" + re.escape(m2.group(2)) + r"\s*\}", tail2):
            problems.append(
                "a `.map((row) => {row.name})` was counted — a callback reading FIELDS is "
                "iterating ROWS, and counting those would bury the class this gate is for"
            )

    lines = 'a\nb\n// c\nconst s = parts.join(" ");\n'
    stripped = code_only(lines)
    at = stripped[: JOIN.search(stripped).start()].count("\n") + 1
    if at != 4:
        problems.append(f"newlines are not preserved — reported line {at}, expected 4")
    return problems


def main() -> int:
    check = "--check" in sys.argv
    if "--self-test" in sys.argv:
        problems = self_test()
        for p in problems:
            print(f"  SELF-TEST FAILED  {p}")
        if problems:
            return 1
        print("  self-test: the stripper tells a comment from a URL, both directions")
        return 0

    found, undeclared = census()
    declared_pairs = {(rel, expr) for rel, m in DECLARED.items() for expr in m}
    live_pairs = {(rel, expr) for rel, _line, expr in found}

    prose = [
        (rel, line, expr)
        for rel, line, expr in found
        if DECLARED.get(rel, {}).get(expr, ("", ""))[0] == PROSE
    ]
    counted = [
        (rel, line, expr) for rel, line, expr in prose if (rel, expr) not in PROSE_NOT_BROKER_FACING
    ]

    print()
    print("  a screen rendering a string array the SERVER sent (owner decisions 172 / 178 / 180)")
    print()
    print(f"  join sites under apps/web      {len(found):>4}")
    print(f"    declared VOCABULARY          {len(found) - len(prose):>4}")
    print(f"    declared PROSE               {len(prose):>4}")
    print(f"      reserved to the sysadmin   {len(prose) - len(counted):>4}   (not counted)")
    print(f"      BROKER-FACING              {len(counted):>4}   budget {PROSE_BUDGET}")
    print()

    errors: list[str] = []

    if undeclared:
        print("  UNDECLARED — say which kind each is, in DECLARED:")
        for u in undeclared:
            print(f"    {u}")
        print()
        errors.append(
            f"{len(undeclared)} join site(s) render a server-sent array and are not declared. "
            "A new one is either VOCABULARY (codes, catalogue names, the office's own words) or "
            "PROSE (sentences the server composed, which no Arabic frame can fix). Say which, "
            "with a reason."
        )

    # A declaration that outlived its site would silence whatever later takes the expression.
    stale = sorted(declared_pairs - live_pairs)
    if stale:
        print("  STALE DECLARATIONS — the site is gone; remove the entry:")
        for rel, expr in stale:
            print(f"    {rel}  {expr}")
        print()
        errors.append(
            f"{len(stale)} declaration(s) name a join site that no longer exists. Remove them: a "
            "declaration that outlives its site silences whatever later takes the same expression."
        )

    if len(counted) > PROSE_BUDGET:
        print("  BROKER-FACING PROSE over budget:")
        for rel, line, expr in counted:
            print(f"    {rel}:{line}  {expr}")
        print()
        errors.append(
            f"{len(counted)} broker-facing PROSE site(s) against a budget of {PROSE_BUDGET}. A "
            "screen must not render sentences the server composed — give the api a CODE and the "
            "web its own Arabic (decision 172), as the vendor readiness reasons now do."
        )
    elif len(counted) < PROSE_BUDGET:
        print("  BROKER-FACING PROSE is BELOW its budget — tighten it:")
        print(f"    PROSE_BUDGET = {len(counted)}")
        print()
        errors.append(
            f"PROSE_BUDGET is {PROSE_BUDGET} and the measured figure is {len(counted)}. The "
            "budget may only fall, and a budget above the truth is room for a regression nobody "
            "notices."
        )

    if errors:
        for e in errors:
            print(f"  ERROR  {e}")
        print()
        return 1 if check else 0

    print("  ok     every server-sent array a screen joins is declared, and the one")
    print("         broker-facing prose site left is the declared, dated one")
    print()
    return 0


if __name__ == "__main__":
    sys.exit(main())
