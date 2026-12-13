# message 72 — the plan

Owner decisions 198 and 199. Nineteen items, worked in order.

**Decision 199 changed what «done» means.** It is no longer «the gate counts the screen as
wearing the template». It is: the screen was OPENED in a browser at 1400x900, light theme,
Arabic, and the picture beside the board shows the same screen. `check:message-72` refuses
this report while a row is open, and it refuses a `done` row whose screenshot is not on disk
at the ordered size.

## why the state column alone is not enough here

Messages 70 and 71 reported 76/76 and 17/17 against gates that read SOURCE. A gate that greps
for `<ListPage` cannot see a form sitting above its table, a rail that hides its icons, or a
sign-in that is not the board — so the figures were true of what they measured and false of
what was asked for. That is the failure decision 199 names, and the screenshot column is the
part of this table that a source-reading gate cannot fake: the file must exist, be a real PNG,
and carry the ordered 1400x900 in its own header.

## the states are a closed set

`open` / `in progress` / `done`. A fourth word is refused rather than read as something —
«mostly done», «done (pending review)» and «n/a» are each an open row wearing a word that
reads as closed.

A `done` row names a COMMIT, a SCREENSHOT and a PROOF. All three are checked: the commit and
proof non-empty, the screenshot present on disk at the ordered size.

