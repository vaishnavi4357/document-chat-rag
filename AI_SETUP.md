# AI setup

## Tool used

This project was built with **GitHub Copilot's agent mode in VS Code**
(an agentic coding assistant, not Claude Code or Cursor specifically — noted
here for accuracy rather than using the brief's exact example tool names).

## The brief I was given

The assignment was provided as two screenshot images of a take-home brief
("ViralLens Take-Home: Chat With Your Documents"). Rather than paraphrase, the
operative constraints I extracted and built against were:

- Build an app where anyone can sign up, upload their own documents, and chat
  with them using retrieval-augmented generation (RAG), **built from scratch**
  (no ready-made "chat with your docs" product/template).
- Stack: **TypeScript throughout — Next.js + Tailwind CSS frontend, Express
  backend.** Everything else (DB, vector store, LLM provider, auth) is my
  choice.
- Six specific user pain points had to be addressed as acceptance criteria:
  answers must cite sources; documents must be strictly private per user;
  re-uploading a document must supersede the old version everywhere; PDFs
  with tables must be handled, not just neat text; documents the user didn't
  author must still be answerable; deletion must be real and complete.
- Submission requirements: repo with commit history, a way to run it (one
  command and/or a deployed URL), a README covering how it works plus
  decisions/trade-offs/what-was-skipped/biggest risks, this AI setup doc, and
  a demo video.

## How the AI was actually used

I (the user) gave Copilot the brief and asked it to build the project. Before
writing any code, Copilot flagged that my stated preference (plain
HTML/CSS/JS + React frontend, Java + Spring Boot backend) directly
contradicted the brief's explicit stack requirement, and asked me to choose
via a short structured question rather than silently picking one. I confirmed
I wanted the brief's stack (Next.js/Tailwind/TypeScript + Express), Postgres +
pgvector, OpenAI, and both a local one-command run and (configuration for) a
deployed URL. That exchange is effectively the "main prompt" that shaped
everything after it — from there, Copilot worked from the brief's six user
quotes directly as acceptance criteria (e.g. the citation requirement shaped
`chatService.ts`'s "only cite what the model actually used" logic; the
"newer version" quote shaped the replace-on-same-filename versioning).

## One place the AI was wrong, and how I caught it

When scaffolding the frontend, Copilot pinned `"next": "14.2.5"` (an exact
version, no `^`) as a reasonable-looking "current" Next.js 14 release and
moved on. Running `npm audit` after installing surfaced a **critical**
advisory: Next.js has had multiple actively-published CVEs since then,
including an unauthenticated remote code execution on Windows-hosted servers
(GHSA-p293-qw3h-jr36), affecting every Next.js release from 13.4.0 up to
15.5.24 and 16.0.0 up to 16.3.3 — which meant 14.2.5 (and even 14.2.35, the
newest 14.x patch release) was still squarely in the vulnerable range; the fix
only shipped in the 15.x and 16.x lines, not backported further into 14.x.

Catching it took actually running `npm audit` and cross-checking the
advisory's "Affected versions" / "Patched versions" fields on GitHub's
advisory database — the version number alone looked fine, and the model's
first instinct (treat "pin a stable-looking 14.x version" as safe) was wrong
without that check. The fix was to upgrade to Next.js 16.5.1 + React 19,
which cascaded into two more things Copilot had to work through rather than
assume: `eslint-config-next@16` requires ESLint 9 (peer dependency conflict,
caught via `npm install`'s `ERESOLVE` error), and `next lint` no longer exists
in Next 16 (caught by actually running `npm run lint` and getting "Invalid
project directory provided, no such directory: .../lint" instead of silently
trusting that the script would still work) — it had to be replaced with a
flat `eslint.config.mjs` and a plain `eslint .` script. None of this would
have been caught by only reading code; it required actually installing,
auditing, and running each tool and reacting to what it reported rather than
what seemed plausible.

## Where to look for the main instructions

There is no separate `CLAUDE.md`/Cursor-rules file in this repo — GitHub
Copilot in VS Code was driven conversationally rather than through a
persistent rules file, so this document *is* the record of the main
instructions that shaped the build.

## Update: swapped OpenAI for Google Gemini

The initial build used OpenAI (`text-embedding-3-small` + `gpt-4o-mini`), per
my original confirmed choice. When actually trying to run it, OpenAI's API
required adding billing before any request would succeed (no free tier), and
I didn't want to add a payment method just to run a take-home. I asked Copilot
to swap the LLM/embedding provider to Google Gemini instead, since Gemini
offers a genuinely free tier for both chat and embeddings. Copilot:

- Researched the current (non-deprecated) Gemini models and SDK before
  writing any code, rather than relying on possibly-outdated training data —
  it confirmed the `@google/genai` npm package, the `gemini-embedding-001`
  embedding model (768-dimension output) and `gemini-4-hydrogen` chat model,
  and the exact method signatures, by fetching Google's live API docs and the
  SDK's README, and by installing the package locally and introspecting the
  client object's shape before wiring it into the app.
- Replaced `backend/src/services/openaiClient.ts` with `geminiClient.ts`,
  updated `embeddingService.ts` (asymmetric `RETRIEVAL_DOCUMENT` /
  `RETRIEVAL_QUERY` task types instead of one undifferentiated embedding
  call) and `chatService.ts` accordingly.
- Changed the `pgvector` column from `vector(1536)` to `vector(768)` to match
  Gemini's embedding size, and bumped the backend's Docker base image from
  `node:20-alpine` to `node:22-alpine`, since the Gemini SDK requires Node 22+.
- Re-ran `tsc --noEmit`, the Jest suite, and `npm run build` after the swap to
  confirm nothing broke.

This is also a second concrete example of the AI being initially "wrong" in a
sense worth naming: it had built the whole RAG pipeline around OpenAI without
flagging upfront that OpenAI's API has no free tier, which only surfaced once
I tried to actually use the app. In hindsight, a brief "this requires billing,
not just an account" callout when OpenAI was first chosen would have been
more useful than finding out at runtime.
