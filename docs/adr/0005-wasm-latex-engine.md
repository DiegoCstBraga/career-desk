# ADR 0005: In-browser WASM LaTeX engine

- Status: Accepted; compile verified in Chrome 159, offline recompile and self-hosting unverified
- Date: 2026-12-28

## Context

The user chose local PDF compilation in the browser over a server-side TeX Live process. Candidate engines differ in license, maintenance, package handling, and runtime assets:

- `@siglum/engine` (MIT): TeX Live 2026 on BusyTeX WASM; npm package `0.2.2`; lazy-on-demand packages; hosted runtime by default, self-hostable; active in 2026.
- SwiftLaTeX (AGPL-3.0): older, widely known, but AGPL creates source-disclosure obligations and its last upstream push was in 2024.
- Plain HTML preview: rejected because it does not validate or preview arbitrary LaTeX.

## Decision

- Compile locally with `@siglum/engine` (pdfLaTeX) imported through its Vite worker URL. The engine runs in a Web Worker; the app receives PDF bytes or an error/log.
- Keep the runtime hosted by Siglum for the MVP; compilation stays local. Document the network dependency for the first load and the option to self-host later.
- Disable `blake3-wasm`'s optional browser entry in Vite as the engine's bundler guide requires; the engine falls back to its built-in change-detection hash.
- Use a package-light template so the first compile only needs common bundled packages. Cache compiled PDFs and engine bundles via the engine's own browser caches.
- Do not add a server-side compiler without a new decision. If `@siglum/engine` fails its runtime checks, SwiftLaTeX is the fallback only if AGPL licensing is accepted.

## Verification

Verified on 2026-12-28 in headless system Chrome 159 via Playwright, against the real hosted Siglum runtime:

- The fixed template compiled and rendered as a PDF in the editor iframe.
- Recompiling after a manual LaTeX edit succeeded, and the PDF download was a valid `%PDF` file.
- Recompiling after an AI proposal was applied succeeded and replaced the preview.
- The E2E run recorded no failed requests and no console errors.

Not verified yet:

- Offline recompile from the engine's disk cache after a first successful compile.
- Serving a self-hosted runtime instead of `packages.siglum.org`.
- A real compile-error log through the UI (the error path is implemented, but the E2E run only exercised successful compiles).
- Startup/download size and time on slower consumer hardware.

If offline or self-hosted behavior becomes a requirement, verify those items and update this ADR. Do not silently switch to a server compiler.
