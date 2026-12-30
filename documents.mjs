export const note =
  "A machine shop wants to finance a new CNC machine. The owner claims an $18,000 emergency repair was a one-time expense. Please review January through March statements.";
export const shop = "Westfield Machine Works";
const doc = (name, ...pages) => ({
  id: name,
  name,
  pages: pages.map((page) => shop + "\n" + page),
});
const statement = (month, account = "4821") =>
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
// Sample facts reference the exact line on each bundled page.
export const sampleFields = {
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
};

export const pageId = (doc, page) =>
  doc.id.toLowerCase().replaceAll(" ", "-") + "-" + page;
export const allDocs = [
  ...new Set([...packet, ...Object.values(replies).flat()]),
];
export function documentType(doc) {
  const first = sampleFields[doc.id]?.[0][0];
  return first === "Account"
    ? "Bank statement"
    : first === "Payment status"
      ? "Invoice"
      : doc.name;
}
