/*
 * GENERATED — DO NOT HAND-EDIT. Regenerate with:
 *
 *     npm run gen:screen-permissions
 *
 * OWNER DECISION 171 — what «أعطِ الشاشة كاملة» ticks, per screen.
 *
 * Each entry is the UNION of a screen's sidebar gate and every permission literal its own page —
 * and any detail or «new» route beneath it — asks about. The generator's header says why that
 * union is the right set and why this cannot be derived in the browser.
 *
 * ⛔ THIS IS NOT A SUBSCRIPTION. The control ticks these boxes at the moment it is pressed and
 * nothing is stored, so a code added to a screen later lands with no roles (decision 131) rather
 * than joining every role that took the screen before it existed.
 *
 * `npm run check:screen-permissions` fails if this file is stale, which is the guard her ruling
 * asks for: a page that starts asking about a code missing from here turns the gate red by name.
 */
import type { TranslationKey } from '../i18n/translations';

export interface ScreenPermissionSet {
  /** The screen's own label on the sidebar, so the control can name it in the reader's language. */
  readonly labelKey: TranslationKey | null;
  /** Every code the screen needs to work whole. Sorted, so a diff is readable. */
  readonly codes: readonly string[];
}

export const SCREEN_PERMISSION_SETS: Readonly<
  Record<string, ScreenPermissionSet>
