# Requirements Document — Lazarus

## Introduction

Lazarus is a free, zero-backend web app that brings dead links back to life. A user pastes a URL that no longer loads; Lazarus finds the nearest surviving snapshot of that page in the Internet Archive's Wayback Machine and shows it inline, ready to read and share. A second tool audits a whole list of links and reports which ones have no archive snapshot at all — the links most at risk of being lost forever. Saved resurrections are kept in a local "Graveyard". The app is a single static site: no server, no keys, no accounts, no cost. It runs on GitHub Pages.

Category: **Resurrection** — dead technology (the early web, GeoCities-era pages, dead blogs and docs) brought back to life with today's web.

## Glossary

- **Dead link**: a URL whose live site no longer returns the page (domain gone, page 404, server down).
- **Snapshot**: a capture of a URL stored by the Wayback Machine, identified by a 14-digit timestamp (`YYYYMMDDHHMMSS`).
- **Availability API**: the Internet Archive endpoint `https://archive.org/wayback/available?url=<url>` that returns the closest snapshot for a URL. It sends `Access-Control-Allow-Origin: *`, so browsers may call it directly.
- **Graveyard**: the in-browser collection (localStorage) of resurrections the user has saved.
- **Audit**: a batch check of many URLs reporting each one's archive status.

## Requirements

### Requirement 1: Single-link resurrection

**User Story:** As a reader following an old link, I want to paste a dead URL and see the page as it last lived, so I can read what the link pointed to.

#### Acceptance Criteria

1. WHEN the user submits a URL, THE Lazarus SHALL query the Wayback Availability API for the closest snapshot.
2. WHEN a snapshot exists, THE Lazarus SHALL display its capture date and time, the snapshot's archived HTTP status, and a link to open it on web.archive.org.
3. WHEN a snapshot exists, THE Lazarus SHALL render the snapshot inline in a viewer frame so the page can be read without leaving Lazarus.
4. WHEN no snapshot exists, THE Lazarus SHALL say so plainly and offer to open the Wayback "Save Page Now" flow so the user can request a fresh capture.
5. WHEN the Availability API cannot be reached (network error or timeout), THE Lazarus SHALL show a clear error and let the user retry.
6. WHEN the user submits a malformed URL or a non-HTTP(S) URL, THE Lazarus SHALL reject it with a plain-language message and SHALL NOT issue a request.

### Requirement 2: Shareable resurrection links

**User Story:** As a reader who resurrected a page, I want a link I can send to someone else that opens the same resurrection, so the dead link becomes shareable again.

#### Acceptance Criteria

1. WHEN a resurrection is shown, THE Lazarus SHALL provide a "Copy link" action that copies a URL containing the original URL and the snapshot timestamp as query parameters.
2. WHEN Lazarus loads with `?u=<url>&t=<timestamp>` parameters, THE Lazarus SHALL automatically run the resurrection for that URL and timestamp.
3. WHEN the timestamp parameter is missing or invalid, THE Lazarus SHALL fall back to the closest-snapshot lookup for the given URL.

### Requirement 3: Graveyard (saved resurrections)

**User Story:** As a researcher collecting dead links, I want to keep the pages I resurrect in one place, so I can return to them later.

#### Acceptance Criteria

1. WHEN the user saves a resurrection, THE Lazarus SHALL store the original URL, snapshot timestamp, capture date, and page title (when known) in localStorage.
2. WHEN the Graveyard is opened, THE Lazarus SHALL list saved resurrections as tombstone cards, newest first.
3. WHEN the user clicks a tombstone, THE Lazarus SHALL load that resurrection.
4. WHEN the user removes a tombstone, THE Lazarus SHALL delete that entry and update the list immediately.
5. WHEN localStorage is unavailable or full, THE Lazarus SHALL still show the current resurrection and SHALL NOT crash.

### Requirement 4: Link audit (batch archive check)

**User Story:** As a writer or maintainer with a list of links, I want to check them all at once, so I know which ones are already preserved and which are at risk of vanishing.

#### Acceptance Criteria

1. WHEN the user pastes one URL per line (up to 50) and starts an audit, THE Lazarus SHALL check each URL against the Availability API.
2. WHEN the audit finishes a URL, THE Lazarus SHALL show one row per URL with: the URL, status `archived` or `at risk` (no snapshot), closest snapshot date when archived, and a link to the snapshot.
3. WHEN the audit is running, THE Lazarus SHALL show live progress (checked/total) and SHALL NOT freeze the page.
4. WHEN the audit completes, THE Lazarus SHALL show a summary count (archived vs at risk) and offer a CSV download of the full results.
5. WHEN an individual URL fails to check (bad URL, network error), THE Lazarus SHALL mark that row `error` and continue with the rest.

### Requirement 5: Zero-backend, zero-cost deployment

**User Story:** As the project owner, I want the app to run as a static site with no server, keys, or paid services, so it costs nothing to host and cannot go down with a backend.

#### Acceptance Criteria

1. THE Lazarus SHALL consist only of static files (HTML, CSS, JavaScript) with no build step and no server-side code.
2. THE Lazarus SHALL call only the public Internet Archive endpoints; it SHALL NOT require any API key, account, or login.
3. THE Lazarus SHALL run correctly when served from any static host (GitHub Pages, local file server) with no environment configuration.
4. THE Lazarus SHALL NOT send the user's URLs anywhere except the Internet Archive's public availability endpoint.

### Requirement 6: Presentation (spooky, polished, usable)

**User Story:** As a visitor, I want the app to look deliberate and memorable — a graveyard for the dead web — while staying fast and readable, so the demo is worth watching.

#### Acceptance Criteria

1. THE Lazarus SHALL present a coherent dark "graveyard" visual theme built with hand-written CSS and inline SVG only (no external font, image, or CSS downloads).
2. THE Lazarus SHALL be usable on desktop and mobile widths without horizontal scrolling.
3. THE Lazarus SHALL show a clear loading state during every network call and a clear empty state before the first resurrection.
4. THE Lazarus SHALL keep all user-visible text in English.
