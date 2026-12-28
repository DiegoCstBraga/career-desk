# ADR 0006: Markdown bucket-list contract

- Status: Accepted
- Date: 2026-12-28

## Context

The bucket list is a plain `.md` file the user can edit externally. The app needs to turn it into achievements the AI can cite without forcing users into a form or a canonical serializer.

## Decision

- The app edits the raw Markdown; it does not generate Markdown from structured forms.
- Parsing rules:
  - A level-2 ATX heading (`## Name`) starts a company section. Duplicate headings for the same normalized company are merged.
  - Top-level bullets (`-`, `*`, or `+`, no leading indentation) in a company section are achievements. Indented non-bullet continuation lines append to the current achievement.
  - Nested bullets, numbered lists, headings other than level 2, and content outside a company section are ignored with line-numbered warnings. Fenced code blocks are ignored.
  - Inline Markdown markers are not rendered in LaTeX; the final `.tex` renderer escapes them as literal text. Bullets should be plain text.
- Matching: normalized company names (trim, collapse whitespace, case-insensitive) are compared with Profile work entries. Matched achievements can be cited by the AI for any work entry at that company. Unmatched company sections are warnings and are excluded from AI input.
- Saving:
  - The file is accessed via the File System Access API; the handle is kept in IndexedDB.
  - Before overwriting, the app reads the file and compares it with the last disk snapshot it loaded or saved. If it differs, saving is blocked until the user chooses Reload or Overwrite.
- The app supports opening an existing `.md` or creating a new one with a starter template.

## Consequences

- The file stays readable in any Markdown editor and Git-friendly.
- Editing outside the contract silently drops content from AI input, but the parser summary makes warnings visible while editing.
- There is no structured form for bucket entries; bullets remain plain text, including any Markdown markers typed into them.
