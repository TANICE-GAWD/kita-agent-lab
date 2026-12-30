# Lending Agent Sandbox

Run `npm install`, `npm test` and `npm run build` with Node 24. The static
`dist/` folder works in Sample facts mode. Live extraction also needs the
server function at `/api/read`. Use `npx vercel dev` for local integration.

## Vercel

Import the repository root. Choose Other, build with `npm run build` and
use `dist` as the output directory. Set `GROQ_API_KEY` in Vercel's server
environment and redeploy. Keep keys out of the browser and Git.

Choose Live extraction to read the six starting pages through Groq's
`qwen/qwen3.8-27b`. The function accepts only bundled page IDs. It checks
the returned document types and exact source lines before running the
credit rules. A mismatch pauses the review. Switch to Sample facts to
continue. The browser reuses verified pages during the session. The
function also caches them per running instance. Public visitors can
trigger provider calls on cold instances.

## Kita test workspace

To use Kita instead, set all three server variables below. This takes
precedence over Groq. Use a dedicated synthetic test application with a
read-only API key. The adapter reads existing Underwriter v2 transcripts.
It does not upload files, send messages or record decisions.

- `KITA_API_KEY` contains the test workspace key.
- `KITA_APPLICATION_ID` identifies the synthetic loan.
- `KITA_DOCUMENT_IDS` is a JSON object mapping each document name to its
  Kita document ID. Use the following names and replace the placeholders.

```json
{
  "Annual financial summary": "id-1",
  "Debt schedule": "id-2",
  "Bank statements": "id-3",
  "Repair estimate": "id-4",
  "March statement": "id-5",
  "Paid invoice": "id-6",
  "Other account statement": "id-7",
  "Disputed invoice": "id-8"
}
```

Use the images in `pages/` in page order. Keep each two-page document
together. The adapter expects zero-based transcript blocks with the
sample text from `documents.mjs`. Verify the test workspace's page
ordering and transcript layout before a live session.