| # | item | state | commit | screenshot | proof |
|---|------|-------|--------|------------|-------|
| 1 | sign-in is `Login.dc.html` exactly -- two halves, drawing ring, orbits, her own words | done | 322f0eb9 | docs/message-72-shots/item-01-login.png | `message-72-items` 3/3 -- the halves measured full-height (a card cannot be), the mark, both orbits and the board's two lines read off the aria-hidden panel, the pitch asserted GONE, the form column at the board's measure. All eight specs driving an auth screen re-run: 36/36 with login + panel-motion re-pointed. Pairs with `baseline-login.png`. |
| 2 | the collapsed rail works like VS Code -- every icon visible, one click navigates, tooltips | done | dba7426f | docs/message-72-shots/item-02-rail-collapsed.png | `message-72-items` asserts the collapsed rail holds the SAME destination count as the open one (not merely «more than one»), each with a `title` and an `aria-label`. 16 new glyphs; all 91 destinations carry their own icon. 34/34 with rail-collapse + navbar. |
| 3 | the open rail uses the full height between brand and collapse control | done | dba7426f | docs/message-72-shots/item-03-rail-open.png | measured before and after: 9 of 18 links needed scrolling for the office administrator at 1400x900. The test reads the box against the viewport (>60%) AND asserts no dead band between it and the pinned foot. |
| 4 | «مرحبا، كيفك يا هندسة» is the platform operator's alone | done | 8098e872 | docs/message-72-shots/item-04-home-greeting.png | keyed on `organizationType`, not a permission; an absent type falls to the generic greeting. The test reads «مرحباً» and asserts her sentence ABSENT, anchored on the heading. |
| 5 | home «شغلي اليوم» is a real work queue, and not near-empty for the office administrator | done | 8098e872 | docs/message-72-shots/item-05-home-work-queue.png | three sources, no new permission code; both limits read out of `SLA_REGISTRY` in HOURS. Coverage spec 33/33 asserts the role reaches all three AND reached NONE of the nine before. «ابدأ جديد» proven above the queue by GEOMETRY. |
| 6 | side-panel forms are one column of full-width fields, under the top bar, closing on Escape | done | 642c1990 | docs/message-72-shots/item-06-side-panel-form.png | every visible field measured over 200px (a quarter of a 400px panel cannot be); the panel's box proven at or below the bar's bottom edge; Escape closes it. Swept with the WHOLE Playwright suite (`SidePanel` and `formGrid` are shared): 1299 tests, 2 failures found and re-pointed, then 1299/1299. |
| 7 | a tab shows its own section and nothing else (199/4), and `/settings/security` is not full-screen width | done | 8609521d | docs/message-72-shots/item-07-settings-security.png | ten specs reach the screen (`grep -rln`), all run whole: 65/65. `message-72-items` 3/3 -- the three ex-sections asserted ABSENT under the MFA tab, the pane measured as a column, and each office tab proven still reachable. Pairs with `baseline-settings-security.png`. |
| 8 | `/settings/users` + roles + duty segregation are `Settings.dc.html` -- table first, form in a panel | done | d45d0d56 | docs/message-72-shots/item-08-settings-users.png | users opens on the table with one «إدارة» per row; roles opens on the list; duty says «الوضع الحالي» once (asserted `toHaveCount(1)`). Thirteen specs reach these routes (`grep -rln`), all re-pointed: 119/119. Two ratchets fell. |
| 9 | `/consent-text` opens for the holder of `consent-text.publish` (170), no grant | done | cbc68ea6 | docs/message-72-shots/item-09-consent-text.png | an ANY-OF on the page AND the api read; the WRITE is untouched. `route-role-reach` pins the exact five roles BY NAME (31/31) and a plant removing one fails by name. The picture shows the administrator reading the screen, the version in force and the editor. |
| 10 | `/settings/customer-import` is a stepped screen, not a raw file input | done | f864f4fa | docs/message-72-shots/item-10-customer-import.png | four steps derived from state; the native file input clipped and driven by an Arabic `Button`, with «No file chosen» asserted ABSENT; the mapping a two-column table whose column control is a PICKER over the chosen file's own headings. `customer-import` 10/10. Two ratchets fell. |
| 11 | `/settings/insurance-lines` -- Arabic first, no code column, the standing note said once | done | 0faa536a | docs/message-72-shots/item-11-insurance-lines.png | the code asserted ABSENT anchored on the row that carried it; the note asserted `toHaveCount(1)` and the row's cell asserted present-and-EMPTY. `insurance-lines` 8/8. |
| 12 | `/audit-trail` -- the two-step chooser for all 18 types, and no native date inputs anywhere | done | 0ab4def7 | docs/message-72-shots/item-12-audit-trail.png | one route `GET /audit-trail/record-choices` on the SCREEN's own code (170/1), answering type-date-state and nothing more; the chooser fills the identifier box rather than replacing it. 53 date controls swept onto `DateInput`, which carries the echo. `audit-trail` 12/12; whole suite 1289/1289. |
| 13 | `/customers` does not offer the office administrator an empty screen | done | 744b51a0 | docs/message-72-shots/item-13-customers-empty.png | MEASURED, and the measurement reversed my first answer: the import stamps the importer as owner, so this role CAN own rows and the destination must stay. Both directions asserted -- the way forward shown to a holder of `customer.bulk-import` and withheld from a sales officer. |
| 14 | the five small ones -- vendors, insurers, incidents, bcp-dr-plans, settings/org-units | done | 8b5ab676 | docs/message-72-shots/item-14-vendors.png | e2e/message-72-items.spec.ts "item 14" 3/3; vendors + insurers + incidents + bcp-dr-plans + org-units + vendor-detail 58/58; check:form-first-viewport self-test 11/11 |
| 15 | data for the screens the screenshots show empty | done | 5874181d | docs/message-72-shots/item-15-information-assets.png | MEASURED on the dev database: 4 tables at 0 rows. `seed-demo-part-d.ts`, no grant (all four codes are the compliance officer's), idempotent by read. Guard spec + `check:demo-arabic` each read ONE file and now glob -- the second reported 25/25 clean over a file it was not opening. e2e item-15 3/3 + information-assets 4/4; api scripts 48/48; register 40 rows generated, idempotent by sha256. |
| 16 | decision 198 -- overdue fills with time; both papers copied with index rows | done | 296db2e5 | docs/message-72-shots/item-16-ageing-fills.png | Both papers copied byte-identically (sha256), index rows SLICED by script, header to 127; `check:decision-index` 127 cited / 127 files / 127 rows, self-test 24/24. The guard STAYS and now says so at the point of contact; the demo seeds `DEMO_DUE_IN_DAYS = [1,3,5,7,30]`; module 7 opening-balance recorded in `docs/deferred-register.md` AND on `assertDueDateInWindow`. e2e item-16 1/1. |
| 17 | three eye-gates at budget zero -- no form first, no long scroll, no crushed control | done | bc727fe7 | docs/message-72-shots/item-17-mfa-tab.png | the four eye-gates, budget zero, DECLARED empty -- route list off the FILESYSTEM, 111 routes x 2 themes. They ride `e2e/every-route-both-themes.spec.ts`'s own walk: their first home COPIED that harness and CI raced the two files, failing both sweeps' non-vacuity floor. One walk, five measurements. It found a layout primitive making 74px controls with a 49x41 overlap -- fixed on the two screens AND in `globals.css`, plant proven both ways and reverted byte-identical. Two unconverted lookups converted; the empty MFA tab answered with a measured refusal of the obvious fix. 2/2 both themes; 97/97 across every spec reaching /settings/security. |
| 18 | the screenshot set for every demo role and the platform operator, read by me before reporting | done | 004c2006 | docs/message-72-shots/role-office-administrator-rail-collapsed.png | 42 shots: 12 seeded roles + the platform operator, home / rail collapsed / first list / create panel. List chosen by the product's own `canReachHref`; a missing create control is REPORTED, and measured only SALES_RELATIONSHIP_OFFICER holds `customer.create`. Three shots were pictures of defects -- a crashed page that passed 13/13, a platform operator told to ask an office he has not got, and a collapsed rail spilling its wordmark. All three fixed; `assertNotCrashed` runs before every capture now. 13/13 + 66/66. |
| 19 | full proof, merge, `main` green by name, 0 flaky, then the report | done | 134e12e2 | docs/message-72-shots/item-01-login.png | PR #108 merged as `134e12e2` at 6/6 `CLEAN`, not a draft. **`main`'s own run read BY NAME on `134e12e2`: analyze / frontend / backend / docker (api) / docker (web) -- all five `success`.** 94 a11y + 1220 Playwright = 1314, matching the local full suite exactly, and **0 flaky** (no flaky line in the run log). CI round 1 refused on 22 prettier errors in api files I had linted per-file but never through the workspace glob; fixed after proving all seven prettier-clean at `main`. |

## what this gate does not check

It cannot tell whether a commit hash is real, whether the picture in the screenshot matches
the board, or whether the item was built well. It reads the table and it stats the files. The
per-item tests named in the proof cell are what hold each item; the screenshot is what the
coordinator reads. This gate holds only that no row was quietly left behind and no `done` row
was written without a picture.
