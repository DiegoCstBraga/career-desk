# ADR 0001: Serverless, local-first storage

- Status: Accepted
- Date: 2026-12-28

## Context

The app is a personal tool for managing achievements, saved jobs, and tailored CVs. A backend would add hosting, auth, and data-ownership scope without helping the core workflow. The bucket list was explicitly allowed to live in a plain Markdown file. Chrome's built-in AI and WASM LaTeX compilation can both run locally.

## Decision

- Ship a static React + TypeScript + Vite single-page app with no backend, accounts, or sync.
- Store Profile, Jobs, CVs, app settings, and the bucket file handle in IndexedDB on the current browser profile.
- Keep the bucket list as a real `.md` file on disk, accessed through the File System Access API with the user's permission.
- Target desktop Chromium only, since both the AI and file APIs require it.

## Consequences

- No hosting cost, account system, or server-side CV data.
- Data is per browser profile. Clearing site data loses Profile, Jobs, and CVs; only the bucket `.md` survives. JSON backup/export is deliberately out of MVP scope and can be added later.
- Firefox, Safari, and mobile are unsupported.
- Users must re-grant file permission occasionally, depending on browser settings.
