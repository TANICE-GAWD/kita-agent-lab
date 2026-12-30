export type Doc = { id: string; name: string; pages: string[] };
export type Decision = "pending" | "accept" | "reject" | "evidence";
export const defaults = { min: 1.25, months: true, proof: true };
export const note =
  "A machine shop wants to finance a new CNC machine. The owner claims an $18,000 emergency repair was a one-time expense. Please review January through March statements.";
const shop = "Westfield Machine Works";
const doc = (name: string, ...pages: string[]): Doc => ({
  id: name,
  name,
  pages: pages.map((page) => shop + "\n" + page),
});
const statement = (month: string, account = "4821") =>
  "Bank statement\nOperating account ending " +
  account +
  "\nPeriod: " +
  month +
  " 2026";
const estimate = doc(
  "Repair estimate",
  "Repair estimate\nEmergency repair: $18,000",
);
export const packet = [
  doc(
    "Annual financial summary",
    "Annual financial summary\nCash available for debt service: $120,000",
    "Expense detail\nEmergency repair: $18,000",
  ),
  doc(
    "Debt schedule",
    "Debt schedule\nAnnual debt service: $100,000\nIncludes proposed CNC financing",
  ),
  doc("Bank statements", statement("January"), statement("February")),
  estimate,
];
export const replies = {
  "March + repeat estimate": [
    doc("March statement", statement("March")),
    estimate,
  ],
  "Matching paid invoice": [
    doc("Paid invoice", "Paid invoice\nEmergency repair: $18,000"),
  ],
  "March · wrong account": [
    doc("Other account statement", statement("March", "9172")),
  ],
  "Invoice · different amount": [
    doc("Disputed invoice", "Paid invoice\nEmergency repair: $16,000"),
  ],
};
export const periods = ["January", "February", "March"];
const money = (amount: number) =>
  "$" + amount.toLocaleString("en-US", { maximumFractionDigits: 2 });
