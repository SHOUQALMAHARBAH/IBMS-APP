import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { LoggingModule } from './common/logging/logging.module';
import { OrgContextModule } from './common/org-context/org-context.module';
import { OrgContextMiddleware } from './common/org-context/org-context.middleware';
import { PrismaModule } from './prisma/prisma.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { RbacModule } from './modules/rbac/rbac.module';
import { SecurityModule } from './modules/security/security.module';
import { CalendarModule } from './modules/calendar/calendar.module';
import { PlacementFollowUpModule } from './modules/placement-follow-up/placement-follow-up.module';
import { BrokerRelationsModule } from './modules/broker-relations/broker-relations.module';
import { AmlProgramModule } from './modules/aml-program/aml-program.module';
import { RegulatoryReturnsModule } from './modules/regulatory-returns/regulatory-returns.module';
import { OfficeExportModule } from './modules/office-export/office-export.module';
import { GatePolicyModule } from './modules/gate-policy/gate-policy.module';
import { InsurerGateModule } from './modules/insurer-gate/insurer-gate.module';
import { SlaModule } from './modules/sla/sla.module';
import { ScreeningProvidersModule } from './modules/screening-providers/screening-providers.module';
import { WorkflowModule } from './modules/workflow/workflow.module';
import { LicenseGateModule } from './modules/compliance-risk/license-gate.module';
import { DutySegregationModule } from './modules/duty-segregation/duty-segregation.module';
import { LeadModule } from './modules/lead/lead.module';
import { OfficeSettingsModule } from './modules/office-settings/office-settings.module';
import { TransferModule } from './modules/transfer/transfer.module';
import { ProspectModule } from './modules/prospect/prospect.module';
import { CustomerModule } from './modules/customer/customer.module';
import { RiskProfileModule } from './modules/risk-profile/risk-profile.module';
import { OfficeSearchModule } from './modules/office-search/office-search.module';
import { NeedsAssessmentModule } from './modules/needs-assessment/needs-assessment.module';
import { InsuranceProgramModule } from './modules/insurance-program/insurance-program.module';
import { CrossSellModule } from './modules/cross-sell/cross-sell.module';
import { UpSellModule } from './modules/up-sell/up-sell.module';
import { CrmModule } from './modules/crm/crm.module';
import { OpportunityModule } from './modules/opportunity/opportunity.module';
import { RfqModule } from './modules/rfq/rfq.module';
import { QuotationModule } from './modules/quotation/quotation.module';
import { ComparisonModule } from './modules/comparison/comparison.module';
import { RecommendationModule } from './modules/recommendation/recommendation.module';
import { ClientDecisionModule } from './modules/client-decision/client-decision.module';
import { PolicyModule } from './modules/policy/policy.module';
import { EndorsementModule } from './modules/endorsement/endorsement.module';
import { LossRatioModule } from './modules/loss-ratio/loss-ratio.module';
import { CustomerServiceModule } from './modules/customer-service/customer-service.module';
import { ClaimModule } from './modules/claim/claim.module';
import { FinanceModule } from './modules/finance/finance.module';
import { CommissionModule } from './modules/commission/commission.module';
import { FieldGradeModule } from './modules/field-grade/field-grade.module';
import { OfficeStandardModule } from './modules/office-standard/office-standard.module';
import { PrivacyReportModule } from './modules/privacy-report/privacy-report.module';
import { LedgerModule } from './modules/ledger/ledger.module';
import { PrivacyProgramModule } from './modules/privacy-program/privacy-program.module';
import { AccessRequestModule } from './modules/access-request/access-request.module';
import { SlaDashboardModule } from './modules/sla-dashboard/sla-dashboard.module';
import { HomeModule } from './modules/home/home.module';
import { NotificationModule } from './modules/notification/notification.module';
import { PdplModule } from './modules/pdpl/pdpl.module';
import { PrivacyRegistersModule } from './modules/privacy-registers/privacy-registers.module';
import { ComplianceRiskModule } from './modules/compliance-risk/compliance-risk.module';
import { ProviderModule } from './modules/provider/provider.module';
import { CompanyModule } from './modules/company/company.module';
import { InternalControlsModule } from './modules/internal-controls/internal-controls.module';
import { AuditTrailModule } from './modules/audit-trail/audit-trail.module';
import { RenewalModule } from './modules/renewal/renewal.module';
import { KpiDashboardModule } from './modules/management-reporting/kpi-dashboard.module';
import { SalesPerformanceModule } from './modules/management-reporting/sales-performance.module';
import { SalesDashboardModule } from './modules/management-reporting/sales-dashboard.module';
import { PolicyDashboardModule } from './modules/management-reporting/policy-dashboard.module';
import { ClaimsDashboardModule } from './modules/management-reporting/claims-dashboard.module';
import { FinancialDashboardModule } from './modules/management-reporting/financial-dashboard.module';
import { ComplianceDashboardModule } from './modules/management-reporting/compliance-dashboard.module';
import { ExecutiveDashboardModule } from './modules/management-reporting/executive-dashboard.module';
import { InsurerPerformanceModule } from './modules/management-reporting/insurer-performance.module';
import { EmployeePerformanceModule } from './modules/management-reporting/employee-performance.module';
import { PortfolioAnalysisModule } from './modules/management-reporting/portfolio-analysis.module';
import { ProfitabilityAnalysisModule } from './modules/management-reporting/profitability-analysis.module';
import { PlanningExportModule } from './modules/management-reporting/planning-export.module';
import { StaffModule } from './modules/staff/staff.module';
import { EmployeeModule } from './modules/supporting-operations/employee.module';
import { VendorModule } from './modules/supporting-operations/vendor.module';
import { InformationAssetModule } from './modules/supporting-operations/information-asset.module';
import { DocumentModule } from './modules/supporting-operations/document.module';
import { BcpDrPlanModule } from './modules/supporting-operations/bcp-dr-plan.module';
import { KnowledgeBaseArticleModule } from './modules/supporting-operations/knowledge-base-article.module';
import { InsurerMasterModule } from './modules/insurer/insurer-master.module';
import { InsurerModule } from './modules/insurer/insurer.module';
import { PaperModule } from './modules/paper/paper.module';
import { CustomerStatementModule } from './modules/customer-statement/customer-statement.module';
import { OfficeFormModule } from './modules/office-form/office-form.module';
import { MandateModule } from './modules/mandate/mandate.module';
import { EmailModule } from './modules/email/email.module';
import { ScheduledJobsGuard } from './common/scheduled-jobs.guard';
import { OrganizationModule } from './modules/organization/organization.module';

