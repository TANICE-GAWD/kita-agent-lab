import { test } from "node:test";
import assert from "node:assert/strict";
import { packet, defaults, replies, review } from "./review.ts";
const march = replies["March + repeat estimate"];
const invoice = replies["Matching paid invoice"];
const check = (extra = [], policy = {}, decision = "pending") =>
  review(
    [...packet, ...extra],
    { ...defaults, ...policy },
    undefined,
    undefined,
    decision,
  );
test("duplicate reply keeps evidence and requests", () => {
  const first = check(march),
    second = check([...march, ...march]);
  assert.deepEqual(second.facts, first.facts);
  assert.deepEqual(second.requests, first.requests);
  assert.equal(second.arrivals.at(-1).type, "Duplicate · counted once");
});
test("wrong account leaves March open", () => {
  const result = check(replies["March · wrong account"]);
  assert.match(result.requests.March, /4821/);
  assert.match(result.draft, /9172/);
});
test("conflict overrides waiver", () => {
  for (const proof of [true, false]) {
    const result = check(replies["Invoice · different amount"], { proof });
    assert.equal(result.eligible, 0);
    assert.equal(result.ratio, 1.2);
    assert.match(result.checks[2].detail, /18,000 vs \$16,000/);
    assert.ok(result.human.some((line) => line.includes("conflicting")));
    assert.ok(!result.requests.invoice);
  }
});
test("proof waiver and restoration", () => {
  const waived = check([], { proof: false });
  assert.equal(waived.ratio, 1.2);
  assert.equal(waived.proposal.adjusted, "1.38×");
  assert.deepEqual(Object.keys(waived.requests), ["March"]);
  assert.equal(check().ratio, 1.2);
});
test("equal threshold passes with two requests", () => {
  const result = check([], { min: 1.2 });
  assert.equal(result.checks[0].status, "Pass");
  assert.deepEqual(Object.keys(result.requests), ["March", "invoice"]);
});
test("complete file below minimum needs human review only", () => {
  const result = check([...march, ...invoice], { min: 1.4 }, "accept");
  assert.equal(result.checks[0].status, "Flag");
  assert.equal(result.draft, "");
  assert.ok(result.human.length);
});
test("all cited values exist on their source pages", () => {
  for (const extra of Object.values(replies)) {
    const result = check(extra);
    assert.ok(result.facts.length >= 7);
    for (const fact of result.facts)
      assert.ok(fact.doc.pages[fact.page - 1].includes(fact.value));
  }
});
test("complete evidence passes and disabled checks skip requests", () => {
  assert.deepEqual(
    check([...march, ...invoice], {}, "accept").checks.map((c) => c.status),
    ["Pass", "Pass", "Pass"],
  );
  assert.equal(check([], { months: false, proof: false }).draft, "");
});
test("disabled DSCR removes the finding and missing input requests", () => {
  const result = review([], { min: 0, months: false, proof: false });
  assert.equal(result.checks[0].status, "Skipped");
  assert.deepEqual(result.requests, {});
  assert.deepEqual(result.human, []);
});
test("wrong invoice borrower prevents a waived add-back", () => {
  const result = review(
    [
      ...packet,
      {
        id: "Paid invoice",
        name: "Other",
        pages: ["Another shop\nPaid invoice\nEmergency repair: $18,000"],
      },
    ],
    { ...defaults, proof: false },
  );
  assert.equal(result.eligible, 0);
  assert.equal(result.checks[2].status, "Flag");
});
import { pilotPlan, examples } from "./pilot.ts";
test("pilot plan compares fixed examples with the selected threshold", () => {
  const plan = pilotPlan(packet, { ...defaults, min: 1.4 });
  for (const [name, , , expected] of examples) {
    assert.ok(plan.includes(name) && plan.includes(expected));
  }
  assert.match(plan, /Actual, fixed policy: 1.38× \(Pass\)/);
  assert.match(plan, /Actual, selected policy: 1.38× \(Flag\)/);
  assert.match(plan, /https:\/\/demo.kita.ai/);
});

test("payment verifies the invoice but the reviewer controls the adjustment", () => {
  const docs = [...march, ...invoice];
  const pending = check(docs);
  assert.equal(pending.ratio, 1.2);
  assert.equal(pending.proposal.adjusted, "1.38×");
  assert.equal(pending.proposal.approval, "Pending");
  assert.equal(pending.draft, "");
  assert.equal(check(docs, {}, "accept").ratio, 1.38);
  assert.equal(check(docs, {}, "reject").ratio, 1.2);
  const evidence = check(docs, {}, "evidence");
  assert.match(evidence.draft, /maintenance history/);
  assert.equal(evidence.eligible, 0);
  assert.equal(
    check(
      [...docs, ...replies["Invoice · different amount"]],
      { proof: false },
      "accept",
    ).eligible,
    0,
  );
  assert.match(
    pilotPlan([...packet, ...docs], defaults, "accept"),
    /Approval: Accepted/,
  );
});
