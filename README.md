# ViralLens Take-Home: Chat With Your Documents

Upload your own documents (PDF or `.txt`), then ask questions about them in plain
language. Every answer is grounded strictly in your documents and cites exactly
which document/page it came from.

Stack (as specified in the brief): **TypeScript throughout** — Next.js +
Tailwind CSS frontend, Express backend. Everything else (Postgres + pgvector,
Google Gemini, JWT auth) was my choice.

## Contents

- [Quick start](#quick-start)
- [How it works](#how-it-works)
- [Deploying it](#deploying-it)
- [Decisions and trade-offs](#decisions-and-trade-offs)
- [What I chose not to build, and why](#what-i-chose-not-to-build-and-why)
- [Biggest risks](#biggest-risks)
- [AI setup](#ai-setup)

## Quick start

Get a **free** Gemini API key from https://aistudio.google.com/api-keys (no
billing required for the free tier used by default here).

**One command, everything included (Postgres + backend + frontend):**

```bash
cp .env.example .env            # then put a real GEMINI_API_KEY in .env
docker compose up --build
```

- Frontend: http://localhost:3000
- Backend API: http://localhost:4000/api
- Sign up with any email/password (8+ characters) — there's no invite list.

The backend container runs a database migration (`src/db/schema.sql`,
idempotent) on every start, so there is no separate migration step to remember.

**Running the two apps locally without Docker** (useful for active development):

```bash
# 1. Start Postgres with the pgvector extension however you like, e.g.:
docker run -d --name doc-ai-postgres -p 5432:5432 \
  -e POSTGRES_USER=docuser -e POSTGRES_PASSWORD=docpass -e POSTGRES_DB=document_ai \
  pgvector/pgvector:pg16

# 2. Backend
cd backend
cp .env.example .env   # fill in GEMINI_API_KEY and JWT_SECRET
npm install
npm run migrate        # applies src/db/schema.sql
npm run dev             # http://localhost:4000

# 3. Frontend (separate terminal)
cd frontend
cp .env.local.example .env.local
npm install
npm run dev             # http://localhost:3000
```

> **A note on how this was verified:** Docker and a local PostgreSQL server
> were not available in the sandbox this was built in, so the full
> `docker compose up` flow could not be executed end-to-end here. What *was*
> verified: both apps type-check and build cleanly (`tsc --noEmit`, `next
> build`), `eslint` passes, and the backend's pure logic (chunking, citation
> parsing) is covered by passing unit tests (`npm test` in `backend/`). Please
> run `docker compose up --build` once on your machine as a final check
> before you rely on it — the compose file and Dockerfiles follow standard,
> well-trodden patterns, but I want to be upfront that I could not click
> "run" on them myself.

## How it works

```
Browser (Next.js, TS, Tailwind)
   |  fetch, Bearer JWT + httpOnly cookie
   v
Express API (TS)
   |-- /api/auth      signup / login / logout / me        (bcrypt + JWT)
   |-- /api/documents  upload / list / delete              (multer -> disk)
   |-- /api/chat       ask a question, list conversations
   v
Postgres + pgvector
   users, documents, chunks (with embedding vector(768)), conversations, messages
   v
Gemini API (gemini-embedding-001 + gemini-4-hydrogen)
```

**Ingestion pipeline** (`backend/src/services/documentService.ts`):

1. File is uploaded via `multipart/form-data`, validated (PDF or `.txt` only,
   size-limited), and saved under `uploads/<userId>/<uuid>.<ext>`.
2. A `documents` row is inserted with `status = 'processing'` and the HTTP
   response returns immediately — the frontend polls `GET /api/documents`
   every 3s until it flips to `ready`/`failed`.
3. Text is extracted per page. For PDFs, `pdf-parse` is driven with a custom
   `pagerender` callback that reads PDF.js text items and reconstructs line
   order from their (x, y) coordinates (`textExtraction.ts`) — this keeps
   simple tables and multi-column text readable as rows instead of one
   run-on string, without attempting full table-cell reconstruction.
4. Each page's text is split into ~1000-character chunks with ~150-character
   overlap (`chunking.ts`); chunks never cross a page boundary, so every
   chunk keeps an accurate page number for citations.
5. Chunks are embedded in batches via Gemini (`gemini-embedding-001`, output
   truncated to 768 dimensions, `taskType: RETRIEVAL_DOCUMENT`) and inserted
   into `chunks.embedding` (`vector(768)`, pgvector).

**Chat / retrieval** (`backend/src/services/chatService.ts`):

1. The question is embedded (`taskType: RETRIEVAL_QUERY`, the matching
   asymmetric counterpart to how chunks were embedded) and compared against
   the user's chunks with pgvector cosine distance (`embedding <=> $1::vector`),
   scoped to `user_id` and `status = 'ready'` documents, top 8 matches.
2. Matches are numbered `[1]..[n]` and passed to `gemini-4-hydrogen` with a
   system prompt that **forbids outside knowledge**, requires every claim to
   carry a `[n]` citation, and instructs the model to say it doesn't know
   rather than guess. Temperature is `0`.
3. The answer is scanned for which `[n]` markers were actually used; only
   those sources are returned to the frontend as structured citations
   (document title, page number, a snippet) so the UI can show exactly where
   each answer came from.
4. The question and answer (with citations) are persisted so conversation
   history survives a refresh.

**Versioning**: documents are keyed by `(user_id, normalized filename)`.
Re-uploading a file with the same name deletes the previous version's file,
DB row and all its chunks/embeddings *before* inserting the new version, so a
query can never mix chunks from two versions of "the same" document.

**Deletion**: `DELETE /api/documents/:id` removes the DB row (chunks cascade
via a foreign key), then removes the file from disk. Nothing is soft-deleted.

**Isolation**: every document/chunk/conversation/message row carries
`user_id`, and *every* query in the codebase filters by the authenticated
user's id (never by a client-supplied id alone). There's no admin/shared view.

## Deploying it

I didn't deploy this to a public URL myself — that would need a Gemini key
and hosting accounts that belong to whoever is submitting this, and I didn't
want to ask for or handle those credentials. Everything needed to deploy it
is in the repo:

- **Backend**: `backend/Dockerfile` builds a standalone Node image; deploy it
  to any container host (Render, Railway, Fly.io). Point `DATABASE_URL` at a
  Postgres instance that has the `pgvector` extension available (e.g. Neon,
  Supabase, or a Render/Railway Postgres add-on with `CREATE EXTENSION
  vector` enabled) and set `GEMINI_API_KEY`, `JWT_SECRET`, `COOKIE_SECURE=true`,
  and `FRONTEND_ORIGIN` to the deployed frontend URL.
- **Frontend**: `frontend/Dockerfile` (standalone Next.js build) or deploy
  directly to Vercel. Set `NEXT_PUBLIC_API_URL` to the deployed backend URL.
- The JWT is returned in both an httpOnly cookie *and* the login/signup
  response body; the frontend sends it as an `Authorization: Bearer` header
  on every request specifically so auth keeps working when the frontend and
  backend end up on different domains (where cross-site cookies are commonly
  blocked by browsers). See [Biggest risks](#biggest-risks) for the trade-off
  this implies.

## Decisions and trade-offs

- **Strict grounding over helpfulness.** The system prompt explicitly
  forbids the model from using outside knowledge and requires it to say "I
  don't know" when the retrieved chunks are insufficient, even though that
  makes the assistant feel less chatty. This directly reflects "a wrong
  answer is worse than no answer" from the brief.
- **Citations are derived from what the model actually cited, not just what
  was retrieved.** Retrieval returns 8 candidate chunks, but only the ones
  the model's answer actually references with `[n]` are shown as sources —
  this avoids implying the answer used a chunk it didn't.
- **Synchronous upload response, async processing.** Uploading a 100-page
  PDF and embedding it can take tens of seconds; the upload endpoint returns
  immediately with `status: processing` and the frontend polls, rather than
  holding the HTTP request open or requiring a websocket.
- **Replace-on-same-filename versioning**, not a version history UI. Simple,
  matches the brief's complaint directly ("I can't have answers coming from
  the old one"), but means there's no way to see or roll back to a previous
  version — see risks.
- **Auth token in response body + Authorization header**, with the httpOnly
  cookie kept as a secondary/defense-in-depth mechanism. A cookie-only design
  is simpler and slightly more XSS-resistant, but breaks across
  different-domain deployments (frontend on Vercel, backend on Render) due to
  SameSite cookie rules — see risks for the XSS trade-off this introduces.
- **PDF table handling is heuristic, not structural.** Text items are
  reordered into lines by (x, y) position so a table reads roughly
  left-to-right, top-to-bottom, but cell boundaries are not reconstructed, so
  a wide table can still read as a jumbled single line, and numbers can be
  attributed to the wrong column. Real table extraction (e.g. a layout model)
  was out of scope for a 48-hour build.
- **Fixed-size chunking over semantic chunking.** Simple, deterministic, and
  easy to test; it will occasionally split a sentence or table row across two
  chunks. A semantic/structure-aware chunker would do better on tables and
  headings but adds real complexity and is harder to make deterministic.

## What I chose not to build, and why

- **Password reset / email verification.** Out of scope for a take-home;
  would need a real email provider.
- **DOCX, images/OCR, scanned PDFs.** Supporting them well needs OCR or a
  separate parser per format; I kept to PDF + `.txt` so the one format I do
  support (PDF, explicitly called out in the brief) is handled carefully,
  rather than supporting many formats shallowly.
- **Document version history / rollback.** Re-upload replaces outright
  (matches the brief's complaint directly); keeping old versions around
  queryable would reintroduce the "answers from the old version" problem the
  brief explicitly flags.
- **Streaming chat responses.** A non-streaming request/response is simpler
  to get citation-accurate (I need the complete answer before I know which
  `[n]` markers were actually used); streaming is a nice-to-have UX
  improvement, not a correctness requirement.
- **Rate limiting / abuse protection beyond basic input validation.** A real
  product would rate-limit auth and chat endpoints and cap Gemini spend per
  user; left out to keep the review surface focused on the core RAG flow.
- **Multi-document reasoning across very large corpora.** Retrieval is a
  flat top-8 nearest-neighbor search; it won't deliberately "read everything"
  for a question that needs synthesis across dozens of documents.

## Biggest risks

1. **PDF table/number misattribution.** Because table structure isn't truly
   reconstructed (see trade-offs), a question about "the Q3 number in the
   third column" can retrieve a chunk where that number is actually
   attributed to the wrong row/column in the reconstructed text, and the
   model will confidently cite it anyway. This is the risk I'd most want to
   fix next, with a layout-aware PDF parser or a table-specific extraction
   pass.
2. **Token stored client-side (sessionStorage) for the Authorization-header
   auth path.** This avoids cross-site cookie breakage on separate-domain
   deployments, but a successful XSS in the frontend could read the token
   (vs. an httpOnly-cookie-only design, which is immune to this). Mitigated
   somewhat by short-ish token lifetime and `sessionStorage` (cleared when
   the tab closes), but it's a real trade-off, not a free win.
3. **No virus/content scanning on uploads.** Uploaded files are parsed
   in-process (pdf-parse); a maliciously crafted PDF targeting a parser bug
   is a real, if narrow, risk for any such app, not just this one.
4. **Retrieval quality on edge cases.** Fixed-size chunking plus flat top-8
   cosine search is simple and testable but is not state-of-the-art; very
   long or very short documents, or documents whose relevant content is
   spread across many non-adjacent sections, aren't modeled especially well.
5. **Cost/availability depends entirely on the Gemini API.** There's no
   caching of embeddings/answers and no fallback if the API is down or rate
   limited; a user re-asking the same question re-spends tokens. (The free
   tier used by default also has lower rate limits than a paid tier, which
   is the trade-off for not requiring billing setup.)
6. **Not independently security-audited.** `npm audit` is clean for the
   frontend; the backend has a small number of residual *moderate* advisories
   in transitive dev-only tooling (Jest's dependency tree) and one *high*
   advisory directly in our own `zod` dependency (a recently published DoS
   advisory about unbounded array validation, fixed only in zod's next major
   version) — not exploitable through any schema in this codebase, since no
   endpoint here accepts unconstrained arrays, but worth fixing properly
   (bump to zod 4 and migrate its small breaking API changes) before this
   went any further than a take-home.

## AI setup

See [AI_SETUP.md](./AI_SETUP.md) for the tool used, the main brief/prompts,
and a concrete example of where the AI was wrong and how I caught it.