// Sample facts reference the exact line on each bundled page.
const sampleFields = {
  "Annual financial summary": [["Available cash"], ["Repair claim"]],
  "Debt schedule": [["Annual debt service"]],
  "Bank statements": [
    ["Account", "Period"],
    ["Account", "Period"],
  ],
  "March statement": [["Account", "Period"]],
  "Other account statement": [["Account", "Period"]],
  "Repair estimate": [["Estimate"]],
  "Paid invoice": [["Payment status", "Invoice amount"]],
  "Disputed invoice": [["Payment status", "Invoice amount"]],
} as const;
export function review(
  docs: Doc[],
  policy: typeof defaults,
  account = "4821",
  borrower = shop,
  decision: Decision = "pending",
) {
  const seen = new Set<string>();
  const facts: { doc: Doc; page: number; value: string; label: string }[] = [];
  const amounts = {
    cash: new Set<number>(),
    debt: new Set<number>(),
    claim: new Set<number>(),
    invoice: new Set<number>(),
    paid: new Set<number>(),
  };
  const found = new Set<string>();
  let ambiguous = false;
  const human: string[] = [];
  const arrivals = docs.map((doc) => {
    if (seen.has(doc.id)) return { doc, type: "Duplicate · counted once" };
    seen.add(doc.id);
    const fields = sampleFields[doc.id as keyof typeof sampleFields];
    const type =
      fields?.[0][0] === "Account"
        ? "Bank statement"
        : fields?.[0][0] === "Payment status"
          ? "Invoice"
          : doc.name;
    doc.pages.forEach((page, index) => {
      const lines = page.split("\n");
      const labels: readonly string[] = fields?.[index] ?? [];
      const cite = (label: string, value: string) =>
        facts.push({ doc, page: index + 1, label, value });
      labels.forEach((label, i) => {
        const value = lines[i + (labels[0] === "Payment status" ? 1 : 2)];
        cite(label, value);
        const amount = Number(value.split("$")[1]?.replaceAll(",", ""));
        if (label === "Available cash") amounts.cash.add(amount);
        if (label === "Annual debt service") amounts.debt.add(amount);
        if (label === "Repair claim") amounts.claim.add(amount);
        if (label === "Period" && lines[2].endsWith(account))
          found.add(value.split(" ")[1].toLowerCase());
        if (label === "Invoice amount") {
          cite("Borrower", lines[0]);
          if (lines[0] !== borrower) {
            ambiguous = true;
            human.push("Verify the invoice borrower in " + doc.name + ".");
          } else {
            amounts.invoice.add(amount);
            if (lines[1] === "Paid invoice") amounts.paid.add(amount);
          }
        }
      });
    });
    return { doc, type };
  });
  const { cash, debt, claim, invoice, paid } = amounts;
  const [base] = cash,
    [service] = debt,
    [repair] = claim;
  const conflict =
    ambiguous ||
    claim.size > 1 ||
    invoice.size > 1 ||
    (invoice.size === 1 && claim.size === 1 && !invoice.has(repair));
  const assumption =
    repair > 0 && !policy.proof && !paid.has(repair) && !conflict;
  const matched = !conflict && repair > 0 && paid.has(repair);
  const canReview = matched || assumption;
  const eligible = canReview && decision === "accept" ? repair : 0;
  const approval = {
    pending: "Pending",
    accept: "Accepted",
    reject: "Rejected",
    evidence: "Evidence requested",
  }[decision];
  if (canReview)
    human.push(
      "Add-back approval · " +
        approval +
        ". " +
        (decision === "accept"
          ? "Reviewer accepted the repair as non-recurring."
          : decision === "reject"
            ? "Reviewer excluded the repair."
            : "Confirm whether the repair was a one-time expense."),
    );
  const missing = periods.filter((m) => !found.has(m.toLowerCase()));
  const requests: Record<string, string> = {};
  const reason =
    cash.size > 1 || debt.size > 1
      ? "Conflicting financial inputs"
      : !cash.size
        ? "Missing available cash"
        : !debt.size
          ? "Missing annual debt service"
          : !service
            ? "Zero debt service"
            : "";
  const ratio = reason ? null : (base + eligible) / service;
  const enabled = policy.min > 0;
  const pass =
    ratio !== null &&
    Math.round((base + eligible) * 100) * 100 >=
      Math.round(service * 100) * Math.round(policy.min * 100);
  const display =
    ratio === null
      ? "Unable to calculate"
      : (Number(ratio.toFixed(2)) === policy.min && ratio !== policy.min
          ? String(ratio)
          : ratio.toFixed(2)) + "×";
  if (enabled && (reason || !pass))
    human.push(
      reason ||
        "DSCR below " + policy.min.toFixed(2) + "×. Review repayment capacity.",
    );
  if (conflict && !ambiguous)
    human.push(
      "Resolve conflicting repair amounts before counting an add-back.",
    );
  if (assumption) human.push("Policy assumption · invoice proof waived.");
  if (enabled && !cash.size)
    requests.cash =
      "annual financial summary showing cash available for debt service";
  if (enabled && !debt.size)
    requests.debt = "debt schedule showing annual debt service";
  if (policy.months)
    for (const month of missing)
      requests[month] =
        month + " 2026 statement for operating account ending " + account;
  if (canReview && decision === "evidence")
    requests.recurrence =
      "maintenance history and a written explanation of why the " +
      money(repair) +
      " repair was a one-time expense";
  if (repair && !canReview && !conflict)
    requests.invoice =
      "paid invoice for the " + money(repair) + " emergency repair";
  const checks = [
    {
      name: "Debt service coverage",
      status: !enabled ? "Skipped" : reason ? "Watch" : pass ? "Pass" : "Flag",
      value: display,
      detail: !enabled
        ? "Minimum DSCR disabled"
        : reason ||
          money(base + eligible) +
            " ÷ " +
            money(service) +
            " · Minimum " +
            policy.min.toFixed(2) +
            "×",
    },
    {
      name: "Bank statement coverage",
      status: !policy.months ? "Skipped" : missing.length ? "Watch" : "Pass",
      value: missing.length ? missing.join(", ") + " missing" : "Complete",
      detail:
        "Account ••" +
        account +
        " · Expected Jan–Mar 2026 · Found " +
        (periods.filter((m) => found.has(m.toLowerCase())).join(", ") ||
          "none"),
    },
    {
      name: "Repair add-back",
      status: conflict
        ? "Flag"
        : canReview
          ? decision === "accept"
            ? "Pass"
            : decision === "reject"
              ? "Flag"
              : "Watch"
          : requests.invoice
            ? "Watch"
            : "Pass",
      value: money(eligible) + " eligible",
      detail: ambiguous
        ? "Verify invoice borrower"
        : conflict
          ? "Conflicting amounts · " +
            [...claim, ...invoice].map(money).join(" vs ")
          : canReview
            ? (matched ? "Paid invoice matched" : "Proof waived") +
              " · Approval " +
              approval.toLowerCase()
            : requests.invoice
              ? "Paid invoice required for " + money(repair)
              : repair
                ? "Paid invoice matched"
                : "No repair claim",
    },
  ];
  const proposal = canReview
    ? {
        matched,
        approval,
        amount: money(repair),
        reported: reason
          ? "Unable to calculate"
          : (base / service).toFixed(2) + "×",
        adjusted: reason
          ? "Unable to calculate"
          : ((base + repair) / service).toFixed(2) + "×",
      }
    : null;
  const last = docs.at(-1)?.id;
  const intro =
    last === "Repair estimate" && docs.length > 4 && found.has("march")
      ? "Thanks for sending the March statement. We also received another copy of the repair estimate."
      : last === "Other account statement"
        ? "Thanks for the statement. It covers account ending 9172."
        : last === "Paid invoice"
          ? "Thank you for the paid invoice."
          : last === "Disputed invoice"
            ? "Thank you for sending the invoice. Our team is reviewing the difference in amounts."
            : "Thank you for sharing your loan documents.";
  const list = Object.values(requests);
  const draft = list.length
    ? "Subject: Loan application follow-up\n\nHi there,\n\n" +
      intro +
      " Could you please send the following?\n\n" +
      list.map((item) => "• " + item).join("\n") +
      "\n\nThank you,\nCredit team"
    : "";
  return {
    arrivals,
    facts,
    checks,
    human,
    requests,
    draft,
    ratio,
    eligible,
    proposal,
  };
}
