/**
 * 🔴 OWNER DECISION 167/4 — WHETHER A CUSTOMER'S PAPER CARRIES THE OFFICE'S COMMISSION RATE.
 *
 * «إعداد للمكتب "إظهار نسبة العمولة على ورق العميل" (نعم/لا). ما يُطبَع فقط؛ ⛔ الحساب لا يُمَسّ».
 *
 * ## WHY A FILE FOR ONE BOOLEAN
 *
 * TWO documents print the figure and they live in different modules — the quotation comparison and
 * the recommendation report. A second copy of «does this office print it» is a second answer to
 * it, and the two papers going out of step is exactly the kind of thing nobody would notice until
 * a customer compared them.
 *
 * ⛔ AND IT IS NOT A CONVENTION. The templates take the flag as an ARGUMENT, so a renderer that
 * forgets it is a compile error rather than a document that prints what the office turned off.
 *
 * ## ⛔ WHAT THIS DOES NOT TOUCH, WHICH HER RULING SAYS TWICE
 *
 * No computation. Not a rate, not a ledger entry, not a reconciliation figure, not an override
 * threshold. `commission-on-customer-paper.spec.ts` asserts that by name against the commission
 * module's own source, because «the computation is not touched» is the kind of promise that is
 * only worth as much as the thing checking it.
 *
 * And nothing INTERNAL. The ledger, the dashboards, `/insurer-accounting` and the officer's own
 * quotation screens keep the figure: her words are «ما يُطبَع فقط», and an office that does not
 * want the rate on a customer's copy is not asking to stop seeing its own commission.
 */

/** PURE. Reads as a function rather than a field so a call site cannot pass the wrong office's. */
export function commissionIsPrintedForCustomer(office: {
  showCommissionOnCustomerPaper: boolean;
}): boolean {
  return office.showCommissionOnCustomerPaper;
}
