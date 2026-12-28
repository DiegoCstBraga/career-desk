# Career Desk

A local-first browser app for turning your real work achievements into job-specific CVs, editing them as LaTeX, and previewing the compiled PDF. No accounts, no backend, no cloud AI.

## What works

- **Profile** — one master record for contact details, links, skills, work history, and education. Every CV resolves its facts from here.
- **Import LinkedIn PDF** — reads a LinkedIn “Save to PDF” profile export in the browser and fills empty Profile fields and missing entries. Existing values and entry IDs are kept, and nothing is saved until **Save profile**.
- **Bucket list** — edit a plain `achievements.md` on disk. `## Company` headings group top-level bullets; matched companies become citable AI sources. Save checks for external disk changes first.
- **Job board** — save a vacancy URL and paste its description. Nothing is fetched from the URL. URLs, JD, and job metadata stay in IndexedDB.
- **Generate CV** — Chrome's on-device AI proposes a structured CV (summary, skills, grounded experience bullets) from the Profile, matched achievements, and JD. You review it before anything is saved.
- **Update CV** — the same flow also includes the current structured CV and shows a before/after diff. Applying replaces hand-edited `.tex` only after confirmation.
- **LaTeX editor + preview** — CodeMirror 6 with LaTeX highlighting; the `.tex` is editable and saved automatically to this browser. A WASM TeX engine compiles it locally to a PDF shown beside the source. `.tex` and PDF can be downloaded.
- **One CV per job**, deleting a job deletes its CV after confirmation.
- **Dark mode** — follows the OS by default; the topbar Theme picker offers System, Light, and Dark and remembers the choice in this browser. The CV preview stays print-white.

## Requirements

- Desktop **Chrome or Edge** (Chromium). The app relies on the File System Access API and Chrome's built-in Prompt API.
- **Built-in AI** requires a supported Chrome version/device with the Prompt API available; the on-device model downloads on first use. Without it, Generate/Update are disabled but everything else still works.
- A secure context (`http://localhost` or HTTPS) for File System Access, IndexedDB, and the Prompt API.
- Network access on the **first LaTeX compile** to fetch the Siglum TeX runtime and packages. Compilation itself runs in your browser; later loads use the engine's caches.
- Node 22.13+ for development (Node 24 recommended).

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5173.

First-time flow:

1. **Profile** — add your name, contact details, skills, work history, and education. Save.
2. **Bucket List** — open an existing `.md` or create `achievements.md`, then write achievements under `## Company` headings that match Profile companies. Save (Ctrl/Cmd+S also works).
3. **Job Board** — add a job with its URL and pasted description.
4. On the job page, **Generate CV** → review the proposal → **Create CV**.
5. In the editor, edit the LaTeX, click **Compile** to refresh the preview, and use **Update with AI** to tailor the structured CV again.

## Bucket list format

```md
# Achievements

## Acme Corp
- Led the migration to TypeScript
- Reduced checkout latency by 40%
  (this line continues the bullet above)

## Globex
- Built the reporting pipeline
```

- `## Company` starts a company section; duplicate headings are merged.
- Top-level `-`, `*`, or `+` bullets are achievements.
- Indented non-bullet lines continue the current achievement.
- Nested bullets, numbered lists, other heading levels, and content before a company heading are ignored with line-numbered warnings.
- Inline Markdown is not rendered in LaTeX; bullets should be plain text.
- Company matching ignores case and extra whitespace. Unmatched companies are flagged and never sent to the AI.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check and production build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | `tsc -b` |
| `npm run lint` | oxlint |
| `npm test` | Vitest unit tests (39 tests) |
| `npm run test:e2e` | Playwright browser tests (uses installed Chrome) |

E2E tests run the real app with the **real WASM TeX compiler**, but replace the on-device AI with a deterministic fake and replace the native file picker with a real OPFS-backed file handle. That keeps the storage/caching/compile paths real while making the flow reproducible in CI. The second test runs without doubles and asserts the unavailable-AI state is shown honestly. The LinkedIn import test uses a real PDF fixture with the real PDF.js worker and no AI doubles.

## Data and privacy

- Profile, Jobs, CVs, and app metadata live in IndexedDB named `career-desk`.
- The bucket list stays in your chosen `.md` file; only its handle and a snapshot string are kept in IndexedDB, plus a same-tab draft in `sessionStorage` so switching tabs does not lose unsaved Markdown.
- No application backend, accounts, analytics, or remote AI calls exist.
- LinkedIn PDF import runs locally with the bundled PDF.js worker. PDFs are not uploaded or stored; only values you choose to save through the Profile form reach IndexedDB.
- The LaTeX runtime and packages are fetched from Siglum's public runtime service (or self-hosted later) on first compile; document content is compiled locally in a Web Worker.
- **Clearing site data loses Profile, Jobs, and CVs.** The `.md` file survives on disk. JSON backup/export is not in this MVP; download individual `.tex`/PDF files to keep them.

