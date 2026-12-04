// Lazarus — pure functions (no DOM, no network, no storage).
// Every function here is covered by tests/lib.test.mjs and can run in Node.

const TIMESTAMP_RE = /^\d{14}$/;

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/**
 * Normalize user input into a clean http(s) URL, or null when it is not one.
 * Adds https:// when the scheme is missing; rejects anything that is not
 * http or https (javascript:, ftp:, data:, ...).
 */
export function normalizeUrl(input) {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  let parsed;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  return parsed.href;
}

/**
 * Domains whose newest Wayback captures no longer show the original site:
 * the domain lived on after death as a redirect (or as a successor's page),
 * so the snapshot closest to now is the redirect/successor, not the dead site.
 * Each entry is the latest capture VERIFIED (by reading the archived page) to
 * still be the original site's own homepage. Only the site root is covered:
 * a subpage may not have a capture at that exact timestamp.
 * - geocities.com: newest captures are a meta-refresh to Yahoo Small Business.
 *   Last real GeoCities homepage: 2 Dec 2007.
 * - altavista.com: newest captures ARE Yahoo Search pages (Yahoo served its
 *   own search page on the domain). Last real AltaVista homepage: 25 May 2011.
 */
const KNOWN_GOOD_CAPTURES = {
  "geocities.com": {
    timestamp: "20071202031442",
    reason: "the newest snapshots redirect to Yahoo Small Business",
  },
  "altavista.com": {
    timestamp: "20110525013559",
    reason: "the newest snapshots are Yahoo Search pages",
  },
};

/** Hostname of a URL, lowercased with a leading "www." stripped. Null for bad input. */
export function hostnameOf(url) {
  if (typeof url !== "string" || !url) return null;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  return parsed.hostname.replace(/^www\./i, "").toLowerCase();
}

/**
 * The curated last-good capture for a URL, or null.
 * Returns { timestamp, reason } for the homepage of a domain whose newest
 * captures are redirects/successor pages; null for every other URL (including
 * subpages of a listed domain — the curated timestamp is for the homepage).
 */
export function knownGoodCapture(url) {
  const host = hostnameOf(url);
  if (!host) return null;
  const entry = KNOWN_GOOD_CAPTURES[host];
  if (!entry) return null;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.pathname !== "/" && parsed.pathname !== "") return null;
  return { timestamp: entry.timestamp, reason: entry.reason };
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Step a 14-digit Wayback timestamp back by `yearsBack` years (default 2).
 * Used to walk back to an earlier capture when the newest one is a redirect.
 * Feb 29 becomes Feb 28 in a non-leap year. Returns null for bad input, for
 * a non-positive step, or when the result would predate the Wayback Machine
 * (1996 — there are no captures before it).
 */
export function stepTimestampBack(timestamp, yearsBack = 2) {
  if (typeof timestamp !== "string" || !TIMESTAMP_RE.test(timestamp)) return null;
  if (!Number.isInteger(yearsBack) || yearsBack < 1) return null;
  const year = Number(timestamp.slice(0, 4)) - yearsBack;
  if (year < 1996) return null;
  const month = timestamp.slice(4, 6);
  let day = Number(timestamp.slice(6, 8));
  if (month === "02" && day === 29 && !isLeapYear(year)) day = 28;
  return `${year}${month}${String(day).padStart(2, "0")}${timestamp.slice(8)}`;
}

/**
 * Turn the Wayback Availability API payload into a plain result.
 * Payload shape: { archived_snapshots: { closest: { status, available, url, timestamp } } }
 */
export function parseAvailability(payload, _inputUrl) {
  const closest = payload && payload.archived_snapshots
    ? payload.archived_snapshots.closest
    : null;
  if (!closest || closest.available !== true || !closest.url) {
    return { available: false, timestamp: null, snapshotUrl: null, status: null };
  }
  const timestamp = typeof closest.timestamp === "string" && TIMESTAMP_RE.test(closest.timestamp)
    ? closest.timestamp
    : null;
  return {
    available: true,
    timestamp,
    snapshotUrl: closest.url,
    status: closest.status != null ? String(closest.status) : null,
  };
}

