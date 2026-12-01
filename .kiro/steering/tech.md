# Tech — Lazarus

## Stack

- Pure static site: `index.html` + `styles.css` + `app.js` + `lib.js`. No framework, no bundler, no build step, no backend.
- Runtime: any static host (GitHub Pages). No environment variables, no secrets, no keys.
- Tests: Node's built-in test runner (`node --test`), no test framework dependency.

## Constraints (hard rules)

- **$0**: no paid service anywhere. The only network dependency is the Internet Archive's free public API.
- **Privacy**: the app sends the user's URLs only to `archive.org` and `web.archive.org`. No analytics, no tracking, no third-party requests of any kind.
- **No external assets**: no web fonts, no CDN CSS/JS, no hotlinked images. All styling is hand-written CSS; all icons are inline SVG.
- **Graceful failure**: every network call has a timeout and an inline error state. The page never shows a blank screen or a browser alert.
- **Accessibility basics**: real `<button>` and `<label>` elements, focus-visible outlines, sufficient contrast on the dark theme.

## Key facts (verified, not assumed)

- The Wayback Availability API (`archive.org/wayback/available`) returns `Access-Control-Allow-Origin: *` — browsers can call it directly.
- Snapshot pages on `web.archive.org` are served without an `X-Frame-Options` header, so they can be embedded in an `<iframe>`.
- The Availability API is the only endpoint the app needs; the CDX API does not send CORS headers and is not used.
