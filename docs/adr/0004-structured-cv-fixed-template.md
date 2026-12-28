# ADR 0004: Structured CV content and a fixed LaTeX template

- Status: Accepted
- Date: 2026-12-28

## Context

The AI is bad at raw LaTeX, so it should not author the document. The user still needs a real LaTeX editor for the CV. That creates two possible sources of truth for a CV: the structured content or the rendered `.tex`.

## Decision

- Each Job has exactly one CV. Deleting the Job deletes its CV behind a confirmation.
- Structured CV content is the source of truth. One fixed, package-light, single-column LaTeX template renders it.
- `.tex` is editable in the LaTeX editor. Any manual edit marks the CV as "manually edited".
- Applying an AI Update, or explicitly regenerating from data, replaces manually edited `.tex` only after the user confirms the overwrite. Manual edits never flow back into structured content.
- There is no partial acceptance, version history, multiple CVs per job, arbitrary template, or existing-CV import in the MVP.

## Consequences

- Generated CVs stay consistent and compile reliably; facts are resolved from the Profile by ID, not written by the AI.
- After a manual LaTeX edit, an AI Update starts from structured content, not from the manual layout/wording changes.
- Users who want a custom layout must edit a CV's `.tex` by hand, and their edits are treated as final unless overwritten with confirmation.
