# Design Document — Lazarus

## Overview

Lazarus is a single-page static web app. The browser talks directly to the Internet Archive's public Wayback Availability API (CORS-enabled, `Access-Control-Allow-Origin: *`). Snapshots render inside an `<iframe>` pointed at web.archive.org, which serves snapshot pages without an `X-Frame-Options` header, so framing works. Everything else — the Graveyard, the audit, share links — is client-side state. There is no server, no build step, no key, and no account.

## Architecture

```
┌──────────────┐   fetch (CORS)    ┌─────────────────────────────────┐
│  index.html  │ ───────────────▶  │ archive.org/wayback/available │
│  + app.js    │   JSON: closest   │  → { url, timestamp, status }  │
│  + lib.js    │   snapshot        └─────────────────────────────────┘
│  + styles.css│
│              │   iframe src      ┌─────────────────────────────────┐
│              │ ───────────────▶  │ web.archive.org/web/<ts>/<url>  │
│              │   snapshot page   │  (no X-Frame-Options → frames)  │
│              │                   └─────────────────────────────────┘
│              │   localStorage
│              │ ───────────────▶  │ Graveyard (saved resurrections) │
└──────────────┘                   └─────────────────────────────────┘
```

### Components

- **`index.html`** — page skeleton: header, hero (resurrect form), viewer section, audit section, graveyard section, footer. No external resources.
- **`lib.js`** — pure functions with no DOM dependency, so they are unit-testable in Node:
  - `normalizeUrl(input)` — trim, add `https://` when the scheme is missing, reject non-HTTP(S) and unparseable input.
  - `parseAvailability(payload, inputUrl)` — turn the Availability API JSON into `{ available, timestamp, snapshotUrl, status }`.
  - `formatTimestamp(ts)` — `YYYYMMDDHHMMSS` → `13 Jun 2019, 08:46 UTC`.
  - `waybackUrl(timestamp, url)` — build the snapshot URL.
  - `buildShareLink(base, url, timestamp)` / `parseShareParams(query)` — encode/decode `?u=&t=`.
  - `auditRow(url, availability)` — classify one audited URL as `archived`, `at risk`, or `error`.
  - `toCsv(rows)` — CSV export of audit results with proper quoting.
- **`app.js`** — DOM wiring and side effects only: form handling, `fetch` with a 15 s `AbortController` timeout, iframe loading with an "open in new tab" fallback, audit runner with a concurrency cap of 5 and live progress, localStorage Graveyard (guarded with try/catch), share-link copy via `navigator.clipboard` with a textarea fallback.
- **`styles.css`** — hand-written dark graveyard theme: near-black background, tombstone-grey cards, phosphor-green accents, purple moon glow. Inline SVG icons only. Responsive: single column under 720 px.
- **`tests/lib.test.mjs`** — Node's built-in test runner (`node --test`) covering every `lib.js` function, including malformed input, missing snapshots, and CSV quoting edge cases.

### Data flow — resurrect

1. User submits a URL → `normalizeUrl` validates it.
2. `fetch('https://archive.org/wayback/available?url=' + encodeURIComponent(url))` with a 15 s timeout.
3. `parseAvailability` extracts the closest snapshot (or reports none).
4. Viewer shows capture date, archived status, iframe `src = waybackUrl(timestamp, url)`, and actions: open on archive.org, copy share link, save to Graveyard.
5. On load with `?u=&t=`, steps 1–4 run automatically.

### Data flow — audit

1. User pastes up to 50 URLs (one per line) → each line normalized; blank lines dropped.
2. Runner processes the list with at most 5 concurrent Availability API calls; each result appends a row immediately; progress text updates (`checked/total`).
3. On completion, summary counts appear and a CSV blob download is offered.

### Error handling

- Network failure / timeout on any API call → inline error message with a retry action; the rest of the page keeps working.
- Malformed URL → inline validation message; no request is issued.
- localStorage unavailable or full → Graveyard features degrade silently (save button reports it once); the resurrection itself is unaffected.
- Snapshot iframe blocked or empty → the viewer shows "Open the snapshot in a new tab" prominently; the resurrection metadata stays visible.

### Testing strategy

- **Unit tests** (`node --test tests/lib.test.mjs`): all `lib.js` pure functions, including edge cases (missing scheme, uppercase scheme, `javascript:` URLs, empty availability payloads, timestamps at boundaries, CSV fields containing commas/quotes/newlines).
- **Static checks**: `node --check` on every JS file; no build step to verify.
- **Live checks** (manual, against the real API): availability lookup for a known-dead URL (geocities.com → snapshot found) and for a never-archived URL (no snapshot); iframe embed of a real snapshot page; audit of a mixed list.
- **Property-style check** (manual): every URL the app sends goes to `archive.org` or `web.archive.org` only — verified by reading `app.js` and `lib.js` for fetch targets.

## Kiro usage (how this project was built with Kiro's workflow)

- **Spec-driven development**: this spec (requirements → design → tasks) is the source of truth; implementation follows the task list in `tasks.md` in order, and each task maps to the requirement it satisfies.
- **Steering**: `.kiro/steering/product.md` (what Lazarus is for), `tech.md` (stack and constraints), `structure.md` (file layout and conventions) keep every Kiro session aligned without re-explaining the project.
- **Agent hooks**: `.kiro/hooks/test-on-save.json` runs the unit tests whenever a JS file is saved; `.kiro/hooks/check-requirements.json` asks Kiro to re-check a finished task against its acceptance criteria.
- **MCP**: `.kiro/settings/mcp.json` wires the public `fetch` MCP server so Kiro can fetch pages (e.g., the Wayback API docs) as context while working.
- **Verification pass**: before submission, the repo is opened in Kiro (IDE or CLI) under the entrant's account and Kiro is asked to run the full task list as a checklist, run the tests, and report any requirement not met.