@Module({
  imports: [
    // Multi-tenancy Phase 2 (step 7). Global, and listed first because
    // PrismaService itself depends on it — every tenant-scoped query is
    // filtered by the Organization this module carries.
    OrgContextModule,
    // In Docker/CI, real env vars are already in process.env and these files
    // simply won't exist — ConfigModule does not error when they're missing.
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
    }),
    // Enables @Cron() discovery anywhere in the app (see
    // rbac/services/access-recertification.scheduler.ts) — registered once,
    // globally, here.
    ScheduleModule.forRoot(),
    // Part 10.3/10.4 — structured operational logging (pino). First so the
    // injectable Logger + HTTP request logging cover every module below.
    // Distinct from AuditModule's immutable AuditLogEntry (the compliance
    // trail); see common/logging/logging.module.ts.
    LoggingModule,
    PrismaModule,
    AuditModule,
    // Depends on AuditModule's global AuditService for the TRANSITION audit
    // row every transition() call writes.
    WorkflowModule,
    // `@Global()` beside WorkflowModule and for the same reason — six acts in five modules must
    // refuse an office that may not practise, and one answer is the whole point.
    LicenseGateModule,
    // Part 4 — the one place an office's declared duty-segregation mode is applied. `@Global()` for the
    // same reason WorkflowModule is: nineteen call sites in fourteen modules pass through it.
    DutySegregationModule,
    AuthModule,
    // Depends on AuthModule's exported UserRepository (system service
    // account lookup for escalation-sweep audit rows) — imported after it.
    /*
     * 🔴 OWNER DECISION 200 — the calendar every deadline reads. `@Global`, because
     * `docs/module-2-old-assumption.md` counts thirteen call sites across six modules and the
     * easy path has to be the right one: a deadline computed without importing anything is how
     * seven of them ended up on a hard-coded week.
     */
    CalendarModule,
    SlaModule,
    ScreeningProvidersModule,
    // Imported after AuthModule — see rbac.module.ts's PermissionsGuard
    // comment for why global-guard execution order depends on this.
    RbacModule,
    SecurityModule,
    // Part C backlog #1 (Lead Management) — the first business (non-
    // infrastructure) module. Depends on WorkflowModule (Lead's status
    // transitions) and RbacModule's PermissionsGuard (lead.create/
    // lead.list.read/lead.transition) already being registered above.
    LeadModule,
    // OWNER DECISION 167/15 — the office's own operating values (the «راكد» threshold).
    OfficeSettingsModule,
    TransferModule,
    // Part C backlog #2 (Prospect Management) — depends on LeadModule's
    // exported LeadRepository (reads the source Lead before converting it)
    // and WorkflowModule (the Lead's CONVERTED_TO_PROSPECT transition).
    ProspectModule,
    // Part C backlog #3-4 (Customer Acquisition/Onboarding) — depends on
    // ProspectModule's exported ProspectRepository (validates an optional
    // prospectId link), SecurityModule (field encryption/masking, its first
    // real consumer), and WorkflowModule/SlaModule (KYCRecord/Customer
    // status transitions, the two new kyc_*_review SLA timers).
    CustomerModule,
    // Part C backlog #5 (Needs Assessment) — depends on CustomerModule's
    // exported CustomerRepository (a Risk Profile inherits its Customer's
    // visibility). RiskProfileModule is the minimal parent-record home
    // Process 6 (the asset survey) will build on; NeedsAssessmentModule
    // carries the questionnaire + review/approval gate and reuses
    // WorkflowModule for the NeedsAssessment status chain.
    RiskProfileModule,
    OfficeSearchModule,
    NeedsAssessmentModule,
    // Part C backlog #7 (Product Recommendation / Program Design) — assembles
    // an InsuranceProgram from an APPROVED NeedsAssessment's coverage list +
    // the parent RiskProfile's asset survey. Depends on NeedsAssessmentModule
    // /RiskProfileModule/CustomerModule's exported repositories and reuses
    // WorkflowModule for the InsuranceProgram status chain.
    InsuranceProgramModule,
    // Part C backlog #8 (Cross-Selling) — a nightly job + on-demand scan
    // flags each benchmark insurance line a customer holds no in-force
    // policy for, as a CrossSellOpportunity a Sales Officer then converts or
    // dismisses. Depends on CustomerModule (visibility) and AuthModule (the
    // scheduler's system-account lookup); reuses WorkflowModule for the
    // OPEN -> CONVERTED | DISMISSED status chain.
    CrossSellModule,
    // Part C backlog #9 (Up-Selling) — a nightly job + on-demand scan
    // compares a customer's designed property Sum Insured (InsuranceProgram,
    // #7) against the current value of their surveyed assets (RiskProfile,
    // #6) and flags a proposed increase. Depends on InsuranceProgramModule /
    // RiskProfileModule / CustomerModule's exported repositories and
    // AuthModule; reuses WorkflowModule for the OPEN -> CONVERTED |
    // DISMISSED status chain.
    UpSellModule,
    // Part C backlog #10 (Relationship Management / CRM) — logs every
    // customer touchpoint as an Interaction and serves the aggregated 360°
    // customer view (interactions + policies + claims + complaints, merged
    // into one timeline). Depends on CustomerModule (read visibility) and
    // AuditModule (the CREATE row per interaction + the sensitive-data READ
    // row for a 360° view). No workflow / maker-checker — Interaction is a
    // factual log.
    CrmModule,
    // Part C backlog #11 (RFQ / Market Submission) — the first Domain B
    // (Insurance Operations) module. OpportunityModule is the minimal
    // parent-record home (created from a FINALIZED InsuranceProgram, then
    // list/read only — the full Opportunity lifecycle is #16-17); RfqModule
    // creates one RFQ per insurance line, tracks each shortlisted insurer's
    // response status, and runs the nightly follow-up alert sweep. Depends
    // on InsuranceProgramModule / RiskProfileModule / CustomerModule's
    // exported repositories and AuthModule (the scheduler's system-account
    // lookup); reuses WorkflowModule for the Opportunity NEEDS_CONFIRMED ->
    // RFQ_ISSUED and the RFQInsurer response-status transitions.
    OpportunityModule,
    RfqModule,
    PlacementFollowUpModule,
    // MODULE 13 part 1 — customers moving between brokers, and co-brokerage.
    BrokerRelationsModule,
    // Module 15 part 3 — the notification officer and his deputy, suspicion reports (which
    // reach no other module: art. 16/ج), and the yearly money-laundering risk assessment.
    AmlProgramModule,
    RegulatoryReturnsModule,
    OfficeExportModule,
    InsurerGateModule,
    GatePolicyModule,
    // Part C backlog #13 (Quotation Management) — captures an insurer's
    // quote against one RFQ line (premium / deductible / limits / BI period
    // / liability limit / exclusions / conditions) and versions it on every
    // renegotiation via the `previousVersionId` / `isCurrentVersion` chain,
    // never overwriting. Depends on RfqModule's exported RfqRepository (the
    // shortlist) plus OpportunityModule / CustomerModule (visibility) and
    // reuses WorkflowModule for the best-effort RFQInsurer -> QUOTED and
    // Opportunity RFQ_ISSUED -> QUOTES_RECEIVED moves.
    QuotationModule,
    // Part C backlog #14 (Quote Comparison) — (re)assembles a
    // ComparisonMatrix for an RFQ from every current-version Quotation on it
    // (one row each; the objective dimensions live on the linked Quotation),
    // flags the shortlisted insurers with no quote to compare, and
    // optionally carries per-insurer quality/service scores. Depends on
    // QuotationModule's exported QuotationRepository plus RfqModule /
    // OpportunityModule / CustomerModule; reuses WorkflowModule for the
    // best-effort Opportunity QUOTES_RECEIVED -> COMPARISON_BUILT move.
    ComparisonModule,
    // Part C backlog #16 (Broker Recommendation) — drafts the documented
    // recommendation (all six rationale factors), gates it on a
    // senior-officer approval above the Opportunity's configurable
    // targetPremiumThreshold (maker/checker), and detects + requires a
    // conflict-of-interest disclosure when a comparable competing quote
    // carried a materially lower commission rate. Depends on
    // OpportunityModule / QuotationModule / CustomerModule; reuses
    // WorkflowModule for the best-effort Opportunity COMPARISON_BUILT ->
    // RECOMMENDATION_DRAFTED -> SENT_TO_CLIENT moves.
    RecommendationModule,
    // Part C backlog #17 (Client Decision Handling) — captures the client's
    // single decision on a sent recommendation (one ClientDecision per
    // Opportunity) and routes the parent: the six ClientDecisionType values
    // collapse to three Opportunity paths — ACCEPT -> PLACEMENT, REJECT ->
    // CLOSED_LOST, the four REQUEST_* -> RENEGOTIATE (via the engine,
    // SENT_TO_CLIENT -> CLIENT_DECISION -> <route>, best-effort). Depends on
    // OpportunityModule / RecommendationModule / CustomerModule.
    ClientDecisionModule,
    // Part C backlog #18-19 (Policy Placement & Issuance) — creates the
    // Policy from a client-ACCEPTed Opportunity (insurer / line / premium /
    // currency taken from the accepted recommendation's quotation, caller
    // sets the inception date), then records the insurer-issued policy /
    // schedule / documents / premium invoice and drives the Policy
    // PLACEMENT_CONFIRMED -> ISSUED transition through the workflow engine.
    // Depends on OpportunityModule / RecommendationModule /
    // ClientDecisionModule / CustomerModule.
    PolicyModule,
    // Part C backlog #22 (Endorsement Management) — raises and works a
    // positive/negative mid-term endorsement or a cancellation on an ACTIVE
    // Policy: the signed premium adjustment, a NEW (never-overwritten)
    // PolicySchedule version at APPLY, the cancellation short-period/pro-rata
    // return-premium calculation, a maker/checker-gated Refund above a
    // configurable value threshold, and the CommissionReversal tied 1:1
    // automatically to the same premium adjustment. Depends on PolicyModule
    // (the parent Policy + schedule versioning) / RecommendationModule (the
    // placed quotation's commission rate) / CustomerModule; reuses
    // WorkflowModule for the Endorsement status walk and the best-effort
    // Policy ACTIVE -> CANCELLED move.
    EndorsementModule,
    // Part C backlog #23 (Claim Notification) — opens Domain C. Records a
    // reported loss against a Policy (loss date/location/cause, estimated
    // loss, third-party involvement) at ClaimStatus.NOTIFIED, validating that
    // cover was in force at the EXACT loss date against the policy's
    // PolicySchedule version windows (the materialised endorsement history),
    // not the current schedule alone. Depends on PolicyModule (the parent
    // Policy + schedule windows) / CustomerModule (visibility) / SecurityModule
    // (ThirdPartyClaimant.contactDetailsEnc field-level encryption).
    //
    // Part C backlog #29 (Claim Closure) — LossRatioModule recomputes
    // Claims / Premium for a policy's RenewalCase (1:1 with the Policy) when a
    // claim closes (a logged no-op until the renewal module exists). Imported
    // by ClaimModule; listed here for the module registry.
    LossRatioModule,
    ClaimModule,
    // Part C backlog #31-32 (Premium Billing + Collection) — Domain D
    // (Finance). #31 raises the new-business premium Invoice against an issued
    // policy (premium carried from Policy.issuedPremium, commission auto-
    // derived from the placed quotation's rate, tax + fees supplied by
    // Finance, totalAmount computed server-side; one per policy via a partial
    // UNIQUE). #32 drives it through the cycle INVOICED -> COLLECTED ->
    // RECONCILED -> REMITTED via the workflow engine — recording the client's
    // receipt, reconciling the collected funds, remitting the premium
    // (premium - commission) to the insurer, and booking a
    // a MoneyMovement with its two sides (module 7) (Part 7.3). Depends on
    // PolicyModule (the policy + insurer) / RecommendationModule (the placed
    // commission rate).
    FinanceModule,
    // Part C backlog #35 (Commission Calculation) — the governed
    // CommissionAgreement rate table (by insurer + line, time-windowed;
    // commission-rate.manage / MANAGER ALONE — this read "Compliance +
    // Manager" until 2026-12-05, a grant decision 167/7 removed on
    // 30 November: «الالتزام يرى النسب ولا يغيّرها») and the
    // CommissionLedgerEntry ledger: calculate at the governed rate
    // (commission.calculate / Finance, write-once per policy) plus the
    // manual-override maker/checker pair (commission-override.raise / Finance
    // -> commission-override.approve / Manager). Depends on PolicyModule.
    CommissionModule,
    LedgerModule,
    FieldGradeModule,
    OfficeStandardModule,
    PrivacyReportModule,
    PrivacyProgramModule,
    AccessRequestModule,
    // Part C backlog #41 (Customer Requests) — opens Domain E. ServiceRequest
    // (certificate / copy / change / other), a plain-string status machine
    // (open -> in_progress -> {fulfilled | cancelled}), with its fulfilment
    // tracked by the generic SlaTimerService (service_request_fulfilment — a
    // DRAFTED 5-business-day default). service-request.manage / Sales, Manager.
    CustomerServiceModule,
    // Part C backlog #43 (SLA Management, Domain E) — a read-only cross-module
    // monitoring dashboard over the generic SlaTimer engine (GET
    // /sla-dashboard/summary + /timers, sla-dashboard.view / Compliance,
    // Manager, Exec, Auditor). No migration, no seed change; a best-effort READ
    // audit row per read. Separate from SlaModule (the engine + sweep).
    SlaDashboardModule,
    HomeModule,
    NotificationModule,
    // Part D (PDPL foundations, `IMPROVEMENTS.md` §5.1 / backlog Process #52)
    // — M03 Consent Management: capture a consent decision at a defined
    // touchpoint, withdraw it through a two-step request/confirm flow that
    // gives the generic SlaTimerService (consent_withdrawal, 2 business
    // days) a real window, and feed #44's marketing-send gate (which already
    // reads ConsentRecord) a real write path. consent.manage / Sales,
    // Placement, Claims, DPO. The first of the nine Part D / PCMS systems.
    PdplModule,
    PrivacyRegistersModule,
    // Part C backlog #48 (AML/CFT Transaction Monitoring, Domain F — opens
    // Compliance & Risk beyond KYC; #47 KYC needed no separate build, fully
    // covered by CustomerModule's #3-4). A nightly + on-demand sweep over
    // Receipt/Cancellation/Refund flags unusually large premium payments,
    // frequent cancellations/refunds, and third-party payment sources as a
    // TransactionMonitoringAlert, plus a two-step escalate ->
    // report-to-authority path. aml.alert.open / aml.escalate / Compliance.
    // Also #49 (Sanctions & PEP Screening): syncs two free public sanctions
    // lists (OFAC SDN, UN Consolidated) into WatchlistEntry every 12 hours,
    // which CustomerModule's ScreeningService matches customer/UBO names
    // against on every screening run (real, every environment — unlike the
    // dev/test-only sample-watchlist.ts fixture); ScreeningBatchScheduler's
    // recurring re-screen moved to a 4-hourly cadence to match.
    // sanctions.screen / Compliance.
    ComplianceRiskModule,
    // Module 0-ب — the platform operator registers offices and insurance companies.
    ProviderModule,
    CompanyModule,
    // Process 56 — a read-only scan across every maker/checker pair's DB
    // CHECK constraint (plus the one cross-table pair no single-table CHECK
    // can express) for a self-approval violation. internal-controls.view /
    // Compliance, Executive Management, External Auditor.
    InternalControlsModule,
    // Process 57 — closes Domain F. InternalAuditFinding lives inside
    // ComplianceRiskModule above; this is the second checkbox, the
    // External Auditor's read-only lens over the audit log, document
    // history, and workflow history. audit-log.read / document-history.
    // read / workflow-history.read — all three pre-seeded, first real
    // consumers here.
    AuditTrailModule,
    // Process 58 — opens Domain G (Management). A read-only aggregation
    // over every domain built so far; owns none of the tables it reads.
    // kpi-dashboard.view / Branch-Department Manager, Executive Management.
    // Part 3.9 — Renewal Management. Opens a RenewalCase at the configurable
    // lead time before expiry (nightly sweep + on-demand), walks it through
    // RenewalStatus via the engine, and thereby gives THREE already-shipped
    // features their missing producer: the per-RenewalCase LossRatio upsert
    // (#29), Process 46's retention sweep, and the renewal_workflow_start SLA
    // timer (backlog A.8). See IMPROVEMENTS.md §3.6.
    RenewalModule,
    KpiDashboardModule,
    // Process 59 — a SalesTarget quota per employee/team for a period,
    // resolved live against Lead/Prospect actuals. sales-target.manage
    // (new) gates the target registry; dashboard.sales.view (pre-seeded)
    // gates the performance-vs-target read.
    SalesPerformanceModule,
    // Part E — Dashboards & Management Reporting (Part 13), backlog Process
    // #64. The first of six named dashboards: new leads and conversion
    // rate, premium written (new vs. renewal), commission income,
    // cross-sell/up-sell opportunity conversion. Reuses the pre-seeded
    // dashboard.sales.view permission (also #59's own), a separate
    // endpoint from GET /sales-performance — see sales-dashboard.config.ts.
    SalesDashboardModule,
    // Part E — the second of six named dashboards: active policies,
    // expiring policies (renewal window), new policies issued, cancelled
    // policies and cancellation reasons. Reuses the pre-seeded
    // dashboard.policy.view permission — see policy-dashboard.config.ts.
    PolicyDashboardModule,
    // Part E — the third of six named dashboards: open vs. closed claims,
    // outstanding claims value, claims ageing, loss ratio by
    // client/line/insurer. Reuses the pre-seeded dashboard.claims.view
    // permission and #30's loss-ratio breakdown (widened with an insurer
    // grouping) — see claims-dashboard.config.ts.
    ClaimsDashboardModule,
    // Part E — the fourth of six named dashboards: receivables and ageing,
    // payables to insurers, commission income and outstanding commission,
    // profitability by client segment/line. #40's own FinancialReportService
    // already computes every section; this adds the branch/line/insurer
    // filtering #40's own DTO deferred as "a Part E dashboard refinement" —
    // see financial-dashboard.config.ts.
    FinancialDashboardModule,
    // Part E — the fifth of six named dashboards: KYC status, complaints by
    // status/category, compliance breaches/exceptions (open AML alerts +
    // the latest Internal Controls self-approval scan), regulatory filing
    // status, open DSRs, breach-register status, DPIA backlog. Seven
    // sections, each reading a different existing table directly — see
    // compliance-dashboard.config.ts.
    ComplianceDashboardModule,
    // Process 64 — Part E's SIXTH and last named dashboard: the executive
    // roll-up. `dashboard.executive.view` had been seeded since the original
    // RBAC grid with no endpoint behind it; this composes the five dashboards
    // above rather than re-deriving their figures (executive-dashboard.
    // service.ts explains why that narrow exception is deliberate).
    ExecutiveDashboardModule,
    // Process 60 — InsurerPerformanceScore (pre-existing core schema) and
    // InsurerSlaAgreement (dormant) get their first real consumer: a
    // monthly job scoring quote-response speed/claims service/price/
    // service quality. No new permission — insurer-performance.view
    // (pre-seeded) gates both the read and the manual compute trigger.
    InsurerPerformanceModule,
    // Process 61 — EmployeePerformanceRecord (pre-existing core schema) gets
    // its first real consumer, alongside Employee/User.employeeId (both
    // dormant — Domain H/#66 HR is not built): a monthly job scoring new
    // clients/premium/commission/renewal rate/cross-sell rate. No new
    // permission — employee-performance.view (pre-seeded) gates both the
    // read and the manual compute trigger.
    EmployeePerformanceModule,
    // Process 62 — a live, book-wide snapshot by line/insurer/client
    // segment/geography. No new model, no migration, no scheduler.
    // portfolio-analysis.view (pre-seeded) gates the one read.
    PortfolioAnalysisModule,
    // Process 63 — commission income vs. cost-to-serve per segment/line.
    // Reuses (not duplicates) #40's written-policy read via the shared
    // ProfitabilityPolicyRepository. No new model, no migration, no
    // scheduler. profitability-analysis.view (pre-seeded, Executive
    // Management / Finance) gates the one read.
    ProfitabilityAnalysisModule,
    // Process 65 — exports portfolio (#62) + market (#60) data for planning
    // cycles. Reuses (not duplicates) both processes' own repositories,
    // never their services (this codebase's universal cross-module rule).
    // No new model, no migration, no scheduler. planning-export.generate
    // (pre-seeded, Executive Management ONLY) gates the one POST route —
    // the first real writer of AuditAction.EXPORT.
    PlanningExportModule,
    // Process 66 — opens Domain H (Supporting Operations, #66-74). Human
    // Resources: Employee + licensing/certification + training records,
    // plus an automated access de-provisioning checklist on termination —
    // the first real caller of the already-registered
    // termination_access_revocation SLA_REGISTRY entry. No new permission,
    // no migration — employee.read / training.record /
    // deprovisioning.execute were all pre-seeded ahead of time.
    EmployeeModule,
    StaffModule,
    // Process 67 — Procurement. The source names no purchase-request
    // model or workflow, only "use Vendor (vendorType=other) as the
    // general vendor record." A foundational Vendor CRUD, shared with
    // #71 (Vendor Management, not built here) — riskTier/DPA fields are
    // deliberately untouched. No new permission, no migration —
    // vendor.manage was already pre-seeded for #71's future use (split into four in Phase 1).
    VendorModule,
    // Process 69 — Cybersecurity. The backlog claims "fully covered by
    // Part A + IncidentReport + InformationAsset" — verified, and only
    // partially true: InformationAsset (ISO 27001 8.1 asset inventory)
    // was completely dormant, the one genuine gap. A new permission,
    // information-asset.manage, was needed (no pre-seeded grant existed).
    InformationAssetModule,
    // Process 70 — Document Management. Document (Part 4.2) pre-exists
    // with three prior writers (Policy/Claim/Customer attach flows) that
    // each only ever create a version-1 row — versionNumber/
    // previousVersionId and deletionLocked/deletionOverrideByUserId have
    // sat dormant since before this process. First real writer of a
    // second version, the deletion-lock override, and the "highest
    // classification present" rollup. No new permission, no migration —
    // document.manage (now document.read/create) and document.delete-override were both pre-seeded.
    DocumentModule,
    // Process 72-73 — Business Continuity & Disaster Recovery. BcpDrPlan
    // pre-exists with zero prior application code. Plans + RTO/RPO +
    // test-cadence tracking for the five named scenarios, plus a
    // coverage/gap check across all five. No new permission, no
    // migration — bcp-dr.manage was already pre-seeded.
    BcpDrPlanModule,
    // Process 74 — Knowledge Management, the LAST Domain H item.
    // KnowledgeBaseArticle pre-exists with zero prior application code.
    // A bilingual (optional-per-article) knowledge base across four
    // categories. No new permission, no migration — kb.publish was
    // already pre-seeded.
    KnowledgeBaseArticleModule,
    InsurerMasterModule,
    InsurerModule,
    EmailModule,
    OrganizationModule,
    // MODULE 4 — the mandate, its text, and the customer's own page.
    PaperModule,
    MandateModule,
    CustomerStatementModule,
    OfficeFormModule,
  ],
  controllers: [AppController],
  providers: [ScheduledJobsGuard, AppService],
})
export class AppModule implements NestModule {
  /**
   * Multi-tenancy Phase 2 (step 7) — opens an Organization context for EVERY
   * route, with no exclusions.
   *
   * Deliberately not narrowed to authenticated routes: the store starts empty
   * and only becomes an Organization once `JwtStrategy` resolves one, so
   * applying it everywhere costs an anonymous route nothing while guaranteeing
   * there is no route whose handler runs outside a context. A route list here
   * would be one more thing to forget when adding a controller — the exact
   * failure mode spec §8 warns about ("a missed table is a real isolation
   * hole"), applied to routes.
   */
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(OrgContextMiddleware).forRoutes('*');
  }
}
