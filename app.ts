import { pageId } from "./documents.mjs";
import { pilotPlan } from "./pilot.ts";
import {
  review,
  packet,
  note,
  replies,
  defaults,
  type Doc,
  type Decision,
  type Reading,
} from "./review.ts";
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
  ["Document readings", "Link each value to its source page"],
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
let decision: Decision = "pending";
let presenting = false;
let position = 0;
let timer: number | undefined;
const slide = get("slide");
const controls = get("controls");
const mode = get<HTMLSelectElement>("mode");
let readings: Record<string, Reading> = {};
let provider = "";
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
  pause();
  const live = mode.value === "live";
  get("disclosure").textContent = live
    ? "Live document reading · Local credit rules and simulated follow-up."
    : "Simulation · Preloaded sample facts and local rules. No live AI calls.";
  owners.Extract = live
    ? [
        "Document reader · " + (provider || "Live"),
        "The provider reads the sample images. The sandbox checks the returned text against each source page before using it.",
      ]
    : sampleOwner;
  slide.hidden = true;
  result.hidden = false;
  controls.hidden = true;
  previous = undefined;
  state.textContent = "Ready";
  state.className = "";
  result.innerHTML = ready;
  get("error").textContent = "";
  get("readerInfo").textContent = live
    ? "Reads only the sample images on the server."
    : "Uses the built-in sample readings.";
  run.disabled = false;
  run.textContent = "▷   Run review";
}
get("reset").onclick = () => {
  mode.value = "sample";
  readings = {};
  provider = "";
  for (const key of ["proof", "months"]) input(key).checked = true;
  input("min").value = "1.25";
  input("note").value = note;
  decision = "pending";
  history = [];
  docs = [...packet];
  clear();
  list();
};
function source(doc: Doc, index = 1, value = "") {
  pause();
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
    const image = document.createElement("img");
    image.src = "pages/" + pageId(doc, i + 1) + ".png";
    image.alt = doc.name + " page " + (i + 1);
    section.append(image);
    article.append(section);
  }
}
get("close").onclick = () => dialog.close();
get("docs").onclick = (e) => {
  const button = (e.target as Element).closest("button");
  if (button) source(docs[Number(button.dataset.file)]);
};
const owners = {
  Extract: [
    "AI Model · simulated",
    "A model can recognize document types and read values from a page. Here the sample fields and citations are preloaded.",
  ],
  Agent: [
    "AI Agent · simulated",
    "An agent tracks what arrived, identifies open requests and prepares the next message. This exercise uses fixed templates and local state.",
  ],
  Rule: [
    "Deterministic Rule",
    "A fixed rule compares evidence with policy. The same inputs always produce the same result.",
  ],
  Human: [
    "Human",
    "A reviewer weighs context, resolves exceptions and decides whether an expense is non-recurring. Your team owns the credit decision.",
  ],
};
const sampleOwner = owners.Extract;
get("reset").click();
mode.onchange = () => {
  decision = "pending";
  clear();
  execute();
};
type Owner = keyof typeof owners;
const item = (tag: Owner, content: string, doc?: Doc) =>
  '<div class="entry" data-doc="' +
  (doc ? docs.indexOf(doc) : -1) +
  '"><button class="tag ' +
  tag +
  '">' +
  owners[tag][0] +
  "</button>" +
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
  const sameEvidence = previous && docs.length === previous.arrivals.length;
  const policy = {
    min: input("min").valueAsNumber,
    months: input("months").checked,
    proof: input("proof").checked,
  };
  pause();
  const live = mode.value === "live";
  const ids = [
    ...new Set(
      docs.flatMap((doc) => doc.pages.map((_, i) => pageId(doc, i + 1))),
    ),
  ].filter((id) => !readings[id]);
  if (live && ids.length) {
    run.disabled = true;
    state.textContent = "Reading images";
    result.innerHTML = "";
    slide.hidden = true;
    result.hidden = false;
    controls.hidden = true;
    try {
      const response = await fetch("/api/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pages: ids }),
        signal: AbortSignal.timeout(30000),
      });
      const data = await response.json();
      if (current !== version) return;
      if (!response.ok) throw Error(data.error);
      if (
        !ids.every((id) => data.readings?.[id]) ||
        (provider && provider !== data.provider)
      )
        throw Error("Reading incomplete.");
      provider = data.provider;
      Object.assign(readings, data.readings);
      owners.Extract[0] = "Document reader · " + provider;
    } catch (error) {
      if (current !== version) return;
      clear();
      const reason =
        error instanceof Error && error.message.startsWith("Unverified page:")
          ? error.message
          : "Live extraction unavailable.";
      get("error").textContent =
        reason + " Check the document manually or switch to Sample facts.";
      result.innerHTML = item(
        "Human",
        escape(reason) + " Review paused. No credit checks were run.",
      );
      state.textContent = "Needs review";
      return;
    }
  }
  const next = review(
    docs,
    policy,
    undefined,
    undefined,
    decision,
    live ? readings : undefined,
  );
  if (!next.proposal) decision = "pending";
  const proposal = next.proposal;
  const reviewerChange =
    sameEvidence &&
    previous?.proposal &&
    proposal &&
    previous.proposal.approval !== proposal.approval;
  const policyChange = sameEvidence && !reviewerChange;
  const approval = proposal
    ? item(
        "Human",
        "<strong>" +
          proposal.amount +
          " repair · " +
          proposal.approval +
          "</strong>" +
          "<p>Reported DSCR <b>" +
          proposal.reported +
          "</b> · Proposed adjusted DSCR <b>" +
          proposal.adjusted +
          "</b></p>" +
          (proposal.matched
            ? "<p>Invoice received ✓ · Amount matches ✓ · Payment confirmed ✓</p>"
            : "<p>Invoice proof waived by policy.</p>") +
          "<p>Was this a one-time expense? The reviewer must assess whether it could recur.</p>" +
          '<div class="actions"><button data-decision="accept">Accept add-back</button><button data-decision="reject">Reject add-back</button><button data-decision="evidence">Request evidence</button></div>',
      )
    : "";
  const before = previous?.draft;
  get("readerInfo").textContent = live
    ? provider + " · Verified against the sample pages."
    : "Uses the built-in sample readings.";
  state.textContent = "Running";
  state.className = "active";
  run.disabled = true;
  result.innerHTML = "";
  const stages = [
    item("Rule", "Sample deal note · " + escape(note)) +
      next.arrivals
        .map(({ doc, type }) =>
          item("Extract", escape(doc.name) + " · " + type, doc),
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
          fact.doc,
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
      .map((request) => item("Agent", "Request · " + request))
      .join("") || item("Agent", "No open document requests"),
  ];
  for (const [index, stage] of stages.entries()) {
    if (current !== version) return;
    state.textContent = steps[index][0];
    result.innerHTML += "<h3>" + steps[index][0] + "</h3>" + stage;
    if (!previous && !presenting)
      await new Promise((resolve) => setTimeout(resolve, 450));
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
            : "Request opened · ") + request,
        );
    }
    if (!changes.length) changes.push("No change to checks or requests.");
  }
  const evidence = result.innerHTML;
  const human = next.human.length
    ? next.human
    : ["Review the verified evidence and make the credit decision."];
  result.innerHTML =
    '<button id="download">Download pilot plan</button>' +
    approval +
    "<h3>" +
    (next.draft ? "Follow-up email" : "Review summary") +
    "</h3>" +
    item(
      next.draft ? "Agent" : "Human",
      next.draft
        ? '<button id="copy">Copy email</button><label for="draft">Edit current draft</label><textarea id="draft" rows="10"></textarea>'
        : "All document requests resolved. Your team makes the final credit decision.",
    ) +
    '<div id="comparison"></div>' +
    (previous
      ? "<h3>" +
        (reviewerChange
          ? "Reviewer decision"
          : policyChange
            ? "Policy review"
            : "Evidence update") +
        "</h3>"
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
      new Blob(
        [
          pilotPlan(
            docs,
            policy,
            decision,
            live ? readings : undefined,
            live ? provider : undefined,
          ),
        ],
        {
          type: "text/markdown;charset=utf-8",
        },
      ),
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
  result
    .querySelectorAll<HTMLButtonElement>("[data-decision]")
    .forEach((button) => {
      button.disabled = button.dataset.decision === decision;
      button.onclick = () => {
        decision = button.dataset.decision as Decision;
        execute();
      };
    });
  result.querySelectorAll<HTMLButtonElement>("[data-fact]").forEach(
    (button) =>
      (button.onclick = () => {
        const fact = next.facts[Number(button.dataset.fact)];
        source(fact.doc, fact.page, fact.value);
      }),
  );

  if (presenting) showStep(reviewerChange ? positionForApproval() : 0);
  get("send").onclick = () => {
    history.push(get<HTMLSelectElement>("reply").value as keyof typeof replies);
    replay();
  };
  if (history.length)
    get("rewind").onchange = () => {
      history.length = Number(input("rewind").value);
      decision = "pending";
      replay();
    };
}
function replay() {
  docs = [...packet, ...history.flatMap((key) => replies[key])];
  list();
  execute();
}
function pause() {
  window.clearInterval(timer);
  timer = undefined;
  get("play").textContent = "Play";
}
function positionForApproval() {
  return result.querySelectorAll("details:last-child .entry").length;
}
function showStep(index: number) {
  const rows = [
    ...result.querySelectorAll<HTMLElement>("details:last-child .entry"),
    ...result.querySelectorAll<HTMLElement>(":scope > .entry:has(.Human)"),
  ];
  position = index;
  const row = rows[index];
  const done = !row;
  controls.hidden = false;
  slide.hidden = done;
  result.hidden = !done;
  state.textContent = done
    ? "Complete"
    : "Step " + (index + 1) + " / " + rows.length;
  get<HTMLButtonElement>("back").disabled = index === 0;
  get<HTMLButtonElement>("forward").disabled = done;
  get<HTMLButtonElement>("play").disabled = done;
  if (done || row?.querySelector("[data-decision]")) pause();
  const doc = docs[Number(row?.dataset.doc)];
  get("docs")
    .querySelectorAll(".file")
    .forEach((file, i) => file.classList.toggle("active", docs[i] === doc));
  slide.replaceChildren();
  if (!row) return;
  if (doc && row.querySelector("[data-fact]")) {
    const title = document.createElement("h3");
    title.textContent = doc.name;
    slide.append(title);
  }
  const copy = row.cloneNode(true) as HTMLElement;
  const citation = copy.querySelector<HTMLButtonElement>("[data-fact]");
  if (citation)
    citation.onclick = () =>
      result
        .querySelector<HTMLButtonElement>(
          '[data-fact="' + citation.dataset.fact + '"]',
        )
        ?.click();
  copy
    .querySelectorAll<HTMLButtonElement>("[data-decision]")
    .forEach(
      (button) =>
        (button.onclick = () =>
          result
            .querySelector<HTMLButtonElement>(
              '[data-decision="' + button.dataset.decision + '"]',
            )
            ?.click()),
    );
  slide.append(copy);
}
get("back").onclick = () => {
  pause();
  showStep(position - 1);
};
get("forward").onclick = () => {
  pause();
  showStep(position + 1);
};
get("play").onclick = () => {
  if (timer) return pause();
  get("play").textContent = "Pause";
  timer = window.setInterval(() => showStep(position + 1), 4000);
};
get("fullscreen").onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else
    await document.documentElement.requestFullscreen().catch(() => {
      get("fullscreen").textContent = "Fullscreen unavailable";
    });
};
document.onfullscreenchange = () =>
  (get("fullscreen").textContent = document.fullscreenElement
    ? "Exit fullscreen"
    : "Fullscreen");
get("present").onclick = () => {
  presenting = !presenting;
  get("present").setAttribute("aria-pressed", String(presenting));
  document.body.classList.toggle("presenting", presenting);
  if (presenting) {
    if (previous) showStep(0);
    else execute();
    controls.scrollIntoView({ block: "nearest" });
  } else {
    pause();
    if (document.fullscreenElement) document.exitFullscreen();
    controls.hidden = true;
    slide.hidden = true;
    result.hidden = false;
    state.textContent = "Complete";
    get("docs")
      .querySelectorAll(".active")
      .forEach((file) => file.classList.remove("active"));
  }
};
get("exit").onclick = () => get("present").click();
document.addEventListener("click", (event) => {
  const target = event.target as Element;
  if (target.closest("button:not(.tag), textarea, label")) return;
  const tag = target.closest(".entry")?.querySelector(".tag");
  if (!tag) return;
  pause();
  const owner = Object.values(owners).find(
    ([label]) => label === tag.textContent,
  )!;
  get("source").textContent = owner[0];
  article.textContent = owner[1];
  dialog.showModal();
});
run.onclick = execute;
for (const key of ["min", "proof", "months"])
  input(key).onchange = () => {
    if (previous || state.classList.contains("active")) execute();
  };
