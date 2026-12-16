# Module B — the field census

**GENERATED. Do not hand-edit** — run `npm run census:module-b` after changing a screen.

Message 74 row 7, and decision 195 ruling 5: *«every free-text field whose value is known
becomes a searchable pick-list»*. The population here is read off the SCREENS; the decision
against each field is declared in `scripts/measurements/module-b-field-census.py`.

🔴 **Why it is generated.** `check:known-domain-fields` held a list declared by hand — six
rows — and reported «6 declared, 0 blocked» truthfully while the owner's walk named about
forty-five fields. A list shorter than the message it came from goes green about itself.

| figure | count |
|---|---|
| text controls on screens | 433 |
| distinct fields | 262 |
| decided `pick-list ✓` (done) | 64 |
| decided `pick-list` (owed) | 3 |
| decided `free text` | 194 |
| **undecided** | **0** |

| field | decision | where it is rendered | why |
|---|---|---|---|
| `atActionLabel` | pick-list ✓ | /audit-trail | already a pick-list, fed from data |
| `atChooseCustomerLabel` | pick-list ✓ | components/audit/RecordChooser | already a pick-list, fed from data |
| `atDocumentIdLabel` | free text | /audit-trail | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `atEntityTypeLabel` | pick-list ✓ | /audit-trail | already a pick-list, fed from data |
| `atWorkflowEntityTypeLabel` | pick-list ✓ | /audit-trail | already a pick-list, fed from data |
| `authConfirmPasswordLabel` | free text | /change-password · /settings/security | a credential the reader chooses or types — the one field in this product whose value must NOT come from any list |
| `authEmailLabel` | free text | /forgot-password · /signup | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `authFullNameLabel` | free text | /signup | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `authNewPasswordLabel` | free text | /change-password · /reset-password · /settings/security | a credential the reader chooses or types — the one field in this product whose value must NOT come from any list |
| `authPasswordLabel` | free text | /signup · components/auth/IdleLockOverlay | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `bcpRpoHours` | free text | /bcp-dr-plans | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `bcpRtoHours` | free text | /bcp-dr-plans | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `brResolutionNoteAria` | free text | components/finance/ReconciliationControls | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `calHolidayEndReasonLabel` | free text | components/calendar/HolidayCalendars | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `calHolidayNameArLabel` | free text | components/calendar/HolidayCalendars | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `calHolidayNameEnLabel` | free text | components/calendar/HolidayCalendars | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `calWeekReasonLabel` | free text | /settings/working-calendar | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `cdEvidenceRefLabel` | free text | components/client-decision/ClientDecisionSection | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `cdNotesLabel` | free text | components/client-decision/ClientDecisionSection | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `claimCauseCategoryLabel` | pick-list ✓ | components/claim/NotifyClaimForm | 7g — the reporting CATEGORY beside the narrative, read from `GET /reference-data/loss-causes`. ⚠️ OPTIONAL where the narrative is required, which is the right way round: a required category would turn a reporting convenience into a reason a loss cannot be notified at all |
| `claimCauseOfLossLabel` | free text | components/claim/NotifyClaimForm | 7g — the NARRATIVE, which stays free text and stays REQUIRED. It is HIGHLY_CONFIDENTIAL by classification — `claim.config.ts` records that it «may describe a medical event or name an injured person», which is why the audit snapshot stores its PRESENCE and never its content. ⛔ No closed list can hold that sentence, and a cause nobody listed goes here |
| `claimEstimatedLossLabel` | free text | components/claim/NotifyClaimForm | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `claimLocationLabel` | free text | components/claim/NotifyClaimForm | a place or a description this office writes about one record. ⚠️ `claimLocationLabel` is where a loss happened — an address, not a city: 7c picks the GOVERNORATE on the fields that ask for one, and an address field that forced a governorate would lose the rest of it |
| `claimThirdPartyContact` | free text | components/claim/NotifyClaimForm | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `claimThirdPartyName` | free text | components/claim/NotifyClaimForm | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `claimsQueueAlertOnlyLabel` | pick-list ✓ | /claims | already a pick-list — ⚠️ its options are LITERAL, so the list is frozen in a release rather than maintained as reference data (row 7 sub-point 2) |
| `claimsQueueSearchLabel` | free text | /claims | a SEARCH box, not a stored field — it holds whatever the reader is looking for, and a closed list would make it impossible to search for anything not already in the data |
| `coiRegDisclosureLabel` | free text | components/security/ConflictOfInterestRegister | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `commChannelLabel` | pick-list ✓ | /communications | already a pick-list, fed from data |
| `commMessageLabel` | free text | /communications | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `commOpportunityLabel` | pick-list ✓ | /communications | already a pick-list, fed from data |
| `commSubjectLabel` | free text | /communications | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `commonReasonLabel` | free text | /provider-offices | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `commonSearch` | free text | /insurance-programs · /invoices · /leads · /opportunities … | a SEARCH box, not a stored field — it holds whatever the reader is looking for, and a closed list would make it impossible to search for anything not already in the data |
| `commonTransferReasonLabel` | free text | components/transfer/TransferOwnerAction | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `commonTransferToEmployeeLabel` | pick-list ✓ | components/transfer/TransferOwnerAction | already a pick-list, fed from data |
| `complaintsActionLabel` | free text | /complaints | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `complaintsCategoryLabel` | pick-list ✓ | /complaints | already a pick-list, fed from data |
| `complaintsEscalationReasonLabel` | free text | /complaints | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `complaintsIssueLabel` | free text | /complaints | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `complaintsResolutionLabel` | free text | /complaints | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `consDataSubjectKindLabel` | pick-list ✓ | /consent | already a pick-list — ⚠️ its options are LITERAL, so the list is frozen in a release rather than maintained as reference data (row 7 sub-point 2) |
| `consDecisionLabel` | pick-list ✓ | /consent | already a pick-list — ⚠️ its options are LITERAL, so the list is frozen in a release rather than maintained as reference data (row 7 sub-point 2) |
| `consPurposeLabel` | pick-list ✓ | /consent | already a pick-list, fed from data |
| `correct-address` | free text | components/customer/CustomerContactCorrection | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `correct-dsr` | free text | components/customer/CustomerContactCorrection | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `correct-email` | free text | components/customer/CustomerContactCorrection | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `correct-identifiers-dsr` | free text | components/customer/CustomerIdentifierCorrection | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `correct-identifiers-reason` | free text | components/customer/CustomerIdentifierCorrection | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `correct-nationality-text` | free text | components/customer/CustomerIdentifierCorrection | 7f's free-text FALLBACK for a nationality, kept for an empty register — the `bankName` call. ⛔ It keeps `maxLength={2}`, the pattern and the upper-casing, because on this branch it IS the old box |
| `correct-phone` | free text | components/customer/CustomerContactCorrection | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `correct-reason` | free text | components/customer/CustomerContactCorrection | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `crateInsurerLabel` | pick-list ✓ | components/finance/CommissionRateForm | already a pick-list, fed from data |
| `crateLineLabel` | pick-list ✓ | components/finance/CommissionRateForm | the office's own insurance lines, read from `OfficeInsuranceLine` — a `Select` already |
| `crateRateAria` | free text | components/finance/CommissionRateForm | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `crateVatAria` | free text | components/finance/CommissionRateForm | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `crmWhatHappened` | free text | /crm | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `cust-nationality-text` | free text | components/customer/CustomerOnboardingWizard | 7f's free-text FALLBACK for a nationality, kept for an empty register — the `bankName` call. ⛔ It keeps `maxLength={2}`, the pattern and the upper-casing, because on this branch it IS the old box |
| `customerFieldContactEmail` | free text | components/customer/CustomerOnboardingWizard | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `customerFieldContactPhone` | free text | components/customer/CustomerOnboardingWizard | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `customerFieldFamilyName` | free text | components/customer/CustomerOnboardingWizard | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `customerFieldGivenName` | free text | components/customer/CustomerOnboardingWizard | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `customerFieldNationalId` | free text | components/customer/CustomerOnboardingWizard | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `customerFieldNatureOfBusiness` | free text | components/customer/CustomerOnboardingWizard | a place or a description this office writes about one record. ⚠️ `claimLocationLabel` is where a loss happened — an address, not a city: 7c picks the GOVERNORATE on the fields that ask for one, and an address field that forced a governorate would lose the rest of it |
| `customerFieldRegisteredAddress` | free text | components/customer/CustomerOnboardingWizard | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `customerWizardFatherNameOptionalLabel` | free text | components/customer/CustomerOnboardingWizard | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `customerWizardFileNameLabel` | free text | components/customer/CustomerOnboardingWizard | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `customerWizardGrandfatherNameOptionalLabel` | free text | components/customer/CustomerOnboardingWizard | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `customerWizardLegalNameLabel` | free text | components/customer/CustomerOnboardingWizard | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `customerWizardRegistrationNumberLabel` | free text | components/customer/CustomerOnboardingWizard | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `customerWizardStorageRefLabel` | free text | components/customer/CustomerOnboardingWizard | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `customerWizardTaxRegLabel` | free text | components/customer/CustomerOnboardingWizard | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `customersSearchLabel` | free text | /customers | a SEARCH box, not a stored field — it holds whatever the reader is looking for, and a closed list would make it impossible to search for anything not already in the data |
| `cycle-label` | free text | components/access-recertification/StartCyclePanel | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `dashInsuranceLineLabel` | pick-list ✓ | /dashboards/claims · /dashboards/financial · /dashboards/policy · /dashboards/sales | the office's own insurance lines, read from `OfficeInsuranceLine` — a `Select` already |
| `dashPeriodLabel` | free text | /dashboards/policy · /dashboards/sales | a PERIOD, which `MonthInput`/`DateField` own — `check:native-date-inputs` is that field's gate, at budget zero, and a second answer here would be a second rule for one control |
| `dashPeriodLabelPlaceholder` | free text | /dashboards/insurer-employee-performance | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `declaredActsFilterArticle` | pick-list ✓ | /declared-acts | already a pick-list, fed from data |
| `docColClassification` | pick-list ✓ | /documents | already a pick-list, fed from data |
| `docFileName` | free text | /documents | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `docStorageReference` | free text | /documents | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `dpoAssignNameLabel` | free text | components/admin/DpoAssignmentSection | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `dpoAssignReasonLabel` | free text | components/admin/DpoAssignmentSection | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `dpolRenewalWindowLabel` | free text | /dashboards/policy | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `dsaChannelLabel` | pick-list ✓ | components/pdpl/DataSharingControls | already a pick-list, fed from data |
| `dsaClassificationLabel` | pick-list ✓ | components/pdpl/DataSharingControls | already a pick-list, fed from data |
| `dsaDescriptionLabel` | free text | components/pdpl/DataSharingControls | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `dsrChannelLabel` | pick-list ✓ | /dsr | already a pick-list, fed from data |
| `dsrRequestTextLabel` | free text | /dsr | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `dsrRetentionRefPlaceholder` | free text | components/pdpl/DsrRowActions | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `dsrTextPlaceholder` | free text | components/pdpl/DsrRowActions | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `dsrTypeLabel` | pick-list ✓ | /dsr | already a pick-list, fed from data |
| `dutyModeReasonLabel` | free text | components/admin/DutySegregationScreen | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `emailMailboxLabel` | free text | /settings/email | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `emailProviderLabel` | pick-list ✓ | /settings/email | already a pick-list, fed from data |
| `emailRedirectLabel` | free text | /settings/email | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `emailTenantLabel` | free text | /settings/email | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `empAccountEmail` | free text | /employees | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `empBranch` | pick-list ✓ | /employees | already a pick-list, fed from data |
| `empDepartment` | pick-list ✓ | /employees | already a pick-list, fed from data |
| `empFamilyName` | free text | /employees | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `empFamilyNameEn` | free text | /employees | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `empFatherName` | free text | /employees | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `empFatherNameEn` | free text | /employees | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `empGivenName` | free text | /employees | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `empGivenNameEn` | free text | /employees | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `empGrandfatherName` | free text | /employees | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `empGrandfatherNameEn` | free text | /employees | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `empLicensedRole` | pick-list | /employees | the licensed roles article 3 names, which is a closed legal set rather than a job title |
| `empNationalId` | free text | /employees | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `empPosition` | free text | /employees | the person's own job title, which is the office's to write — distinct from `empLicensedRole`, the legal capacity beside it |
| `empRegistrationType` | pick-list ✓ | /employees | already a pick-list — ⚠️ its options are LITERAL, so the list is frozen in a release rather than maintained as reference data (row 7 sub-point 2) |
| `empRevealReasonLabel` | free text | components/employee/EmployeeRevealSearch | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `empRevealSearchLabel` | free text | components/employee/EmployeeRevealSearch | a SEARCH box, not a stored field — it holds whatever the reader is looking for, and a closed list would make it impossible to search for anything not already in the data |
| `empTempPassword` | free text | /employees | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `endorsementCancellationReasonLabel` | free text | components/policy/EndorsementSection | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `endorsementPremiumUnsigned` | free text | components/policy/EndorsementSection | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `execInsuranceLine` | pick-list ✓ | /dashboards/executive | the office's own insurance lines, read from `OfficeInsuranceLine` — a `Select` already |
| `iafAuditPeriodFieldLabel` | free text | components/compliance/AuditFindingControls | a PERIOD, which `MonthInput`/`DateField` own — `check:native-date-inputs` is that field's gate, at budget zero, and a second answer here would be a second rule for one control |
| `iafFindingLabel` | free text | components/compliance/AuditFindingControls | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `iafRemediationActionLabel` | free text | components/compliance/AuditFindingControls | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `iassetColClassification` | pick-list ✓ | /information-assets | already a pick-list, fed from data |
| `iassetColName` | free text | /information-assets | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `iassetColType` | pick-list ✓ | /information-assets | already a pick-list, fed from data |
| `impFieldNationality` | pick-list ✓ | components/customer/CustomerIdentifierCorrection · components/customer/CustomerOnboardingWizard | 7f — ISO 3166-1's 249, read from `GET /reference-data/countries` and named in Arabic from CLDR through Node's own ICU. 🔴 It was TWO LETTERS a reader had to KNOW, over a register holding ONE row: `Country` carried Jordan and nothing else. ⚠️ The option shows the name and the code, because the code is the value the column's `^[A-Z]{2}$` CHECK stores |
| `incColSeverity` | pick-list ✓ | /incidents | already a pick-list, fed from data |
| `incContainDescLabel` | free text | /incidents | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `incDataCategoriesLabel` | free text | /incidents | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `incDescriptionLabel` | free text | /incidents | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `incRootCauseAria` | free text | /incidents | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `incSubjectsEstimateLabel` | free text | /incidents | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `incTitleLabel` | free text | /incidents | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `insDetailRatingAgencyLabel` | pick-list ✓ | components/insurer/InsurerEditPanel | 7i — the AGENCY and then that agency's own scale, read from `GET /reference-data/rating-scales`. 🔴 And the sharper half: `Insurer.ratingAgencyId` existed, the update DTO accepted it and NO SCREEN rendered a control for it (measured 2026-12-16) — so every rating was a bare symbol with nothing saying whose scale it is, and an «A» from AM Best is its THIRD grade where S&P's is its SIXTH. ⛔ The grade picker is empty until an agency is chosen |
| `insDetailRatingLabel` | pick-list ✓ | components/insurer/InsurerEditPanel | 7i — the AGENCY and then that agency's own scale, read from `GET /reference-data/rating-scales`. 🔴 And the sharper half: `Insurer.ratingAgencyId` existed, the update DTO accepted it and NO SCREEN rendered a control for it (measured 2026-12-16) — so every rating was a bare symbol with nothing saying whose scale it is, and an «A» from AM Best is its THIRD grade where S&P's is its SIXTH. ⛔ The grade picker is empty until an agency is chosen |
| `insDetailStructureLabel` | pick-list ✓ | components/insurer/InsurerEditPanel | already a pick-list, fed from data |
| `insDirLineLabel` | pick-list ✓ | /insurer-directory | already a pick-list, fed from data |
| `insDirSearchLabel` | free text | /insurer-directory | a SEARCH box, not a stored field — it holds whatever the reader is looking for, and a closed list would make it impossible to search for anything not already in the data |
| `insFilterAll` | pick-list ✓ | /insurers | already a pick-list — ⚠️ its options are LITERAL, so the list is frozen in a release rather than maintained as reference data (row 7 sub-point 2) |
| `insLinesLabel` | pick-list ✓ | components/insurer/InsurerEditPanel | already a pick-list, fed from data |
| `insSearchLabel` | free text | /insurers | a SEARCH box, not a stored field — it holds whatever the reader is looking for, and a closed list would make it impossible to search for anything not already in the data |
| `ipPeriodOptionalLabel` | free text | /employee-performance · /insurer-performance | a PERIOD, which `MonthInput`/`DateField` own — `check:native-date-inputs` is that field's gate, at budget zero, and a second answer here would be a second rule for one control |
| `kbBodyArLabel` | free text | /knowledge-base | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `kbBodyEn` | free text | /knowledge-base | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `kbColCategory` | pick-list ✓ | /knowledge-base | already a pick-list, fed from data |
| `kbTitleAr` | free text | /knowledge-base | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `kbTitleEn` | free text | /knowledge-base | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `leadsColSource` | pick-list ✓ | /leads | already a pick-list, fed from data |
| `leadsConsentTextVersionLabel` | free text | components/lead/LeadIntakeForm | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `leadsEmailLabel` | free text | components/lead/LeadIntakeForm | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `leadsExclusionReasonLabel` | pick-list ✓ | /leads | already a pick-list, fed from data |
| `leadsFullNameLabel` | free text | components/lead/LeadIntakeForm | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `leadsPhoneLabel` | free text | components/lead/LeadIntakeForm | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `leadsStaleSettingLabel` | free text | components/admin/LeadStaleThresholdSection | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `legalValuesCode` | free text | /provider-legal-values | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `legalValuesColArticle` | free text | /provider-legal-values | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `legalValuesColPage` | free text | /provider-legal-values | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `legalValuesInstrument` | free text | /provider-legal-values | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `legalValuesKind` | pick-list ✓ | /provider-legal-values | already a pick-list, fed from data |
| `legalValuesName` | free text | /provider-legal-values | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `legalValuesNote` | free text | /provider-legal-values | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `legalValuesValue` | free text | /provider-legal-values | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `lineAdminCategory` | pick-list ✓ | components/admin/InsuranceLineControls | already a pick-list — ⚠️ its options are LITERAL, so the list is frozen in a release rather than maintained as reference data (row 7 sub-point 2) |
| `lineAdminNameAr` | free text | components/admin/InsuranceLineControls | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `lineAdminNameEn` | free text | components/admin/InsuranceLineControls | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `nadReviewReasonLabel` | free text | components/needs-assessment/NeedsAssessmentReviewPanel | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `nanNewProfileSite` | free text | /needs-assessments/new | a place or a description this office writes about one record. ⚠️ `claimLocationLabel` is where a loss happened — an address, not a city: 7c picks the GOVERNORATE on the fields that ask for one, and an address field that forced a governorate would lose the rest of it |
| `nanPriorClaims` | free text | /needs-assessments/new | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `officeValuesNote` | free text | /office-legal-values | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `officeValuesReference` | free text | /office-legal-values | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `officeValuesValue` | free text | /office-legal-values | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `opClaimsHistoryLabel` | free text | /operational-pi-risk | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `opEventDescriptionLabel` | free text | /operational-pi-risk | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `opEventPolicyIdLabel` | pick-list ✓ | /operational-pi-risk | already a pick-list, fed from data |
| `opMitigationActionLabel` | free text | /operational-pi-risk | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `opPiCoverageLimitLabel` | free text | /operational-pi-risk | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `opPiInsurerLabel` | pick-list | /operational-pi-risk | a company this office deals with — `Insurer` is a register it keeps, so the name is a lookup rather than a typed string |
| `opRiskDescriptionLabel` | free text | /operational-pi-risk | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `opRiskTypeLabel` | pick-list ✓ | /operational-pi-risk | already a pick-list, fed from data |
| `ownerId` | free text | /consent | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `pcAccountLabel` | free text | /payment-channels | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `pcBankNameLabel` | pick-list ✓ | /payment-channels | the office's own bank reference table, read from the api (`GET /reference-data/banks`, message 71 item 8) |
| `pcChannelTypeLabel` | pick-list ✓ | /payment-channels | already a pick-list, fed from data |
| `pcLabelLabel` | free text | /payment-channels | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `pcOwnerFieldLabel` | pick-list ✓ | /payment-channels | already a pick-list — ⚠️ its options are LITERAL, so the list is frozen in a release rather than maintained as reference data (row 7 sub-point 2) |
| `pnTextArLabel` | free text | /privacy-notices | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `pnTextEnLabel` | free text | /privacy-notices | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `pnTouchpointLabel` | pick-list ✓ | /privacy-notices | already a pick-list, fed from data |
| `policiesSearchLabel` | free text | /policies | a SEARCH box, not a stored field — it holds whatever the reader is looking for, and a closed list would make it impossible to search for anything not already in the data |
| `policy-search` | free text | components/ui/Field | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `policyDeliveryRecipientLabel` | free text | components/policy/PolicySection | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `policyDocFileNamePlaceholder` | free text | components/policy/PolicySection | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `policyDocStorageRefPlaceholder` | free text | components/policy/PolicySection | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `policyExtensionsLabel` | free text | components/policy/PolicySection | a term of THIS contract, copied from the policy the insurer issued. ⚠️ Recorded for module 6 rather than picked: decision 175 puts the sums insured, the perils and the extensions on the QUOTE so policy checking can compare them, and «الأخطار والتوسعات قوائم» is that module's own note — a list invented here would be a second vocabulary for the same terms |
| `policyIssuedPremiumLabel` | free text | components/policy/PolicySection | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `policyLimitsLabel` | free text | components/policy/PolicySection | a term of THIS contract, copied from the policy the insurer issued. ⚠️ Recorded for module 6 rather than picked: decision 175 puts the sums insured, the perils and the extensions on the QUOTE so policy checking can compare them, and «الأخطار والتوسعات قوائم» is that module's own note — a list invented here would be a second vocabulary for the same terms |
| `policyNamedPerilsLabel` | free text | components/policy/PolicySection | a term of THIS contract, copied from the policy the insurer issued. ⚠️ Recorded for module 6 rather than picked: decision 175 puts the sums insured, the perils and the extensions on the QUOTE so policy checking can compare them, and «الأخطار والتوسعات قوائم» is that module's own note — a list invented here would be a second vocabulary for the same terms |
| `policyPolicyNumberLabel` | free text | components/policy/PolicySection | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `policySumsInsuredLabel` | free text | components/policy/PolicySection | a term of THIS contract, copied from the policy the insurer issued. ⚠️ Recorded for module 6 rather than picked: decision 175 puts the sums insured, the perils and the extensions on the QUOTE so policy checking can compare them, and «الأخطار والتوسعات قوائم» is that module's own note — a list invented here would be a second vocabulary for the same terms |
| `prosnActivity` | free text | components/prospect/ProspectConversionForm | the company's own description of what it does — the sector beside it is the classification |
| `prosnBusinessSize` | pick-list ✓ | components/prospect/ProspectConversionForm | 7b — the four size bands, read from `GET /reference-data/business-sizes`, which is gated on this screen's own two codes (170/1). ⛔ Their THRESHOLDS are not ours: the products instruction art. 2/ب defers the definition of «المتناهية الصغر» and «الصغيرة» to Central Bank circular 2513/3/28 of 3/2/2026, which is not in this repository — so each band's DESCRIPTION carries that sentence and is shown as the option's detail line, and no headcount is invented. ⚠️ Falls back to free text on an empty register (the `bankName` call), and the stored value stays the NAME because the column holds free text on existing rows |
| `prosnCompanyName` | free text | components/prospect/ProspectConversionForm | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `prosnContactPerson` | free text | components/prospect/ProspectConversionForm | a person's or a company's own name, or their contact details — the thing a register exists to record, and no published list contains it |
| `prosnExpectedPremium` | free text | components/prospect/ProspectConversionForm | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `prosnLocation` | pick-list ✓ | components/prospect/ProspectConversionForm | 7c — the twelve GOVERNORATES, read from `GET /reference-data/cities`. 🔴 The reason recorded for leaving this free was «a closed governorate list would drop العبدلي» — and العبدلي is an AREA of Amman, so the objection was to the wrong LEVEL of a two-level answer. ⟶ The governorate is picked and `prosnLocationArea` beside it stays typed. ⛔ Nothing is migrated: rows written before this hold a whole address here |
| `prosnLocationArea` | free text | components/prospect/ProspectConversionForm | 7c's SECOND LEVEL — the area, quarter or street. ⛔ This is the half that cannot be a list and is the whole reason the field was free text; only the level above it moved |
| `prosnProductsOfInterest` | pick-list | components/prospect/ProspectConversionForm | the insurance lines the prospect is interested in — `OfficeInsuranceLine` is the office's own vocabulary and this is the one field that asks for it in prose |
| `prosnSector` | pick-list ✓ | components/prospect/ProspectConversionForm | 7a — ISIC Rev.4 sections A-U, shipped before message 74 |
| `prospect-business-size-text` | pick-list ✓ | components/prospect/ProspectConversionForm | 7b — the four size bands, read from `GET /reference-data/business-sizes`. ⛔ Their THRESHOLDS are not ours: the products instruction art. 2/ب defers them to Central Bank circular 2513/3/28, so each band's description says so and no headcount is invented. ⚠️ This id is the FREE-TEXT FALLBACK the field keeps for an empty register — the `bankName` call, where a closed list over a register nobody populated is a field a reader cannot fill at all |
| `prospect-location-text` | free text | components/prospect/ProspectConversionForm | 7c's free-text FALLBACK for the governorate, kept for an empty register — the `bankName` call, where a closed list over a register nobody populated is a field a reader cannot fill at all |
| `quoteBiPeriodLabel` | free text | components/quotation/QuotationsSection | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `quoteCommissionRateLabel` | free text | components/quotation/QuotationsSection | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `quoteConditionsLabel` | free text | components/quotation/QuotationsSection | a term of THIS contract, copied from the policy the insurer issued. ⚠️ Recorded for module 6 rather than picked: decision 175 puts the sums insured, the perils and the extensions on the QUOTE so policy checking can compare them, and «الأخطار والتوسعات قوائم» is that module's own note — a list invented here would be a second vocabulary for the same terms |
| `quoteCurrencyLabel` | pick-list ✓ | components/quotation/QuotationsSection | 7e — ISO 4217, read from `GET /reference-data/currencies`. It was a three-letter box that upper-cased whatever was typed, so a quote could carry a currency the invoice cannot read back: the api's `^[A-Za-z]{3}$` accepts «ZZZ» as readily as «JOD». ⚠️ The option shows the CODE and the name, because the code is the value the api stores |
| `quoteDeductibleLabel` | free text | components/quotation/QuotationsSection | a term of THIS contract, copied from the policy the insurer issued. ⚠️ Recorded for module 6 rather than picked: decision 175 puts the sums insured, the perils and the extensions on the QUOTE so policy checking can compare them, and «الأخطار والتوسعات قوائم» is that module's own note — a list invented here would be a second vocabulary for the same terms |
| `quoteExclusionsLabel` | free text | components/quotation/QuotationsSection | a term of THIS contract, copied from the policy the insurer issued. ⚠️ Recorded for module 6 rather than picked: decision 175 puts the sums insured, the perils and the extensions on the QUOTE so policy checking can compare them, and «الأخطار والتوسعات قوائم» is that module's own note — a list invented here would be a second vocabulary for the same terms |
| `quoteLiabilityLimitLabel` | free text | components/quotation/QuotationsSection | a term of THIS contract, copied from the policy the insurer issued. ⚠️ Recorded for module 6 rather than picked: decision 175 puts the sums insured, the perils and the extensions on the QUOTE so policy checking can compare them, and «الأخطار والتوسعات قوائم» is that module's own note — a list invented here would be a second vocabulary for the same terms |
| `quoteNegotiationNotesLabel` | free text | components/quotation/QuotationsSection | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `quotePremiumLabel` | free text | components/quotation/QuotationsSection | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `rec-coi` | free text | components/recommendation/RecommendationSection | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `rec-rationale` | free text | components/recommendation/RecommendationSection | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `rec-threshold` | free text | components/recommendation/RecommendationSection | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `recFactorNoteLabel` | free text | components/recommendation/RecommendationSection | 7k's optional NOTE beside each factor's reason (167/12). ⛔ Free by design, and it is also the fallback: with no list the reason cannot be picked, and a drafting form that takes nothing at all is worse than one that takes the broker's sentence |
| `retrieve-category` | free text | /retention-disposal | a place or a description this office writes about one record. ⚠️ `claimLocationLabel` is where a loss happened — an address, not a city: 7c picks the GOVERNORATE on the fields that ask for one, and an address field that forced a governorate would lose the rest of it |
| `retrieve-note` | free text | /retention-disposal | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `retrieve-records` | free text | /retention-disposal | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `reveal-reason` | free text | /customers/[id] | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `rfqCommBodyLabel` | free text | /rfqs/[id] | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `rfqCommSubjectLabel` | free text | /rfqs/[id] | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `rfqDeclineNoteLabel` | free text | /rfqs/[id] | 7h's optional NOTE beside the reason — decision 167/12's «قائمة جاهزة … وملاحظة اختيارية». ⛔ Free by design: the reason is what a report groups by and this is what a person reads, which is why the ready list may stay short |
| `rfqDeclineReasonLabel` | pick-list ✓ | /rfqs/[id] | 7h — WHY an insurer declined, read from `GET /reference-data/decline-reasons`. 🔴 The product recorded the DECLINE and not the reason: `RFQInsurer` carried `status: DECLINED` and no column for why, so a broker could see that four companies had said no and nothing about whether they say no to THIS risk, this customer, or everything this quarter |
| `rpAnnualGrossProfit` | free text | components/risk-profile/RiskSurvey | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `rpAssetDescription` | free text | components/risk-profile/RiskSurvey | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `rpDeclaredValue` | free text | components/risk-profile/RiskSurvey | an identifier, a reference or a figure this office types from a document in front of it — not a value set anybody publishes |
| `rpPriorClaimsField` | free text | /risk-profiles | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `rpSiteLabelField` | free text | /risk-profiles | a place or a description this office writes about one record. ⚠️ `claimLocationLabel` is where a loss happened — an address, not a city: 7c picks the GOVERNORATE on the fields that ask for one, and an address field that forced a governorate would lose the rest of it |
| `secCurrentPasswordLabel` | free text | /settings/security | a credential the reader chooses or types — the one field in this product whose value must NOT come from any list |
| `slapCreateCalendar` | pick-list ✓ | components/sla/NewSlaPolicyForm | already a pick-list — ⚠️ its options are LITERAL, so the list is frozen in a release rather than maintained as reference data (row 7 sub-point 2) |
| `slapCreateCode` | free text | components/sla/NewSlaPolicyForm | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `slapCreateDescription` | free text | components/sla/NewSlaPolicyForm | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `slapCreateDuration` | free text | components/sla/NewSlaPolicyForm | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `slapCreateName` | free text | components/sla/NewSlaPolicyForm | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `slapCreateProcess` | pick-list ✓ | components/sla/NewSlaPolicyForm | the office's own insurance lines, read from `OfficeInsuranceLine` — a `Select` already |
| `slapCreateSourceDocument` | free text | components/sla/NewSlaPolicyForm | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `slapCreateSourceReference` | free text | components/sla/NewSlaPolicyForm | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `slapCreateSourceSection` | free text | components/sla/NewSlaPolicyForm | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `slapCreateSourceType` | pick-list ✓ | components/sla/NewSlaPolicyForm | already a pick-list, fed from data |
| `slapCreateUnit` | pick-list ✓ | components/sla/NewSlaPolicyForm | already a pick-list, fed from data |
| `slapCreateWorkflowState` | pick-list ✓ | components/sla/NewSlaPolicyForm | the office's own insurance lines, read from `OfficeInsuranceLine` — a `Select` already |
| `smCaseEscalateReason` | free text | components/screening/ScreeningCasePanel | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `smCaseNotePlaceholder` | free text | components/screening/ScreeningCasePanel | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `spPeriodOptionalLabel` | free text | /sales-performance | a PERIOD, which `MonthInput`/`DateField` own — `check:native-date-inputs` is that field's gate, at budget zero, and a second answer here would be a second rule for one control |
| `spTargetNewProspects` | free text | /sales-performance | an identifier or a figure this office types from a document in front of it — not a value set anybody publishes |
| `srDetailLabel` | free text | /service-requests | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `srOutcomeNoteLabel` | free text | components/customer-service/ServiceRequestActions | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `srTypeLabel` | pick-list ✓ | /service-requests | already a pick-list, fed from data |
| `tmDetailLabel` | free text | components/compliance/AlertControls | prose somebody writes about THIS case — a closed list would make two different situations share one sentence, which is the opposite of what a reason is for |
| `tmPatternLabel` | pick-list ✓ | components/compliance/AlertControls | already a pick-list, fed from data |
| `usrRoleToGrant` | pick-list ✓ | components/admin/UserAdminScreen | already a pick-list, fed from data |
| `venColName` | free text | /vendors | a person's or a company's own name — the thing a register exists to record, and no list contains it |
| `venColType` | pick-list ✓ | /vendors | already a pick-list, fed from data |
| `vendRiskTierField` | pick-list ✓ | /vendors/[id] | already a pick-list, fed from data |