## AI guardrails

The model receives Profile facts, matched achievements, the JD, and (for Update) current structured content. It must return JSON matching a schema with:

```text
summary, skills[], experience[{ workId, bullets[{ text, sourceIds[] }] }]
```

- `workId` must exist in the Profile; `skills` must be exact Profile skill names (case is normalized).
- Each bullet must cite 1–5 provided source IDs: matched achievements (only for roles at the same company) or current-CV bullets (only for the same role).
- Contact details, employers, titles, dates, locations, and education are **never** written by the AI; the app resolves them from the Profile using IDs.
- Summary length, bullet length/count, and role count are capped. Invalid output is rejected with a Retry path; it is never auto-repaired or silently truncated.
- Input tokens are measured against the model's context window before prompting. Too-large inputs stop with an explanation instead of dropping parts of the JD, CV, or bucket list.
- Every proposal goes through a review screen. Nothing is saved until **Apply**; manual `.tex` edits are replaced only after confirmation.

The model can still phrase a summary or bullet inaccurately. The review screen is the safeguard, not a truth guarantee.

## LaTeX engine

- Engine: [`@siglum/engine`](https://www.npmjs.com/package/@siglum/engine) 0.2.2 (MIT), TeX Live 2026 on BusyTeX WASM, pdfLaTeX, on-demand packages.
- Integration: Vite worker URL, hosted runtime from `packages.siglum.org`; `blake3-wasm` is disabled per the engine's bundler guide.
- Template: one fixed, single-column, package-light `article` template (geometry, fontenc, inputencoding, lmodern, enumitem, hyperref).
- All structured strings are normalized and LaTeX-escaped before insertion; unsafe link schemes are dropped to plain labels.
- Compile errors show the message and full compiler log.
- SwiftLaTeX was not used because it is AGPL-3.0 and older; see ADR 0005.

Verified in Chrome 159 on 2026-12-28: first compile, recompile after edits, and recompile after an AI apply all produced PDFs and downloaded correctly. Offline recompile after caching and a self-hosted runtime were not verified.

## Structure

```text
src/
  App.tsx                 hash routing, shell, nav
  appContext.ts           AppContext + useApp
  store.tsx               IndexedDB-backed app state
  types.ts                Profile, Job, CV, Proposal, AI types
  lib/
    ai.ts                 Prompt API adapter, prompt, schema, validation
    linkedinPdf.ts        LinkedIn PDF extraction, parsing, and merge into Profile
    bucketList.ts         Markdown parser, company matching, template
    bucketFile.ts         File System Access, draft, conflict helpers
    compiler.ts           Siglum compiler wrapper
    db.ts                 IndexedDB stores and atomic job+CV delete
    latex.ts              LaTeX escaping, URL sanitization, fixed template
  components/             CodeEditor, JobForm, ReviewModal, AI status
  pages/                  Profile, BucketList, Jobs, JobDetail, Editor
e2e/flow.spec.mjs         Playwright end-to-end flows
e2e/linkedin-import.spec.mjs  LinkedIn PDF import end-to-end flow
docs/glossary.md          Domain language
docs/adr/                 Architecture decisions 0001-0006
```

## Known limits / non-goals

- URL scraping/extension: the JD is pasted manually.
- Cloud AI fallback, accounts, sync, and JSON backup are out of scope.
- No multiple CVs per job, version history, partial proposal acceptance, or undo after applying.
- LinkedIn PDF import handles the English LinkedIn “Save to PDF” layout only. Import is additive: it fills blank fields and adds missing links, skills, roles, and education but never overwrites existing values. LinkedIn certifications, spoken languages, and role descriptions are not imported because Profile has no fields for them. Other CV formats and the LaTeX template editor are out of scope; manual `.tex` changes are final unless overwritten with confirmation.
- No real-device mobile layout verification; the app targets desktop Chromium.
- Long JDs or achievement files may exceed the on-device context window; the app reports this rather than chunking.
- SwiftLaTeX-style full TeX Live coverage is not guaranteed; the fixed template relies on common packages.

See [`docs/glossary.md`](docs/glossary.md) and [`docs/adr/`](docs/adr/) for the domain model and the reasoning behind these choices.