> = {
  '/': {
    labelKey: 'navHome',
    codes: [],
  },
  '/access-recertification': {
    labelKey: 'navAccessRecertification',
    codes: [
      'access-recertification.cycle.start',
      'access-recertification.review',
    ],
  },
  '/aml-program': {
    labelKey: 'navAmlProgram',
    codes: [
      'aml.program.manage',
      'aml.program.read',
    ],
  },
  '/approvals': {
    labelKey: 'navApprovals',
    codes: [
      'backup-deletion.approve',
      'backup-deletion.request',
      'carried-premium.pay.approve',
      'carried-premium.pay.request',
      'claim-money.excess.approve',
      'claim-money.record',
      'commission-override.approve',
      'commission-override.raise',
      'complaint.close',
      'complaint.log',
      'customer.bulk-import',
      'data-sharing.approve',
      'data-sharing.request',
      'dpa.approve',
      'dsr.close',
      'dsr.handle',
      'endorsement.apply',
      'kyc.approve',
      'kyc.capture',
      'ledger.entry.approve',
      'ledger.entry.prepare',
      'policy.check',
      'recommendation.approve',
      'recommendation.draft',
      'refund.approve',
      'retention-schedule.confirm',
      'retention-schedule.update',
      'retention.dispose.approve',
      'retention.dispose.nominate',
      'sanctions.screen',
      'uncollected-debt.close.approve',
      'uncollected-debt.close.request',
      'vendor.update',
      'voucher.cancel.approve',
      'voucher.cancel.request',
    ],
  },
  '/audit-trail': {
    labelKey: 'navAuditTrail',
    codes: [
      'audit-log.read',
      'document-history.read',
      'document.read',
    ],
  },
  '/bank-reconciliation': {
    labelKey: 'navBankReconciliation',
    codes: [
      'reconciliation-exception.investigate',
      'trust-account.read',
    ],
  },
  '/bcp-dr-plans': {
    labelKey: 'navBcpDrPlans',
    codes: [
      'bcp-dr.manage',
    ],
  },
  '/broker-moves': {
    labelKey: 'navBrokerMoves',
    codes: [
      'broker-move.manage',
      'broker-move.read',
    ],
  },
  '/cheques': {
    labelKey: 'm8ChNav',
    codes: [
      'cheque.record',
    ],
  },
  '/claims': {
    labelKey: 'navClaims',
    codes: [
      'claim.adjuster.record',
      'claim.close',
      'claim.customer.inform',
      'claim.decision.record',
      'claim.discard',
      'claim.document',
      'claim.medical-document.read',
      'claim.notify',
      'claim.read',
      'claim.reassign',
      'claim.register',
      'claim.required-papers.manage',
    ],
  },
  '/claims-analytics': {
    labelKey: 'navClaimsAnalytics',
    codes: [
      'claims-analytics.view',
    ],
  },
  '/client-accounting': {
    labelKey: 'navClientAccounting',
    codes: [
      'client-accounting.read',
    ],
  },
  '/co-brokerage': {
    labelKey: 'navCoBrokerage',
    codes: [
      'co-brokerage.manage',
      'co-brokerage.read',
    ],
  },
  '/commission': {
    labelKey: 'm9cNav',
    codes: [
      'commission-rate.manage',
      'commission-rate.read',
      'commission.calculate',
      'commission.reconcile',
      'financial-report.view',
    ],
  },
  '/communications': {
    labelKey: 'navCommunications',
    codes: [
      'communication.send',
      'opportunity.read',
    ],
  },
  '/company-gate': {
    labelKey: 'navCompanyGate',
    codes: [
      'gate.application.handle',
      'gate.company-profile.manage',
      'gate.figures.read',
      'gate.medical-document.read',
      'gate.policy.issue',
      'gate.pricing-mode.declare',
      'gate.quotation.approve',
      'gate.quotation.prepare',
      'gate.receivable.record',
      'gate.renewal-notice.send',
      'gate.request.handle',
      'gate.request.read',
    ],
  },
  '/company-record': {
    labelKey: 'navCompanyRecord',
    codes: [],
  },
  '/complaints': {
    labelKey: 'navComplaints',
    codes: [
      'complaint.close',
      'complaint.escalate',
      'complaint.log',
      'complaint.mechanism.manage',
    ],
  },
  '/consent': {
    labelKey: 'navConsent',
    codes: [
      'consent.manage',
    ],
  },
  '/consent-text': {
    labelKey: 'navConsentText',
    codes: [
      'consent-text.publish',
      'consent.manage',
      'mandate-text.publish',
    ],
  },
  '/crm': {
    labelKey: 'navCrm',
    codes: [
      'customer.360-view.read',
      'interaction.log',
    ],
  },
  '/cross-border-transfers': {
    labelKey: 'navCrossBorderTransfer',
    codes: [
      'cross-border-transfer.approve',
    ],
  },
  '/cross-sell': {
    labelKey: 'navCrossSell',
    codes: [
      'cross-sell.convert',
      'cross-sell.detect',
      'cross-sell.read',
      'privacy-notice.read',
    ],
  },
  '/customer-messages': {
    labelKey: 'navCustomerMessages',
    codes: [
      'claim.read',
      'customer-message.read',
      'customer-statement.prepare',
      'mandate.read',
      'policy.read',
      'privacy-notice.notify',
    ],
  },
  '/customer-statements': {
    labelKey: 'navCustomerStatements',
    codes: [
      'customer-statement.prepare',
      'customer-statement.schedule.manage',
      'customer.360-view.read',
      'email.integration.read',
    ],
  },
  '/customers': {
    labelKey: 'navCustomers',
    codes: [
      'broker-move.manage',
      'broker-move.read',
      'claim.read',
      'client-accounting.read',
      'complaint.log',
      'consent.manage',
      'cross-sell.read',
      'customer-statement.prepare',
      'customer.360-view.read',
      'customer.all-owners.read',
      'customer.create',
      'customer.disability.manage',
      'customer.national-id.reveal',
      'customer.owner.transfer',
      'customer.read',
      'customer.update',
      'dsr.log',
      'kyc.approve',
      'kyc.capture',
      'mandate.read',
      'needs-assessment.create',
      'opportunity.read',
      'policy.read',
      'privacy-notice.read',
      'program.read',
      'risk-profile.create',
    ],
  },
  '/customers/kyc-queue': {
    labelKey: 'navKycQueue',
    codes: [
      'kyc.approve',
      'kyc.capture',
    ],
  },
  '/daily-activity-report': {
    labelKey: 'navDailyActivityReport',
    codes: [
      'audit.daily-report.read',
    ],
  },
  '/dashboards/claims': {
    labelKey: 'navClaimsDashboard',
    codes: [
      'dashboard.claims.view',
    ],
  },
  '/dashboards/compliance': {
    labelKey: 'navComplianceDashboard',
    codes: [
      'dashboard.compliance.view',
    ],
  },
  '/dashboards/executive': {
    labelKey: 'navExecutiveDashboard',
    codes: [
      'dashboard.executive.view',
    ],
  },
  '/dashboards/financial': {
    labelKey: 'navFinancialDashboard',
    codes: [
      'dashboard.financial.view',
    ],
  },
  '/dashboards/insurer-employee-performance': {
    labelKey: 'navInsurerEmployeePerformanceDashboard',
    codes: [
      'employee-performance.view',
      'insurer-performance.view',
    ],
  },
  '/dashboards/policy': {
    labelKey: 'navPolicyDashboard',
    codes: [
      'dashboard.policy.view',
    ],
  },
  '/dashboards/sales': {
    labelKey: 'navSalesDashboard',
    codes: [
      'dashboard.sales.view',
    ],
  },
  '/data-sharing-approvals': {
    labelKey: 'navDataSharing',
    codes: [
      'data-sharing.approve',
      'data-sharing.request',
    ],
  },
  '/data-transfers': {
    labelKey: 'navDataTransfers',
    codes: [
      'data-transfer.read',
    ],
  },
  '/declared-acts': {
    labelKey: 'navDeclaredActs',
    codes: [
      'internal-controls.view',
    ],
  },
  '/documents': {
    labelKey: 'navDocuments',
    codes: [
      'claim.notify',
      'document.delete-override',
      'document.read',
    ],
  },
  '/dpia-assessments': {
    labelKey: 'navDpiaAssessments',
    codes: [
      'dpia-assessment.manage',
      'dpia-assessment.read',
      'dpia-assessment.sign',
      'dpia.review',
    ],
  },
  '/dpia-screenings': {
    labelKey: 'navDpiaScreening',
    codes: [
      'dpia-assessment.manage',
      'dpia-assessment.read',
      'dpia-assessment.sign',
      'dpia.review',
    ],
  },
  '/dpo-workspace': {
    labelKey: 'navDpoWorkspace',
    codes: [
      'dpo-workspace.view',
      'incident.report',
    ],
  },
  '/dsr': {
    labelKey: 'navDsr',
    codes: [
      'dsr.close',
      'dsr.handle',
      'dsr.log',
    ],
  },
  '/employee-performance': {
    labelKey: 'navEmployeePerformance',
    codes: [
      'employee-performance.view',
    ],
  },
  '/employees': {
    labelKey: 'navEmployees',
    codes: [
      'branch.read',
      'department.read',
      'employee.create',
      'employee.fitness.read',
      'employee.hand-over',
      'employee.national-id.reveal',
      'employee.read',
      'training.read',
      'training.record',
      'user.manage',
    ],
  },
  '/feedback': {
    labelKey: 'navFeedback',
    codes: [
      'feedback.log',
    ],
  },
  '/financial-report': {
    labelKey: 'navFinancialReport',
    codes: [
      'financial-report.view',
    ],
  },
  '/incidents': {
    labelKey: 'navIncidentManagement',
    codes: [
      'incident.classification.co-sign',
      'incident.classify',
      'incident.contain',
      'incident.notify-regulator',
      'incident.report',
      'incident.senior-management.notify',
      'workflow-history.read',
    ],
  },
  '/information-assets': {
    labelKey: 'navInformationAssets',
    codes: [
      'information-asset.manage',
    ],
  },
  '/insurance-applications': {
    labelKey: 'navInsuranceApplications',
    codes: [
      'cover-note.manage',
      'cover-note.read',
      'insurance-application.manage',
      'insurance-application.read',
    ],
  },
  '/insurance-programs': {
    labelKey: 'navInsurancePrograms',
    codes: [
      'program.assemble',
      'program.read',
    ],
  },
  '/insurer-accounting': {
    labelKey: 'navInsurerAccounting',
    codes: [
      'insurer-accounting.read',
    ],
  },
  '/insurer-directory': {
    labelKey: 'navInsurerDirectory',
    codes: [
      'insurer.create',
      'insurer.directory.read',
    ],
  },
  '/insurer-performance': {
    labelKey: 'navInsurerPerformance',
    codes: [
      'insurer-performance.view',
    ],
  },
  '/insurer-transfers': {
    labelKey: 'm8TrNav',
    codes: [
      'remittance.record',
    ],
  },
  '/insurers': {
    labelKey: 'navInsurers',
    codes: [
      'commission-rate.manage',
      'commission-rate.read',
      'commission.calculate',
      'commission.reconcile',
      'insurer-agreement.manage',
      'insurer-agreement.read',
      'insurer.company.link',
      'insurer.company.unlink',
      'insurer.create',
      'insurer.deactivate',
      'insurer.office-form.map',
      'insurer.read',
      'insurer.update',
      'vendor.create',
      'vendor.read',
    ],
  },
  '/internal-audit-findings': {
    labelKey: 'navInternalAuditFindings',
    codes: [
      'internal-audit.close',
      'internal-audit.record',
    ],
  },
  '/internal-controls': {
    labelKey: 'navInternalControls',
    codes: [
      'internal-controls.view',
    ],
  },
  '/invoices': {
    labelKey: 'navInvoices',
    codes: [
      'client-accounting.read',
      'customer.360-view.read',
      'invoice.cancel',
      'invoice.create',
      'opening-balance.record',
      'policy.read',
      'receipt.record',
      'remittance.record',
    ],
  },
  '/knowledge-base': {
    labelKey: 'navKnowledgeBase',
    codes: [
      'kb.publish',
    ],
  },
  '/kpi-dashboard': {
    labelKey: 'navKpiDashboard',
    codes: [
      'kpi-dashboard.view',
    ],
  },
  '/leads': {
    labelKey: 'navLeads',
    codes: [
      'customer.owner.transfer',
      'lead.create',
      'lead.list.read',
      'lead.transition',
    ],
  },
  '/ledger': {
    labelKey: 'm14sNavLedger',
    codes: [
      'ledger.accounts.manage',
      'ledger.entry.approve',
      'ledger.entry.prepare',
      'ledger.period.reopen',
      'ledger.read',
    ],
  },
  '/ledger/reports': {
    labelKey: 'm14sNavReports',
    codes: [
      'ledger.period.close',
      'ledger.read',
    ],
  },
  '/ledger/setup': {
    labelKey: 'm14sNavSetup',
    codes: [
      'ledger.accounts.manage',
      'ledger.entry.approve',
      'ledger.entry.prepare',
      'ledger.period.close',
      'ledger.period.reopen',
      'ledger.read',
    ],
  },
  '/license-wind-down': {
    labelKey: 'navLicenseWindDown',
    codes: [
      'license.wind-down.manage',
      'license.wind-down.read',
    ],
  },
  '/mandates': {
    labelKey: 'navMandates',
    codes: [
      'customer.360-view.read',
      'customer.read',
      'mandate.read',
      'mandate.request',
    ],
  },
  '/needs-assessments': {
    labelKey: 'navNeedsAssessments',
    codes: [
      'needs-assessment.approve',
      'needs-assessment.create',
      'needs-assessment.read',
      'privacy-notice.read',
      'program.assemble',
    ],
  },
  '/office-legal-values': {
    labelKey: 'navOfficeLegalValues',
    codes: [
      'legal-value.declare',
      'legal-value.read',
    ],
  },
  '/office-records': {
    labelKey: 'navOfficeRecords',
    codes: [
      'backup-deletion.approve',
      'backup-deletion.request',
      'retention-schedule.confirm',
      'retention-schedule.read',
      'retention-schedule.update',
    ],
  },
  '/office-staff': {
    labelKey: 'navOfficeStaff',
    codes: [
      'dpo-officer.manage',
      'dpo-officer.read',
      'employee.read',
      'office-vacancy.manage',
      'office-vacancy.read',
    ],
  },
  '/operational-pi-risk': {
    labelKey: 'navOperationalPiRisk',
    codes: [
      'pi-policy.manage',
      'risk-register.manage',
    ],
  },
  '/opportunities': {
    labelKey: 'navOpportunitiesMarket',
    codes: [
      'claim.notify',
      'client-decision.capture',
      'commission-override.approve',
      'commission.calculate',
      'conflict-of-interest.disclose',
      'endorsement.create',
      'endorsement.discard',
      'invoice.create',
      'opportunity.read',
      'opportunity.set-target-threshold',
      'policy.check',
      'policy.create',
      'policy.deliver',
      'policy.discard',
      'quotation.capture',
      'receipt.record',
      'recommendation.approve',
      'recommendation.discard',
      'recommendation.draft',
      'recommendation.send',
      'refund.approve',
      'remittance.record',
    ],
  },
  '/partner-shares': {
    labelKey: 'm13sNav',
    codes: [
      'partner-share.pay',
      'partner-share.read',
    ],
  },
  '/payment-channels': {
    labelKey: 'navPaymentChannels',
    codes: [
      'payment-channel.create',
      'payment-channel.deactivate',
      'payment-channel.read',
    ],
  },
  '/planning-export': {
    labelKey: 'navPlanningExport',
    codes: [
      'planning-export.generate',
    ],
  },
  '/policies': {
    labelKey: 'navPolicies',
    codes: [
      'claim.notify',
      'endorsement.create',
      'endorsement.discard',
      'endorsement.read',
      'opportunity.read',
      'policy.all-owners.read',
      'policy.check',
      'policy.issue',
      'policy.read',
      'refund.approve',
    ],
  },
  '/portfolio-analysis': {
    labelKey: 'navPortfolioAnalysis',
    codes: [
      'portfolio-analysis.view',
    ],
  },
  '/privacy-notices': {
    labelKey: 'navNotices',
    codes: [
      'privacy-notice.notify',
      'privacy-notice.publish',
      'privacy-notice.read',
    ],
  },
  '/profitability-analysis': {
    labelKey: 'navProfitabilityAnalysis',
    codes: [
      'profitability-analysis.view',
    ],
  },
  '/prospects': {
    labelKey: 'navProspects',
    codes: [
      'customer.owner.transfer',
      'prospect.capture',
      'prospect.read',
    ],
  },
  '/provider-insurer-forms': {
    labelKey: 'c2GfNav',
    codes: [
      'provider.legal-value.declare',
    ],
  },
  '/provider-legal-values': {
    labelKey: 'navProviderLegalValues',
    codes: [
      'provider.legal-value.declare',
    ],
  },
  '/provider-offices': {
    labelKey: 'navProviderOffices',
    codes: [
      'provider.office-state.read',
      'provider.organization.deactivate',
    ],
  },
  '/provider-reference-lists': {
    labelKey: 'c2RefNav',
    codes: [
      'provider.legal-value.declare',
    ],
  },
  '/provider-register-insurer': {
    labelKey: 'navProviderRegisterInsurer',
    codes: [
      'provider.insurer.register',
    ],
  },
  '/provider-register-office': {
    labelKey: 'navProviderRegisterOffice',
    codes: [
      'provider.office.register',
    ],
  },
  '/refunds': {
    labelKey: 'm8RfNav',
    codes: [
      'claim-money.excess.approve',
      'claim-money.record',
      'refund.disburse',
    ],
  },
  '/regulator-correspondence': {
    labelKey: 'navRegulatorCorrespondence',
    codes: [
      'regulator-correspondence.read',
      'regulator-correspondence.record',
    ],
  },
  '/regulator-returns': {
    labelKey: 'navRegulatorReturns',
    codes: [
      'brokerage-statement.manage',
      'brokerage-statement.read',
      'insurer-violation.manage',
      'insurer-violation.read',
      'regulator-submission.manage',
      'regulator-submission.read',
    ],
  },
  '/regulatory-compliance': {
    labelKey: 'navRegulatoryCompliance',
    codes: [
      'compliance-calendar.manage',
      'dpo-officer.read',
      'license-renewal.declare',
      'license.manage',
      'office-vacancy.read',
    ],
  },
  '/renewal-cases': {
    labelKey: 'navRenewalCases',
    codes: [
      'broker-move.manage',
      'broker-move.read',
      'customer.360-view.read',
      'insurer-violation.manage',
      'insurer-violation.read',
      'opportunity.read',
      'policy.read',
      'renewal.manage',
      'renewal.notice.record',
      'renewal.read',
      'retention-case.manage',
    ],
  },
  '/renewal-rate': {
    labelKey: 'navRenewalRate',
    codes: [
      'renewal.notice.record',
      'renewal.rate.read',
      'renewal.read',
    ],
  },
  '/retention-cases': {
    labelKey: 'navRetention',
    codes: [
      'retention-case.manage',
    ],
  },
  '/retention-disposal': {
    labelKey: 'navRetentionDisposal',
    codes: [
      'legal-hold.manage',
      'retention-schedule.confirm',
      'retention-schedule.read',
      'retention-schedule.update',
      'retention.archive.retrieve',
      'retention.dispose.approve',
      'retention.dispose.nominate',
      'retention.extend',
    ],
  },
  '/rfq-gate-replies': {
    labelKey: 'navRfqGateReplies',
    codes: [
      'cancellation.create',
      'endorsement.create',
      'rfq.insurer.update',
      'rfq.read',
    ],
  },
  '/rfqs': {
    labelKey: 'navRfqs',
    codes: [
      'comparison.build',
      'privacy-notice.read',
      'quotation.capture',
      'quotation.negotiate',
      'rfq.communication.log',
      'rfq.create',
      'rfq.insurer.update',
      'rfq.read',
    ],
  },
  '/risk-profiles': {
    labelKey: 'navRiskSurveys',
    codes: [
      'risk-profile.create',
      'risk-profile.read',
      'risk-profile.update',
    ],
  },
  '/ropa-entries': {
    labelKey: 'navRopa',
    codes: [
      'ropa.manage',
    ],
  },
  '/sales-performance': {
    labelKey: 'navSalesPerformance',
    codes: [
      'dashboard.sales.view',
      'sales-target.manage',
    ],
  },
  '/screening-coverage': {
    labelKey: 'navScreeningCoverage',
    codes: [
      'sanctions.screen',
      'screening.run',
    ],
  },
  '/screening-health': {
    labelKey: 'navScreeningHealth',
    codes: [
      'sanctions.screen',
    ],
  },
  '/screening-matches': {
    labelKey: 'navScreeningMatches',
    codes: [
      'sanctions.screen',
    ],
  },
  '/service-requests': {
    labelKey: 'navCustomerRequests',
    codes: [
      'service-request.manage',
    ],
  },
  '/settings/approval-chains': {
    labelKey: 'navApprovalChains',
    codes: [
      'duty-segregation.mode.declare',
      'internal-controls.view',
    ],
  },
  '/settings/claims': {
    labelKey: 'navClaimSettings',
    codes: [
      'claim.followup.manage',
      'claim.read',
      'claim.reassign',
      'claim.required-papers.manage',
    ],
  },
  '/settings/customer-import': {
    labelKey: 'navCustomerImport',
    codes: [
      'customer-import.correct',
      'customer.360-view.read',
      'customer.bulk-import',
      'customer.create',
      'customer.update',
      'policy.check',
    ],
  },
  '/settings/duty-segregation': {
    labelKey: 'navDutySegregation',
    codes: [
      'duty-segregation.mode.declare',
      'internal-controls.view',
      'permission.read',
      'role.create',
      'role.deactivate',
      'role.read',
      'role.update',
      'user.manage',
      'user.mfa.reset',
    ],
  },
  '/settings/email': {
    labelKey: 'navEmailIntegration',
    codes: [
      'diagnostics.view',
      'email.integration.manage',
      'email.integration.read',
    ],
  },
  '/settings/insurance-lines': {
    labelKey: 'navInsuranceLines',
    codes: [
      'insurance-line.create',
      'insurance-line.update',
    ],
  },
  '/settings/job-titles': {
    labelKey: 'navJobTitles',
    codes: [
      'job-title.manage',
    ],
  },
  '/settings/money': {
    labelKey: 'm8MsNav',
    codes: [
      'money-settings.manage',
    ],
  },
  '/settings/needs-questionnaire': {
    labelKey: 'navNeedsQuestionnaire',
    codes: [
      'needs-questionnaire.manage',
    ],
  },
  '/settings/office-copy': {
    labelKey: 'navOfficeCopy',
    codes: [
      'office-data.export',
    ],
  },
  '/settings/org-units': {
    labelKey: 'navOrgUnits',
    codes: [
      'branch.create',
      'branch.deactivate',
      'branch.read',
      'branch.update',
      'department.create',
      'department.deactivate',
      'department.read',
      'department.update',
    ],
  },
  '/settings/renewal': {
    labelKey: 'navRenewalWindow',
    codes: [
      'renewal.read',
      'renewal.window.manage',
      'sla.policy.read',
    ],
  },
  '/settings/roles': {
    labelKey: 'navRoleAdmin',
    codes: [
      'duty-segregation.mode.declare',
      'internal-controls.view',
      'permission.read',
      'role.create',
      'role.deactivate',
      'role.read',
      'role.update',
      'user.manage',
      'user.mfa.reset',
    ],
  },
  '/settings/security': {
    labelKey: 'navSecurity',
    codes: [],
  },
  '/settings/users': {
    labelKey: 'navUserAdmin',
    codes: [
      'duty-segregation.mode.declare',
      'internal-controls.view',
      'permission.read',
      'role.create',
      'role.deactivate',
      'role.read',
      'role.update',
      'user.manage',
      'user.mfa.reset',
    ],
  },
  '/settings/working-calendar': {
    labelKey: 'navWorkingCalendar',
    codes: [
      'calendar.working-week.declare',
      'sla.holiday.create',
      'sla.policy.read',
    ],
  },
  '/sla-dashboard': {
    labelKey: 'navSlaDashboard',
    codes: [
      'sla-dashboard.view',
      'sla.timer.pause',
    ],
  },
  '/sla-policies': {
    labelKey: 'navSlaPolicies',
    codes: [
      'sla.policy.create',
      'sla.policy.deactivate',
      'sla.policy.read',
      'sla.policy.update',
    ],
  },
  '/suspicion-reports': {
    labelKey: 'navSuspicionReports',
    codes: [
      'suspicion.manage',
    ],
  },
  '/training': {
    labelKey: 'navTraining',
    codes: [
      'training.read',
      'training.record',
    ],
  },
  '/transaction-monitoring': {
    labelKey: 'navAmlMonitoring',
    codes: [
      'aml.alert.close',
      'aml.alert.open',
      'aml.escalate',
    ],
  },
  '/trust-account': {
    labelKey: 'm8TaNav',
    codes: [
      'reconciliation-exception.investigate',
      'reconciliation-exception.resolve',
      'trust-account.manage',
      'trust-account.read',
      'voucher.cancel.approve',
      'voucher.cancel.request',
    ],
  },
  '/unpaid-premiums': {
    labelKey: 'm8UpNav',
    codes: [
      'carried-premium.pay.approve',
      'carried-premium.pay.request',
      'receipt.record',
      'uncollected-debt.close.approve',
      'uncollected-debt.close.request',
    ],
  },
  '/up-sell': {
    labelKey: 'navUpSell',
    codes: [
      'privacy-notice.read',
      'up-sell.convert',
      'up-sell.detect',
      'up-sell.read',
    ],
  },
  '/vendors': {
    labelKey: 'navVendors',
    codes: [
      'dpa.approve',
      'vendor.deactivate',
      'vendor.read',
      'vendor.update',
    ],
  },
  '/watchlist-national': {
    labelKey: 'navWatchlistNational',
    codes: [
      'sanctions.screen',
      'screening.list-age.manage',
      'watchlist.national.import',
    ],
  },
  '/watchlist-sync': {
    labelKey: 'navWatchlistSync',
    codes: [
      'sanctions.screen',
    ],
  },
  '/work-hand-overs': {
    labelKey: 'navWorkHandOvers',
    codes: [],
  },
};
