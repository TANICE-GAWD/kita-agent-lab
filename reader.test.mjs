import { test } from "node:test";
import assert from "node:assert/strict";
import handler from "./api/read.mjs";
import { allDocs, pageId, documentType, packet } from "./documents.mjs";
import { review, defaults } from "./review.ts";

const examples = Object.fromEntries(
  allDocs.flatMap((doc) =>
    doc.pages.map((text, i) => {
      const id = pageId(doc, i + 1);
      return [id, { id, type: documentType(doc), lines: text.split("\n") }];
    }),
  ),
);
async function run(pages) {
  const res = {
    setHeader() {},
    status(code) {
      this.code = code;
      return this;
    },
    json(data) {
      this.data = data;
    },
  };
  await handler({ method: "POST", body: { pages } }, res);
  return res;
}
test("only the bundled pages can reach a configured reader", async () => {
  delete process.env.GROQ_API_KEY;
  delete process.env.KITA_API_KEY;
  assert.equal((await run(["../secret"])).code, 400);
  assert.equal((await run(["paid-invoice-1"])).code, 503);
});
test("Groq reads images in groups of three, rejects bad citations and reuses verified facts", async (t) => {
  process.env.GROQ_API_KEY = "mock";
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls++;
    assert.equal(url, "https://api.groq.com/openai/v1/chat/completions");
    const content = JSON.parse(options.body).messages[0].content;
    const images = content.filter((c) => c.type === "image_url");
    assert.ok(
      images.length <= 3 &&
        images.every((c) =>
          c.image_url.url.startsWith("data:image/png;base64,iVBOR"),
        ),
    );
    const pages = content
      .filter((c) => c.text?.startsWith("Page ID: "))
      .map((c) => examples[c.text.slice(9)]);
    assert.equal(pages.length, images.length);
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ pages }) } }],
    });
  });
  const ids = packet.flatMap((doc) =>
    doc.pages.map((_, i) => pageId(doc, i + 1)),
  );
  const result = await run(ids);
  assert.equal(result.code, 200);
  assert.equal(calls, 2);
  assert.equal(
    review(
      packet,
      defaults,
      undefined,
      undefined,
      "pending",
      result.data.readings,
    ).ratio,
    1.2,
  );
  await run(ids);
  assert.equal(calls, 2);
  examples["paid-invoice-1"].lines[2] = "Emergency repair: $19,000";
  const bad = await run(["paid-invoice-1"]);
  assert.equal(bad.code, 502);
  assert.match(bad.data.error, /Unverified page/);
  assert.ok(!bad.data.readings);
});
test("Kita reads only the mapped test document and checks the page number", async (t) => {
  process.env.KITA_API_KEY = "mock";
  process.env.KITA_APPLICATION_ID = "APP-TEST";
  process.env.KITA_DOCUMENT_IDS = JSON.stringify({
    "Bank statements": "doc-1",
  });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.match(url, /applications\/APP-TEST\/documents\/doc-1\/transcript$/);
    assert.equal(options.method, "GET");
    return Response.json({
      blocks: packet[2].pages.map((content, page) => ({ page, content })),
    });
  });
  const res = await run(["bank-statements-1", "bank-statements-2"]);
  assert.equal(res.code, 200);
  assert.equal(res.data.provider, "Kita");
  assert.match(res.data.readings["bank-statements-2"].lines[3], /February/);
  assert.equal((await run(["paid-invoice-1"])).code, 502);
});
