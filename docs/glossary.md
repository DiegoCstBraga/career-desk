# Glossary

Terms used by Career Desk in code, UI, and docs.

- **Profile** — The single master record for the candidate: contact details, links, headline, base summary, skills, work history, and education. It is the only source of employers, titles, dates, locations, degrees, and contact information on a CV.
- **Work entry** — One role in the Profile, identified by a generated `workId`. An achievement can be attached to any work entry at the same company.
- **Skill** — A name listed on the Profile. A CV selects a subset of these exact names; the AI cannot add new skills.
- **Bucket list** — A plain Markdown file chosen by the user. It is edited in the app and saved back to disk. It holds achievements, not the whole CV.
- **Company section** — A level-2 heading (`## Company`) in the bucket list.
- **Achievement** — A top-level bullet (`-`, `*`, or `+`) inside a company section. Indented continuation lines belong to the bullet. Nested bullets and other content are ignored with a warning.
- **Matched achievement** — An achievement whose company heading matches a Work entry's company, ignoring case and surrounding/extraneous whitespace. Unmatched achievements are shown as warnings and never sent to the AI.
- **Job** — A saved vacancy: title, company, URL, and a manually pasted job description. The URL is only a link; nothing is fetched from it.
- **Job description (JD)** — The pasted text describing the vacancy. It is an input to Generate and Update; it is never treated as a source of facts about the candidate.
- **CV** — Exactly one per Job. It has two artifacts: structured content and rendered LaTeX.
- **Structured CV content** — Summary, selected skill names, and selected work entries with their tailored bullets. This is the source of truth. Contact details, employers, titles, dates, education, and links are never stored here; they are resolved from the Profile by `workId`.
- **Rendered TeX** — The `.tex` file produced from the Profile, structured CV content, and the fixed template. It is valid LaTeX and can be edited by hand.
- **Fixed template** — The built-in LaTeX layout. Users can edit a CV's rendered `.tex`, but there is no template editor in the MVP.
- **Manual edit** — A change made to the rendered `.tex` in the LaTeX editor. It sets the CV's "manually edited" flag. It is not read back into structured content.
- **Proposal** — Structured CV content returned by the on-device AI and awaiting review. It is not saved until the user applies it.
- **Generate** — The first AI proposal for a Job with no CV. Inputs: Profile, matched achievements, JD.
- **Update** — An AI proposal for a Job that already has a CV. Inputs: Generate inputs plus the current structured CV content. Applying it replaces the structured content and regenerates `.tex`; if the `.tex` has manual edits, the user must confirm the overwrite first.
- **Apply / Discard** — The only two outcomes of reviewing a Proposal. There is no partial acceptance or version history in the MVP.
- **Bucket file conflict** — The `.md` file on disk differs from the copy the app last loaded or saved. Saving is blocked until the user reloads the disk copy or explicitly overwrites it.
- **On-device AI** — Chrome's built-in Prompt API (`LanguageModel`). No cloud model is called. When it is unavailable, Generate and Update are disabled but the rest of the app still works.
- **Preview** — A PDF produced by compiling `.tex` locally with the WASM TeX engine and shown in the editor. It is derived output, not stored as a source.
