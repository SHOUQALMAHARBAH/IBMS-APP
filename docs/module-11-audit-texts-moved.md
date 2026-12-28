# What stood only in the audit row, and where it is now (owner decision 240, part 1)

Measured, not remembered: the fuzz of every write route and the whole older e2e suite wrote their texts, and each was looked for on its own record afterwards. Only a new row is concerned; the old rows and their triggers are untouched.

## Moved: it lived in the audit row alone

| Place | What | Where it went | Erased with |
|---|---|---|---|
| Correcting a customer's address (`PATCH /customers/:id`) | the address before and after | `RecordHistoryText`, encrypted | the customer (`customerId`) |
| Opening a hidden customer number (`Customer`, READ) | the reason written before opening | the same | the customer |
| Adding an owner of a company or an insured person | the name, repeated in the audit row (also on his own record) | the same | the customer |
| Returning or refusing a needs assessment | the reason | the same | the customer |
| Pausing the clock of a data-subject request | the reason | the same | the customer |
| Replacing a customer's medical report | why it was replaced | the same | the customer (`aboutIds`) |
| A customer request, complaint, claim, endorsement or policy | the older value of a text written over | the same | the customer |
| A message sent by the office | the recipient's address | the same | the customer the message names (`customerId`) |
| A search that found customers | the searched word | the same | the first of them to be erased (`aboutIds`) |
| A search that found no customer | the searched word | nowhere: a name nobody could ever erase | — |
| Extending the keeping of a customer's file | the note | the same | the customer |
| Correcting a lead that became a customer | the older value | the same | the customer |
| Risk register, internal audit, record of processing, professional indemnity | the older value of a text written over | the same | nobody: the office's own papers |
| Incident notices | text and channel, repeated (also in `IncidentNotice`) | the same | nobody: no customer is linked |
| The office: data-protection officer, combined duties, unlinking a company | names and reasons | the same | nobody |
| Employees: opening an identity number, names of a department or a branch | the reason, the names | the same | nobody: an employee is not erased by this function |
| Lists: a rolled-back sanctions list, an imported file | the reason, the file's name | the same | nobody |

## Not moved: the text was already on its own record

The audit row now names the field and the vault keeps the text as it was that day; the record keeps the current one, and the erasure writes over both.

`Complaint.issue`, `.resolution` · `ComplaintAction.actionText` · `ServiceRequest.detail`, `.outcomeNote` · `DataSubjectRequest` extension, refusal and partial-answer reasons · `EscalationRecord.reason` · `KYCRecord.reason` · `CustomerScreeningNotDoneReason.reason` · `Document.fileName` · `PaymentChannel.label`, `.bankName` · `DeliveryRecord.recipient` · `discardedReason` of a claim, an endorsement, a policy, a recommendation · `RiskProfile.siteLabel` · `Customer.legalName`

Of the office, with no customer: `LegalHold.reason`, `.scope` · `IncidentReport` · `Lead.fullName` · conflict of interest · cross-border transfers · data sharing · impact assessments · retention table · risk register · licence · names of suppliers, users, employees and companies · commission reasons and references · `ReconciliationException.resolutionNote`

## The guards

- `apps/api/test/module-11-audit-without-identity.e2e-spec.ts`: every write route is driven with planted values, or named with why not; every column of `AuditLogEntry` is searched; after the erasure no text of the customer is left in the vault, and a text that names no customer must be of a kind declared to be the office's.
- `apps/api/src/modules/audit/audit-vocabulary.guard.spec.ts`: every record's kind leads to its customer, or the call names him, or it is declared to be nobody's. A new kind in none of the three fails.
- `apps/api/test/utils/audit-watch.ts`: the same search runs inside every api e2e spec.
