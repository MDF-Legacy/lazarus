# Implementation Plan — Lazarus

Tasks are executed in order. Each task lists the requirement it satisfies. Mark a task complete only when its checks pass.

- [x] 1. Scaffold the project
  - Create the repo layout (`index.html`, `styles.css`, `app.js`, `lib.js`, `tests/`, `.kiro/`, `README.md`, `LICENSE`, `.gitignore`).
  - `.gitignore` must NOT exclude `.kiro/` (the rules require it in the repo).
  - _Requirements: 5.1, 5.3_

- [x] 2. Write the Kiro spec (this directory)
  - `requirements.md` (EARS-style, with acceptance criteria), `design.md` (architecture, data flow, error handling, testing), `tasks.md` (this file).
  - _Requirements: all (spec is the build contract)_

- [x] 3. Write steering docs and Kiro configuration
  - `.kiro/steering/product.md`, `tech.md`, `structure.md`.
  - `.kiro/hooks/test-on-save.json` (PostFileSave → run tests) and `check-requirements.json` (PostTaskExec → re-check acceptance criteria).
  - `.kiro/settings/mcp.json` (public fetch MCP server).
  - _Requirements: 5.1 (Kiro usage evidence)_

- [x] 4. Implement `lib.js` (pure functions, no DOM)
  - `normalizeUrl`, `parseAvailability`, `formatTimestamp`, `waybackUrl`, `buildShareLink`, `parseShareParams`, `auditRow`, `toCsv`.
  - No network calls and no DOM access in this file.
  - _Requirements: 1.6, 2.1, 2.2, 2.3, 4.2, 4.4_

- [x] 5. Implement `app.js` (DOM + side effects)
  - Resurrect form → Availability API fetch with 15 s timeout → viewer (metadata + iframe + actions).
  - Share-link copy (clipboard API with textarea fallback); auto-run from `?u=&t=` on load.
  - Graveyard in localStorage (guarded try/catch), tombstone cards, save/remove.
  - Audit runner: up to 50 URLs, concurrency cap 5, live progress, summary counts, CSV download.
  - All error paths show inline messages and never crash the page.
  - _Requirements: 1.1–1.5, 2.1–2.3, 3.1–3.5, 4.1–4.5_

- [x] 6. Build the page and theme (`index.html`, `styles.css`)
  - Skeleton with hero, viewer, audit, graveyard, footer; no external resources (no fonts, images, or CSS downloads).
  - Dark graveyard theme, inline SVG icons only, responsive under 720 px, loading and empty states.
  - _Requirements: 6.1–6.4_

- [x] 7. Write unit tests (`tests/lib.test.mjs`)
  - Cover every `lib.js` function, including: missing scheme, uppercase scheme, `javascript:`/non-HTTP rejection, empty availability payload, timestamp formatting boundaries, share-param round-trip, audit classification, CSV quoting (commas, quotes, newlines).
  - _Requirements: all (verification)_

- [x] 8. Verify locally
  - `node --check` on `app.js` and `lib.js`; `node --test tests/lib.test.mjs` green.
  - Serve with `python3 -m http.server` and confirm the page loads (HTTP 200).
  - Live API spot-checks (already done by hand): geocities.com returns a snapshot; a never-archived URL returns none.
  - Confirm by reading the code that the app fetches only `archive.org` / `web.archive.org`.
  - _Requirements: 5.2, 5.4_

- [ ] 9. Kiro verification pass (entrant's step, in Kiro under their account)
  - Open the repo in Kiro; ask Kiro to walk this task list, run the tests, and report any requirement not met.
  - Fix anything it finds; commit.
  - _Requirements: all_

- [ ] 10. Submission package (entrant's step)
  - Create the public GitHub repo (MDF-Legacy), push, add the MIT license, enable GitHub Pages.
  - Record the demo video (< 3 min, public on YouTube) following `demo-script.md`.
  - Fill the Devpost form from `SUBMISSION.md` (category: Resurrection).
  - _Requirements: 1.2, 1.3, 2.1_
