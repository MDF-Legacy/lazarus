# Structure — Lazarus

```
lazarus/
├── index.html                  # Page skeleton; loads styles.css, lib.js, app.js
├── styles.css                  # Hand-written graveyard theme; no external assets
├── lib.js                      # Pure functions, no DOM, no network — unit-tested
├── app.js                      # DOM wiring + side effects (fetch, iframe, storage)
├── tests/
│   └── lib.test.mjs            # node --test
├── .kiro/
│   ├── specs/lazarus/          # requirements.md, design.md, tasks.md
│   ├── steering/               # product.md, tech.md, structure.md
│   ├── hooks/                  # test-on-save.json, check-requirements.json
│   └── settings/mcp.json       # fetch MCP server
├── README.md
├── LICENSE                     # MIT
├── demo-script.md              # Shot list for the <3 min demo video
└── SUBMISSION.md               # Draft Devpost submission text
```

## Conventions

- `lib.js` never touches `document`, `window`, `fetch`, or `localStorage`. If a function needs any of those, it belongs in `app.js`.
- All user-visible strings live in `app.js`/`index.html` in plain English. No string is built from user input without escaping (use `textContent`, never `innerHTML`, for user-supplied values).
- Keep functions small and named for what they do (`normalizeUrl`, `parseAvailability`). No clever one-liners.
- Every new behavior starts as a requirement in the spec, then a task, then code — in that order.
