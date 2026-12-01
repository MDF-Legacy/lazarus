# SUBMISSION.md — draft Devpost submission text for Lazarus

> Fill the bracketed fields at submission time. Nothing here is submitted yet.

## Project title

**Lazarus — Bring Dead Links Back to Life**

## Tagline

Paste a dead link. Watch it rise from the dead.

## Category

**Resurrection** — the early web, brought back to life: dead GeoCities pages, dead
blogs and docs, resurrected through the Internet Archive with a modern tool.

## Description (paste into Devpost)

The web rots. Domains lapse, blogs vanish, documentation moves without a redirect —
and every dead link is a small piece of the internet, gone. Lazarus is the tool for
that moment: paste a dead URL and read the page as the Wayback Machine last saw it.

- **Resurrect** — one paste finds the closest surviving snapshot and renders it
  inline, with its capture date, a link to the original snapshot, a shareable link,
  and one-click save.
- **Audit** — paste up to 50 links and learn which are already preserved and which
  have no snapshot at all — the links most at risk of vanishing. Export as CSV.
- **Graveyard** — saved resurrections live in your browser as tombstone cards.
  Nothing leaves your device.

Lazarus is a pure static site: no server, no keys, no accounts, no cost. The only
network dependency is the Internet Archive's free public API. It runs on GitHub Pages.

## How Kiro was used (paste into the Devpost "how Kiro was used" field)

The project was built spec-first in Kiro's workflow. The repo carries a complete
`.kiro/` directory at its root:

- **Spec-driven development** (`.kiro/specs/lazarus/`): a requirements document
  written EARS-style with acceptance criteria, a design document (architecture,
  data flow, error handling, testing strategy), and an implementation plan whose
  tasks map to requirements. The code was written against that task list, in order.
- **Steering** (`.kiro/steering/`): product, tech, and structure docs that kept the
  build aligned — $0 cost, privacy (URLs go only to archive.org), no external assets.
- **Agent hooks** (`.kiro/hooks/`): `test-on-save.json` runs the unit tests and a
  syntax check on every JavaScript save; `check-requirements.json` re-checks each
  finished task against its acceptance criteria.
- **MCP** (`.kiro/settings/mcp.json`): the public `fetch` MCP server, so Kiro could
  pull live pages (e.g., the Wayback API behaviour) as context while working.
- **Verification**: the finished repo was opened in Kiro under the entrant's account
  and Kiro walked the task list, ran the tests, and confirmed every requirement.

Kiro's spec-driven approach — requirements before code — is what kept a
weekend-sized build honest: every feature traces to a written requirement, and the
tests prove the pure logic before the page ever loads.

## Links (fill at submission time)

- Live app: `https://<github-user>.github.io/lazarus/`
- GitHub repo: `https://github.com/<github-user>/lazarus` (public, MIT license)
- Demo video: `https://www.youtube.com/watch?v=<id>` (public, under 3 minutes)

## Bonus prizes (optional, entrant's choice)

- **Bonus Blog**: publish a public blog post about building Lazarus with Kiro and
  link it in the submission form (top-100 eligible submissions get 2,000 Kiro credits).
- **Social Blitz**: post starting with `#KiroweenHackathon26` about your favourite
  thing about Kiro and link it (5 winners get a 3-month Kiro Pro+ subscription).

## Pre-submission checklist

- [ ] Public GitHub repo with MIT license, `.kiro/` at root, `.kiro/` NOT gitignored
- [ ] Live app URL works (GitHub Pages) — test the geocities resurrection end to end
- [ ] Demo video < 3 min, public on YouTube, shows the app functioning
- [ ] Devpost form: category = Resurrection, description + "how Kiro was used" pasted
- [ ] (Optional) Kiro credits requested via the Credit Request Form by Dec 1, 12:00 PM PT
