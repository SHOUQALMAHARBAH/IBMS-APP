# Tables whose rows refuse UPDATE or DELETE, and the identity they carry

Read from the test database: `pg_trigger`, `information_schema.columns`, `erasure_private.identity_column`. Links, ids and tables with no text column are left out. «Freeze the branch stamp» triggers are not counted: they freeze one id.

| Table | Refuses | Written over at the erasure (mode) | Text left standing, and why |
|---|---|---|---|
| `AuditLogEntry` | UPDATE + DELETE | — | `beforeValue`, `afterValue` — ids, dates, amounts and our own words since decision 240; rows written before it keep what they had and are not touched<br>`actorRoleNames` — the office’s name for a role<br>`entityType`, `entityId`, `action` — ours |
| `CentralBankComplaintsContact` | UPDATE + DELETE | — | `text` — the office’s or a colleague’s own<br>`source` — the office’s or a colleague’s own<br>`recordedByNameShown` — the office’s or a colleague’s own |
| `ClaimCompanyDecision` | UPDATE + DELETE | `companyReason` (TEXT), `correctionReason` (TEXT) | — |
| `ClaimCustomerNotice` | UPDATE + DELETE | `whatWasTold` (TEXT) | — |
| `ClaimPapersEvent` | UPDATE + DELETE | `note` (TEXT) | — |
| `ClaimReopening` | UPDATE + DELETE | `reason` (TEXT), `closedReason` (TEXT) | — |
| `ClaimRequiredPaper` | UPDATE + DELETE | — | `lineFamily` — the office’s or a colleague’s own<br>`title` — the office’s or a colleague’s own |
| `ClaimResponsibleChange` | UPDATE + DELETE | `reason` (TEXT) | — |
| `CompanyQuotationDraft` | UPDATE + DELETE | — | `quotationNumber` — the office’s or a colleague’s own<br>`sumsInsured` — the office’s or a colleague’s own<br>`namedPerils` — the office’s or a colleague’s own<br>`extensions` — the office’s or a colleague’s own<br>`limits` — the office’s or a colleague’s own<br>`exclusions` — the office’s or a colleague’s own<br>`conditions` — the office’s or a colleague’s own<br>`amendmentReason` — the office’s or a colleague’s own<br>`returnReason` — the office’s or a colleague’s own |
| `CompanyRequestNote` | UPDATE + DELETE | — | `body` — the office’s or a colleague’s own |
| `Complaint` | DELETE | `issue` (TEXT), `resolution` (TEXT), `complainantContact` (NULL), `complainantName` (NULL), `complainantRelation` (NULL) | `category` — one of our own words or codes: a state, a kind, a currency, a field's or a table's name |
| `ComplaintLevelMove` | UPDATE + DELETE | `note` (TEXT) | `paperReference` — the number of a contract or of a payment: it points at the paper, and the figures stay (decision 239) |
| `ConflictOfInterestRegisterEntry` | UPDATE + DELETE | — | `disclosure` — the office’s or a colleague’s own |
| `ConsentTextVersion` | UPDATE + DELETE | — | `purposeAr` — the office’s or a colleague’s own<br>`purposeEn` — the office’s or a colleague’s own<br>`dataCategoriesAr` — the office’s or a colleague’s own<br>`dataCategoriesEn` — the office’s or a colleague’s own<br>`sharingPartiesAr` — the office’s or a colleague’s own<br>`sharingPartiesEn` — the office’s or a colleague’s own<br>`publishedByNameShown` — the office’s or a colleague’s own |
| `Customer` | UPDATE | `legalName` (NAME), `registrationNumber` (NULL), `nationalIdEnc` (NULL), `taxRegistrationNumber` (NULL), `registeredAddress` (NULL), `natureOfBusiness` (NULL), `contactPhoneEnc` (NULL), `contactEmailEnc` (NULL), `givenName` (NULL), `fatherName` (NULL), `grandfatherName` (NULL), `familyName` (NULL), `nationality` (NULL), `placeOfBirth` (NULL), `passportNumberEnc` (NULL), `passportNumberKey` (NULL), `currentAddress` (NULL), `permanentAddress` (NULL), `relationshipPurpose` (NULL), `country` (NULL), `establishmentNationalNumber` (NULL), `seniorManagementNames` (LIST), `noBeneficialOwnerReason` (TEXT), `nationalIdKey` (NULL) | — |
| `CustomerDeparture` | UPDATE + DELETE | `note` (TEXT) | — |
| `CustomerPepDeclaration` | UPDATE + DELETE | `position` (TEXT) | — |
| `CustomerReturn` | UPDATE + DELETE | `reason` (TEXT) | — |
| `CustomerScreeningNotDoneReason` | UPDATE + DELETE | `reason` (TEXT) | — |
| `DataProtectionOfficerCondition` | UPDATE + DELETE | — | `evidence` — the office’s or a colleague’s own |
| `DataSubjectRequestOutcome` | UPDATE + DELETE | `reason` (TEXT) | `outcome` — one of our own words or codes: a state, a kind, a currency, a field's or a table's name<br>`touched` — one of our own words or codes: a state, a kind, a currency, a field's or a table's name |
| `DataTransferRecord` | UPDATE + DELETE | — | `dataCategories` — the name of a line, a kind of property or a category, from the office's or the shared list<br>`sentBoxLabels` — the name of a line, a kind of property or a category, from the office's or the shared list |
| `DeclaredAct` | UPDATE + DELETE | `reason` (TEXT), `transactionRef` (TEXT) | `articleRef` — the office’s or a colleague’s own<br>`articleTextShown` — the office’s or a colleague’s own<br>`acknowledgementTextShown` — the office’s or a colleague’s own<br>`responsibilitySentence` — the office’s or a colleague’s own<br>`permissionCode` — the office’s or a colleague’s own<br>`entity` — the office’s or a colleague’s own<br>`actorNameShown` — the office’s or a colleague’s own<br>`networkAddress` — the office’s or a colleague’s own |
| `DisposalBatch` | UPDATE | — | `method` — our own word |
| `DisposalBatchItem` | UPDATE + DELETE | `cancelReason` (TEXT) | `executedSummary` — a digest, a key of the file store, or counts the function itself writes |
| `DocumentContent` | UPDATE + DELETE | bytes emptied by `empty_files` | `contentType` — the kind of the file<br>`sha256` — a digest of the file; it proves which file stood there and gives nothing back<br>`issuedFactsSha256` — a digest |
| `DpiaAssessment` | UPDATE + DELETE | — | `controllerName` — the office’s or a colleague’s own<br>`subject` — the office’s or a colleague’s own<br>`controllerPhones` — the office’s or a colleague’s own<br>`controllerEmail` — the office’s or a colleague’s own<br>`officerName` — the office’s or a colleague’s own<br>`officerPhones` — the office’s or a colleague’s own<br>`officerEmail` — the office’s or a colleague’s own<br>`need` — the office’s or a colleague’s own<br>`processingNature` — the office’s or a colleague’s own<br>`processingScope` — the office’s or a colleague’s own<br>`processingContext` — the office’s or a colleague’s own<br>`processingPurposes` — the office’s or a colleague’s own<br>`consultation` — the office’s or a colleague’s own<br>`complianceProcedures` — the office’s or a colleague’s own |
| `DpiaMeasure` | UPDATE + DELETE | — | `riskNature` — the office’s or a colleague’s own<br>`measures` — the office’s or a colleague’s own |
| `DpiaRisk` | UPDATE + DELETE | — | `description` — the office’s or a colleague’s own |
| `DpiaSignature` | UPDATE + DELETE | — | `nameShown` — the office’s or a colleague’s own<br>`jobShown` — the office’s or a colleague’s own<br>`notes` — the office’s or a colleague’s own<br>`summary` — the office’s or a colleague’s own |
| `EmployeeHandOver` | UPDATE + DELETE | — | `fromNameShown` — the office’s or a colleague’s own<br>`toNameShown` — the office’s or a colleague’s own<br>`reason` — the office’s or a colleague’s own<br>`moved` — the office’s or a colleague’s own |
| `EmployeeYearlyDeclaration` | UPDATE + DELETE | — | `note` — the office’s or a colleague’s own<br>`textShown` — the office’s or a colleague’s own |
| `ErasedRecord` | UPDATE + DELETE | — | `kind` — our own word |
| `GateApplication` | UPDATE + DELETE | — | `applicationReference` — the number of a contract or of a payment: it points at the paper, and the figures stay (decision 239)<br>`sentByName` — the name of a colleague, of a company's employee, of the office or of another broker<br>`openedByName` — the name of a colleague, of a company's employee, of the office or of another broker |
| `GateApplicationResponse` | UPDATE + DELETE | — (corrected 2026-12-30: the company’s own copy, never written over) | `respondedByName` — the name of a colleague, of a company's employee, of the office or of another broker |
| `GateInformationRequest` | UPDATE + DELETE | — (corrected 2026-12-30: the company’s own copy, never written over) | `askedByName` — the name of a colleague, of a company's employee, of the office or of another broker<br>`answeredByName` — the name of a colleague, of a company's employee, of the office or of another broker |
| `GateQuotation` | UPDATE + DELETE | — (corrected 2026-12-30: the company’s own copy, never written over) | `quotationNumber` — the number of a contract or of a payment: it points at the paper, and the figures stay (decision 239)<br>`currency` — one of our own words or codes: a state, a kind, a currency, a field's or a table's name<br>`sumsInsured` — figures of the cover by coverage key<br>`namedPerils` — figures of the cover by coverage key<br>`extensions` — figures of the cover by coverage key<br>`limits` — figures of the cover by coverage key<br>`approvedByName` — the name of a colleague, of a company's employee, of the office or of another broker |
| `GateRequest` | UPDATE + DELETE | — (corrected 2026-12-30: the company’s own copy, never written over) | `requestNumber` — the number of a contract or of a payment: it points at the paper, and the figures stay (decision 239)<br>`officeNameAr` — the name of a colleague, of a company's employee, of the office or of another broker<br>`officeNameEn` — the name of a colleague, of a company's employee, of the office or of another broker<br>`insuranceLineCode` — the name of a line, a kind of property or a category, from the office's or the shared list<br>`insuranceLineNameAr` — the name of a line, a kind of property or a category, from the office's or the shared list<br>`insuranceLineNameEn` — the name of a line, a kind of property or a category, from the office's or the shared list<br>`formTitle` — the name of a line, a kind of property or a category, from the office's or the shared list<br>`sentByName` — the name of a colleague, of a company's employee, of the office or of another broker |
| `GateRequestEvent` | UPDATE + DELETE | — (corrected 2026-12-30: the company’s own copy, never written over) | `actorName` — the name of a colleague, of a company's employee, of the office or of another broker |
| `IncidentNotice` | UPDATE + DELETE | — | `channel` — the office’s or a colleague’s own<br>`text` — the office’s or a colleague’s own |
| `InsuranceApplication` | UPDATE + DELETE | — | `applicationReference` — the number of a contract or of a payment: it points at the paper, and the figures stay (decision 239) |
| `InsuranceApplicationCorrection` | UPDATE + DELETE | `reason` (TEXT) | — |
| `InsuranceApplicationResponse` | UPDATE + DELETE | `note` (TEXT) | — |
| `InsurerAgreement` | UPDATE + DELETE | — | `agreementReference` — the office’s or a colleague’s own<br>`signedFileRef` — the office’s or a colleague’s own<br>`changeNote` — the office’s or a colleague’s own<br>`suspensionNote` — the office’s or a colleague’s own |
| `InsurerConcentrationReason` | UPDATE + DELETE | — | `reason` — the office’s or a colleague’s own |
| `InsurerProductReference` | UPDATE + DELETE | — | `referenceNumber` — the office’s or a colleague’s own |
| `LicenseRenewalDeclaration` | UPDATE + DELETE | — | `declarationTextShown` — the office’s or a colleague’s own<br>`permissionCode` — the office’s or a colleague’s own<br>`actorNameShown` — the office’s or a colleague’s own<br>`networkAddress` — the office’s or a colleague’s own |
| `LicenseWindDownArrangement` | UPDATE + DELETE | `note` (TEXT) | `otherBrokerName` — the name of a colleague, of a company's employee, of the office or of another broker<br>`otherBrokerLicenseNumber` — the name of a colleague, of a company's employee, of the office or of another broker |
| `Mandate` | UPDATE + DELETE | `textShown` (TEXT), `customerNameShown` (NAME) | `officeNameShown` — the name of a colleague, of a company's employee, of the office or of another broker<br>`createdByNameShown` — the name of a colleague, of a company's employee, of the office or of another broker |
| `MandateEvent` | UPDATE + DELETE | `note` (TEXT) | `actorNameShown` — the name of a colleague, of a company's employee, of the office or of another broker |
| `MandateLine` | UPDATE + DELETE | — | `nameShown` — the name of a line, a kind of property or a category, from the office's or the shared list |
| `MandateTextVersion` | UPDATE + DELETE | — | `bodyAr` — the office’s or a colleague’s own<br>`publishedByNameShown` — the office’s or a colleague’s own |
| `MoneyMovement` | UPDATE + DELETE | — | `currency` — one of our own words or codes: a state, a kind, a currency, a field's or a table's name<br>`rateSource` — where a rate was read, not who paid |
| `OwnerTransfer` | UPDATE + DELETE | `reason` (TEXT) | — |
| `Quotation` | UPDATE + DELETE | `negotiationNotes`, `exclusions`, `conditions` (TEXT) | `currency` — one of our own words or codes: a state, a kind, a currency, a field's or a table's name<br>`limits` — figures of the cover by coverage key<br>`extensions` — figures of the cover by coverage key<br>`namedPerils` — figures of the cover by coverage key<br>`sumsInsured` — figures of the cover by coverage key<br>`quotationNumber` — the number of a contract or of a payment: it points at the paper, and the figures stay (decision 239) |
| `QuotationLetter` | UPDATE + DELETE | `bodyText` (TEXT) | — |
| `QuotationValidityConfirmation` | UPDATE + DELETE | `confirmedByName` (NAME), `note` (TEXT) | — |
| `RecordHistoryText` | UPDATE + DELETE | whole text emptied | `entityType` — one of our own words or codes: a state, a kind, a currency, a field's or a table's name<br>`field` — one of our own words or codes: a state, a kind, a currency, a field's or a table's name |
| `RegulatorCorrespondence` | UPDATE + DELETE | — | `referenceNumber` — the office’s or a colleague’s own<br>`subject` — the office’s or a colleague’s own<br>`summary` — the office’s or a colleague’s own |
| `RegulatorSubmission` | UPDATE + DELETE | — | `note` — the office’s or a colleague’s own |
| `RetentionArchiveRetrieval` | UPDATE + DELETE | `note` (TEXT) | `recordCategory` — the name of a line, a kind of property or a category, from the office's or the shared list |
| `RfqArticle15DExemption` | UPDATE + DELETE | — | `chosenByNameShown` — the name of a colleague, of a company's employee, of the office or of another broker |
| `RiskRatingReview` | UPDATE + DELETE | `reason` (TEXT) | — |
| `ScreeningOperationWarning` | UPDATE + DELETE | `reason` (TEXT) | `entityType` — one of our own words or codes: a state, a kind, a currency, a field's or a table's name<br>`conditions` — one of our own words or codes: a state, a kind, a currency, a field's or a table's name |
| `ScreeningResult` | UPDATE | — | `listSource` — one of our own words or codes: a state, a kind, a currency, a field's or a table's name<br>`datasetVersion` — one of our own words or codes: a state, a kind, a currency, a field's or a table's name<br>`listAgeFindings` — one of our own words or codes: a state, a kind, a currency, a field's or a table's name<br>`trigger` — one of our own words or codes: a state, a kind, a currency, a field's or a table's name |
| `ServiceRequestResponsibleChange` | UPDATE + DELETE | `reason` (TEXT) | — |
| `SuspicionReportEvent` | UPDATE + DELETE | — | `kind` — one of our own words or codes: a state, a kind, a currency, a field's or a table's name |

No text column at all: `BrokerRelationLine`, `CoBrokeragePaper`, `LeadStageTransition`, `OrganizationCapitalSplit`, `RecordDeletionNotice`, `ReplacedMedicalReport`, `SoleBrokerAppointment`.

## Left standing on purpose

| Column | Why |
|---|---|
| `Claim.insurerClaimReference`, `Receipt.reference`, `CommissionLedgerEntry.paymentReference`, `ClientFundsLedgerEntry.reference` | typed by hand and meant for a paper's number (question 37) |
| `CompanyQuotationDraft`, `CompanyRequestNote` | the insurance company's own notes; the office's erasure does not reach them (question 11) |
| `IncidentReport`, `IncidentNotice`, `DataSharingApproval`, `ProfessionalIndemnityRiskEvent` | the office's papers, with no link to a customer |
| `Lead`, `CustomerOnboardingDraft` of somebody who never became a customer | the erasure starts from a customer (question 35) |
