# ADR 0002: Manual job-description paste

- Status: Accepted
- Date: 2026-12-28

## Context

"Add a job URL and extract the description" sounds simple, but a web page cannot read another origin's HTML because of CORS. Many job pages are also JS-rendered or behind a login. The workable options were a companion extension, a server-side scraping proxy, manual pasting, or a combination.

## Decision

For the MVP, the job form stores the vacancy URL as a link and asks the user to paste the job description into a text field. No page is fetched automatically, and there is no extension or proxy.

## Consequences

- The app stays serverless, works with any job board or login wall, and avoids scraping/SSRF concerns.
- Adding a job takes one extra copy/paste.
- Automatic extraction remains a possible later feature, but it would require revisiting this decision.
