import { pilotPlan } from "./pilot.ts";
import { review, packet, note, replies, defaults, type Doc } from "./review.ts";
const get = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const input = (id: string) => get<HTMLInputElement>(id);
const result = get("result"),
  run = get<HTMLButtonElement>("run"),
  state = get("state");
const dialog = document.querySelector("dialog")!;
const article = document.querySelector("article")!;
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const icons = [
  "M6 3h8l5 5v13H5V3h1M14 3v6h5M9 13h6M9 17h4",
  "M5 20V9M12 20V4M19 20v-7",
  "M3 9h18L12 3zM5 12v6m7-6v6m7-6v6M3 21h18",
  "M5 3h14v18l-4-2-3 2-3-2-4 2zM9 8h6m-6 4h6",
  "M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4M8 12h8",
  "M4 7h16M4 17h16M8 5v4m8 6v4",
  "M12 3l8 3v6q0 6-8 9-8-3-8-9V6zM8 12l3 3 5-6",
  "M3 5h18v14H3zM3 6l9 7 9-7",
];
const icon = (i: number) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  icons[i] +
  '"/></svg>';
const steps = [
  ["Classify documents", "Identify each document and its role"],
  ["Sample extractions", "Link each value to its source page"],
  ["Check guardrails", "Apply your credit policy"],
  ["Draft follow-up", "Request missing evidence"],
];
const ready =
  '<div class="scene" aria-hidden="true"><div class="paper"></div><div class="paper"></div><div class="paper"></div><div class="badge">' +
  icon(4) +
  '</div></div><div class="ready"><h2>Ready to review</h2><p>Run the review to see how the agent reads the packet, applies your rules and drafts a follow-up.</p></div>' +
  steps
    .map(
      ([title, description], i) =>
        '<div class="step"><span class="icon">' +
        icon(i + 4) +
        "</span><div><strong>" +
        title +
        "</strong><small>" +
        description +
        "</small></div><em>0" +
        (i + 1) +
        "</em></div>",
    )
    .join("");
let docs: Doc[] = [],
  history: (keyof typeof replies)[] = [],
  version = 0;
let previous: ReturnType<typeof review> | undefined;
function list() {
  get("count").textContent = docs.length + " files";
  get("docs").innerHTML = docs
    .map(
      (doc, i) =>
        '<button class="file" data-file="' +
        i +
        '"><span class="icon">' +
        icon(i < 4 ? i : 0) +
        "</span>" +
        escape(doc.name) +
        "<small>" +
        doc.pages.length +
        " p" +
        (doc.pages.length === 1 ? "age" : "ages") +
        " &nbsp; ›</small></button>",
    )
    .join("");
}
function clear() {
  version++;
  previous = undefined;
  state.textContent = "Ready";
  state.className = "";
  result.innerHTML = ready;
  get("error").textContent = "";
  run.disabled = false;
  run.textContent = "▷   Run review";
}
get("reset").onclick = () => {
  for (const key of ["proof", "months"]) input(key).checked = true;
  input("min").value = "1.25";
  input("note").value = note;
  history = [];
  docs = [...packet];
  clear();
  list();
};
get("reset").click();
function source(doc: Doc, index = 1, value = "") {
  get("source").textContent = doc.name + " · Page " + index;
  article.replaceChildren();
  dialog.showModal();
  for (const [i, page] of doc.pages.entries()) {
    if (value && i !== index - 1) continue;
    const section = document.createElement("div");
    const text = escape(page);
    section.innerHTML =
      "<b>Page " +
      (i + 1) +
      "</b>\n\n" +
      (value
        ? text.replace(escape(value), "<mark>" + escape(value) + "</mark>")
        : text) +
      "\n\n";
    article.append(section);
  }
}
get("close").onclick = () => dialog.close();
get("docs").onclick = (e) => {
  const button = (e.target as Element).closest("button");
  if (button) source(docs[Number(button.dataset.file)]);
};
const item = (tag: string, content: string) =>
  '<div class="entry"><span class="tag ' +
  tag +
  '">' +
  tag +
  "</span>" +
  content +
  "</div>";
