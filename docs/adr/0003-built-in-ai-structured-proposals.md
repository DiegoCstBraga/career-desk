# ADR 0003: Built-in AI returns structured proposals

- Status: Accepted
- Date: 2026-12-28

## Context

The user chose Chrome's built-in Prompt API (`LanguageModel`) over an in-browser WebLLM model or a cloud LLM. The on-device model is free and private, but has a small context window, variable quality, and is weak at authoring legal raw LaTeX. AI output must not silently change facts or overwrite work.

## Decision

- Call `LanguageModel` only, with no cloud fallback. Check availability on load and show model-download progress on first use.
- Use JSON Schema output (`responseConstraint`) with `omitResponseConstraintInput: true`.
- A proposal contains only `summary`, selected `skills`, and `experience: [{ workId, bullets: [{ text, sourceIds }] }]`.
  - Skills must be exact names from the Profile (case may be normalized during validation).
  - `workId` must reference a Profile work entry.
  - Each bullet must cite at least one provided source ID: a matched achievement, or (for Update) a current CV bullet. Achievement sources are only valid for roles at the same company; current-bullet sources only for the same `workId`.
- Contact details, employers, titles, dates, locations, and education are never written by the AI. The app resolves them from the Profile when validating and rendering.
- Validate the parsed proposal locally (schema shape, IDs, source ownership, length/count caps). Invalid output gets an error and Retry, never auto-repair or truncation.
- Show every proposal on a review screen. Apply writes a new structured CV and regenerates `.tex`; Discard changes nothing.
- Measure input against the session context window before prompting. If it does not fit, stop with a clear message. Do not silently drop parts of the JD, achievements, or CV. Update prompts include the current CV; Generate prompts do not.
- Prompting runs on the main thread (the Prompt API is not available in workers).

## Consequences

- The model can still hallucinate within a rewritten bullet or summary; the review screen is the guard, not a guarantee of truth.
- Long JDs or very large achievement files will hit the context limit. Chunking/summarization is out of MVP scope.
- The app depends on Chrome desktop hardware requirements and a downloaded on-device model. When unavailable, manual editing still works.
