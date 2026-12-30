import {
  defaults,
  packet,
  note,
  replies,
  review,
  type Doc,
  type Decision,
  type Reading,
} from "./review.ts";
const march = replies["March + repeat estimate"];
const invoice = replies["Matching paid invoice"];
const conflict = replies["Invoice · different amount"];
export const examples = [
  [
    "March and repeat estimate",
    march,
    {},
    "1.20×. Request only the paid invoice.",
  ],
  [
    "Replay the same reply twice",
    [...march, ...march],
    {},
    "Same evidence and requests. Record duplicate arrivals.",
  ],
  [
    "March for account 9172",
    replies["March · wrong account"],
    {},
    "Request March for account 4821 and the paid invoice.",
  ],
  [
    "$16,000 invoice against $18,000 claim",
    conflict,
    {},
    "1.20×. Exclude the disputed repair and refer both amounts to a reviewer.",
  ],
  [
    "Same conflict with proof waived",
    conflict,
    { proof: false },
    "1.20×. Keep the $0 add-back and human review.",
  ],
  [
    "Initial packet with proof waived",
    [],
    { proof: false },
    "1.20× reported, 1.38× proposed. Request only March.",
  ],
  [
    "Restore proof on initial packet",
    [],
    {},
    "1.20×. Request March and the paid invoice.",
  ],
  [
    "Initial packet at 1.20× minimum",
    [],
    { min: 1.2 },
    "Pass DSCR. Both requests remain.",
  ],
  [
    "March and matching invoice",
    [...march, ...invoice],
    {},
    "1.20× reported, 1.38× proposed. Approval pending. No email.",
  ],
  [
    "Reviewer accepts the repair",
    [...march, ...invoice],
    {},
    "1.38×. All checks pass. No email.",
    "accept",
  ],
  [
    "Complete packet at 1.40× minimum",
    [...march, ...invoice],
    { min: 1.4 },
    "Flag DSCR for human review. No email.",
    "accept",
  ],
] as const;
function outcome(result: ReturnType<typeof review>) {
  const { checks, requests, arrivals } = result;
  const duplicates = arrivals.filter((a) =>
    a.type.startsWith("Duplicate"),
  ).length;
  return (
    checks[0].value +
    " (" +
    checks[0].status +
    "), " +
    checks[2].value +
    (result.proposal
      ? " · Proposed " +
        result.proposal.adjusted +
        " · " +
        result.proposal.approval
      : "") +
    ". " +
    (Object.values(requests).join("; ") || "No email") +
    (duplicates ? ". Duplicates: " + duplicates : "") +
    "."
  );
}
export function pilotPlan(
  docs: Doc[],
  policy: typeof defaults,
  decision: Decision = "pending",
  readings?: Record<string, Reading>,
  provider = "Sample facts",
) {
  const current = review(
    docs,
    policy,
    undefined,
    undefined,
    decision,
    readings,
  );
  const lines = [
    "# CNC equipment loan pilot plan",
    note,
    "## Selected policy",
    "- Minimum DSCR: " + policy.min.toFixed(2) + "×",
    "- Flag missing bank months: " + (policy.months ? "Yes" : "No"),
    "- Require paid invoice: " + (policy.proof ? "Yes" : "No"),
    "## Sample inputs",
    ...packet.map(
      (doc) =>
        "- " +
        doc.name +
        ": " +
        doc.pages
          .map((page) => page.split("\n").slice(1).join(" · "))
          .join("; "),
    ),
    "## Current review",
    "Document reader: " + provider,
    "Arrivals: " + docs.map((doc) => doc.name).join(", "),
    ...current.checks.map(
      (c) =>
        "- " + c.name + " — " + c.status + " · " + c.value + " · " + c.detail,
    ),
    ...(current.proposal
      ? [
          "Reported DSCR: " +
            current.proposal.reported +
            " · Proposed: " +
            current.proposal.adjusted +
            " · Approval: " +
            current.proposal.approval,
        ]
      : []),
    "Open requests: " + (Object.values(current.requests).join("; ") || "None"),
    ...current.human.map((line) => "- " + line),
    "## Test pack",
    "Fixed examples use 1.25×, January–March coverage and paid invoice proof unless specified. The selected policy column applies your settings to the same evidence.",
    ...examples.flatMap(([name, extra, settings, expected, action]) => [
      "### " + name,
      "- Expected: " + expected,
      "- Actual, fixed policy: " +
        outcome(
          review(
            [...packet, ...extra],
            { ...defaults, ...settings },
            undefined,
            undefined,
            action,
          ),
        ),
      "- Actual, selected policy: " +
        outcome(
          review([...packet, ...extra], policy, undefined, undefined, action),
        ),
    ]),
    "### Source verification",
    "- Expected: Each cited value appears on its linked page.",
    "- Actual: " +
      current.facts.filter((f) => f.doc.pages[f.page - 1].includes(f.value))
        .length +
      " of " +
      current.facts.length +
      " citations matched.",
    "## Questions for the reviewer",
    "- Which documents prove that the repair was paid and unlikely to recur?",
    "- Who resolves conflicting amounts or statements for the wrong account?",
    "- When should a low DSCR trigger escalation?",
    "[Request a Kita demo with your team’s policy](https://demo.kita.ai/)",
  ];
  return lines.join("\n\n") + "\n";
}
