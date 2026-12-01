# Lazarus — Bring Dead Links Back to Life

**Kiroween 2026 · Category: Resurrection**

The web rots. Domains lapse, blogs vanish, docs move without a redirect. Lazarus is
the tool for the moment you click a link and find a graveyard: paste the dead URL
and read the page as the Internet Archive's Wayback Machine last saw it — inline,
shareable, and saved in your own Graveyard.

## What it does

1. **Resurrect** — paste any URL. Lazarus asks the Wayback Machine for the closest
   snapshot and renders it in an inline viewer, with the capture date, a link to the
   original snapshot, a copyable share link (`?u=…&t=…`), and one-click save.
2. **Audit** — paste up to 50 URLs, one per line. Lazarus checks each against the
   archive and reports which are already preserved and which have **no snapshot at
   all** — the links most at risk of vanishing. Export the results as CSV.
3. **Graveyard** — saved resurrections live in your browser (localStorage) as
   tombstone cards. Nothing leaves your device.

## Cost: $0

Pure static site — HTML, CSS, JavaScript, no build step, no server, no keys, no
accounts. The only network dependency is the Internet Archive's free public
Availability API (CORS-enabled). Snapshots are framed from `web.archive.org`.

## Run it locally

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Test it

```bash
node --test tests/lib.test.mjs   # unit tests for lib.js
node --check app.js && node --check lib.js
```

## Deploy (free, GitHub Pages)

1. Create a public GitHub repo, push this folder.
2. Repo → Settings → Pages → deploy from the `main` branch, root folder.
3. The site is live at `https://<you>.github.io/<repo>/`.

## How it was built

Spec-driven, in Kiro's workflow: `.kiro/specs/lazarus/` holds the requirements,
design, and task list; `.kiro/steering/` holds product/tech/structure guidance;
`.kiro/hooks/` runs the tests on every JS save and re-checks finished tasks against
the acceptance criteria; `.kiro/settings/mcp.json` wires the public `fetch` MCP
server. See `SUBMISSION.md` for the full "how Kiro was used" write-up.

## License

MIT — see `LICENSE`.