/** "20190613084634" -> "13 Jun 2019, 08:46 UTC". Returns null for bad input. */
export function formatTimestamp(ts) {
  if (typeof ts !== "string" || !TIMESTAMP_RE.test(ts)) return null;
  const year = ts.slice(0, 4);
  const month = Number(ts.slice(4, 6));
  const day = Number(ts.slice(6, 8));
  const hour = ts.slice(8, 10);
  const minute = ts.slice(10, 12);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${day} ${MONTHS[month - 1]} ${year}, ${hour}:${minute} UTC`;
}

/** Build the Wayback snapshot URL for a timestamp + original URL. Null for a bad timestamp. */
export function waybackUrl(timestamp, url) {
  if (typeof timestamp !== "string" || !TIMESTAMP_RE.test(timestamp)) return null;
  if (typeof url !== "string" || !url) return null;
  return `https://web.archive.org/web/${timestamp}/${url}`;
}

/** Build a shareable Lazarus link: base + ?u=<url>&t=<timestamp>. */
export function buildShareLink(base, url, timestamp) {
  let parsed;
  try {
    parsed = new URL(base);
  } catch {
    return null;
  }
  parsed.search = "";
  parsed.hash = "";
  parsed.searchParams.set("u", url);
  if (timestamp) parsed.searchParams.set("t", timestamp);
  return parsed.toString();
}

/**
 * Parse a share link's query string. Accepts "?u=...&t=..." or "u=...&t=...".
 * Returns { url, timestamp } (timestamp null when missing/invalid), or null
 * when there is no usable `u` parameter.
 */
export function parseShareParams(query) {
  if (typeof query !== "string") return null;
  const params = new URLSearchParams(query.startsWith("?") ? query : `?${query}`);
  const url = params.get("u");
  if (!url) return null;
  const t = params.get("t");
  return { url, timestamp: t && TIMESTAMP_RE.test(t) ? t : null };
}

/**
 * Classify one audited URL.
 * `result` is a parseAvailability() result, or null when the check itself failed.
 */
export function auditRow(url, result) {
  if (!result) {
    return { url, status: "error", closest: null, snapshotUrl: null };
  }
  if (result.available) {
    return {
      url,
      status: "archived",
      closest: result.timestamp,
      snapshotUrl: result.snapshotUrl,
    };
  }
  return { url, status: "at risk", closest: null, snapshotUrl: null };
}

/** CSV-escape one field (quote when it contains a comma, quote, or newline). */
export function csvEscape(value) {
  const s = value == null ? "" : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Audit rows -> CSV text with a header row. */
export function toCsv(rows) {
  const lines = ["url,status,closest_snapshot,snapshot_url"];
  for (const row of rows) {
    lines.push([
      csvEscape(row.url),
      csvEscape(row.status),
      csvEscape(row.closest),
      csvEscape(row.snapshotUrl),
    ].join(","));
  }
  return lines.join("\n") + "\n";
}

/**
 * Text for the Resurrect loading panel, shown the instant a raise starts.
 * Pure so the loading behaviour is unit-testable; the DOM wiring lives in
 * app.js. The panel replaces the previous result immediately, so the user
 * never stares at a stale page wondering whether anything is happening.
 */
export function resurrectLoadingText(url) {
  const shown = typeof url === "string" && url.trim() ? url.trim() : "this link";
  return `Raising ${shown} from the dead…`;
}

/** Text for the Audit loading panel: "Checking N of M links…". */
export function auditLoadingText(done, total) {
  const d = Number.isInteger(done) && done >= 0 ? done : 0;
  const t = Number.isInteger(total) && total >= 0 ? total : 0;
  return `Checking ${d} of ${t} links…`;
}