function compare(before: string, after: string) {
  const show = (text: string, other: string) =>
    text
      .split("\n")
      .map((line) => {
        const safe = escape(line);
        return line && !other.split("\n").includes(line)
          ? "<mark>" + safe + "</mark>"
          : safe;
      })
      .join("\n");
  return (
    '<details open><summary>Compare drafts</summary><div class="comparison"><div><strong>Previous draft</strong><pre>' +
    show(before, after) +
    "</pre></div><div><strong>Current draft</strong><pre>" +
    show(after, before) +
    "</pre></div></div></details>"
  );
}
async function execute() {
  if (!input("min").reportValidity()) {
    clear();
    return;
  }
  get("error").textContent = "";
  const current = ++version;
  const policyChange = previous && docs.length === previous.arrivals.length;
  const policy = {
    min: input("min").valueAsNumber,
    months: input("months").checked,
    proof: input("proof").checked,
  };
  const next = review(docs, policy);
  const before = previous?.draft;
  state.textContent = "Running";
  state.className = "active";
  run.disabled = true;
  result.innerHTML = "";
  const stages = [
    item("Extract", "Sample deal note · " + escape(note)) +
      next.arrivals
        .map(({ doc, type }) =>
          item("Extract", escape(doc.name) + " · " + type),
        )
        .join(""),
    next.facts
      .map((fact, i) =>
        item(
          "Extract",
          fact.label +
            " · " +
            escape(fact.value) +
            ' <button data-fact="' +
            i +
            '">' +
            escape(fact.doc.name) +
            " p. " +
            fact.page +
            "</button>",
        ),
      )
      .join(""),
    next.checks
      .map((check) =>
        item(
          "Rule",
          "<strong>" +
            check.name +
            '</strong> <span class="status ' +
            check.status +
            '">' +
            check.status +
            "</span><p>" +
            check.value +
            " · " +
            check.detail +
            "</p>",
        ),
      )
      .join(""),
    Object.values(next.requests)
      .map((request) => item("Rule", "Request · " + request))
      .join("") || item("Rule", "No open document requests"),
  ];
  for (const [index, stage] of stages.entries()) {
    if (current !== version) return;
    state.textContent = steps[index][0];
    result.innerHTML += "<h3>" + steps[index][0] + "</h3>" + stage;
    if (!previous) await new Promise((resolve) => setTimeout(resolve, 450));
  }
  if (current !== version) return;
  const changes = previous
    ? next.checks.flatMap((check, i) => {
        const old = previous!.checks[i];
        return old.value === check.value && old.status === check.status
          ? []
          : [
              check.name +
                " · " +
                old.value +
                " (" +
                old.status +
                ") → " +
                check.value +
                " (" +
                check.status +
                ")",
            ];
      })
    : [];
  if (previous)
    for (const key of Object.keys(previous.requests))
      if (!next.requests[key])
        changes.push(
          (policyChange
            ? "Policy changed · request removed · "
            : "Request closed · ") + previous.requests[key],
        );
  if (previous) {
    for (const [key, request] of Object.entries(next.requests)) {
      if (!previous.requests[key])
        changes.push(
          (policyChange
            ? "Policy changed · request added · "
            : "Request reopened · ") + request,
        );
    }
    if (!changes.length) changes.push("No change to checks or requests.");
  }
  const evidence = result.innerHTML;
  const human = next.human.length
    ? next.human
    : ["Review the verified evidence and make the credit decision."];
  result.innerHTML =
    '<button id="download">Download pilot plan</button><h3>' +
    (next.draft ? "Follow-up email" : "Review summary") +
    "</h3>" +
    item(
      "Rule",
      next.draft
        ? '<button id="copy">Copy email</button><label for="draft">Edit current draft</label><textarea id="draft" rows="10"></textarea>'
        : "All document requests resolved.",
    ) +
    '<div id="comparison"></div>' +
    (previous
      ? "<h3>" + (policyChange ? "Policy review" : "Evidence update") + "</h3>"
      : "") +
    changes.map((change) => item("Rule", change)).join("") +
    human.map((text) => item("Human", escape(text))).join("") +
    ('<h3>Borrower reply</h3><select id="reply" aria-label="Borrower reply">' +
      Object.keys(replies)
        .map((key) => "<option>" + key + "</option>")
        .join("") +
      '</select><button id="send">Apply reply</button>' +
      (history.length
        ? '<label for="rewind">Rewind to</label><select id="rewind"><option value="' +
          history.length +
          '">Current review</option><option value="0">Initial packet</option>' +
          history
            .slice(0, -1)
            .map(
              (key, i) =>
                '<option value="' +
                (i + 1) +
                '">After reply ' +
                (i + 1) +
                " · " +
                key +
                "</option>",
            )
            .join("") +
          "</select>"
        : "")) +
    "<details open><summary>Full execution trace</summary>" +
    evidence +
    "</details>";
  previous = next;
  state.textContent = "Complete";
  run.disabled = false;
  run.textContent = "↻   Run again";
  get("download").onclick = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([pilotPlan(docs, policy)], {
        type: "text/markdown;charset=utf-8",
      }),
    );
    link.download = "kita-cnc-pilot-plan.md";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  const updateComparison = () => {
    if (before !== undefined && (before || next.draft))
      get("comparison").innerHTML = compare(
        before || "No email required",
        next.draft || "No email required",
      );
  };
  updateComparison();
  if (next.draft) {
    const editor = get<HTMLTextAreaElement>("draft");
    editor.value = next.draft;
    editor.oninput = () => {
      next.draft = editor.value;
      get("copy").textContent = "Copy email";
      updateComparison();
    };
    get("copy").onclick = async () => {
      try {
        await navigator.clipboard.writeText(next.draft);
        get("copy").textContent = "Copied";
      } catch {
        get("copy").textContent = "Select and copy the email below";
      }
    };
  }
  result.querySelectorAll<HTMLButtonElement>("[data-fact]").forEach(
    (button) =>
      (button.onclick = () => {
        const fact = next.facts[Number(button.dataset.fact)];
        source(fact.doc, fact.page, fact.value);
      }),
  );

  get("send").onclick = () => {
    history.push(get<HTMLSelectElement>("reply").value as keyof typeof replies);
    replay();
  };
  if (history.length)
    get("rewind").onchange = () => {
      history.length = Number(input("rewind").value);
      replay();
    };
}
function replay() {
  docs = [...packet, ...history.flatMap((key) => replies[key])];
  list();
  execute();
}
run.onclick = execute;
for (const key of ["min", "proof", "months"])
  input(key).onchange = () => {
    if (previous || state.classList.contains("active")) execute();
  };
