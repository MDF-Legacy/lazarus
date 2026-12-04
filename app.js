// Lazarus — DOM wiring and side effects. Pure logic lives in lib.js.
import {
  normalizeUrl,
  parseAvailability,
  formatTimestamp,
  waybackUrl,
  buildShareLink,
  parseShareParams,
  auditRow,
  toCsv,
  knownGoodCapture,
  stepTimestampBack,
  resurrectLoadingText,
  auditLoadingText,
} from "./lib.js";

const AVAILABILITY_ENDPOINT = "https://archive.org/wayback/available?url=";
const FETCH_TIMEOUT_MS = 15000;
const AUDIT_MAX_URLS = 50;
const AUDIT_CONCURRENCY = 5;
const GRAVEYARD_KEY = "lazarus-graveyard-v1";

const $ = (id) => document.getElementById(id);

const els = {
  form: $("resurrect-form"),
  urlInput: $("url-input"),
  status: $("resurrect-status"),
  loading: $("resurrect-loading"),
  loadingText: $("resurrect-loading-text"),
  result: $("resurrect-result"),
  meta: $("viewer-meta"),
  frame: $("viewer-frame"),
  frameWrap: $("viewer-frame-wrap"),
  openBtn: $("open-snapshot"),
  copyBtn: $("copy-share-link"),
  saveBtn: $("save-graveyard"),
  earlierBtn: $("earlier-snapshot"),
  auditForm: $("audit-form"),
  auditInput: $("audit-input"),
  auditProgress: $("audit-progress"),
  auditLoading: $("audit-loading"),
  auditLoadingText: $("audit-loading-text"),
  auditSummary: $("audit-summary"),
  auditTableBody: $("audit-table-body"),
  auditTable: $("audit-table"),
  csvBtn: $("download-csv"),
  graveyardList: $("graveyard-list"),
  graveyardEmpty: $("graveyard-empty"),
};

let currentResurrection = null; // { url, timestamp, snapshotUrl, status }
let auditResults = [];

// Request identity: only the LATEST raise/audit may paint. If the user
// raises a new link while an earlier lookup is still in flight, the stale
// one must stay silent when it finally lands — otherwise its error (or its
// older page) would overwrite the newer result.
let resurrectSeq = 0;
let auditSeq = 0;

function setStatus(message, kind) {
  els.status.textContent = message;
  els.status.className = kind ? `status ${kind}` : "status";
}

function showResult(show) {
  els.result.hidden = !show;
}

// --- Loading state -----------------------------------------------------------
// The loading panel is the whole point of the fix for the "is it working?"
// bug: it appears SYNCHRONOUSLY in the submit handler, before any network
// wait, and it replaces the previous result at once — the old iframe is
// dropped (src -> about:blank) so a stale page can never sit there looking
// like the answer while the new one is still being dug up.
//
// Two guarantees, because showing the panel in the DOM is not the same as
// the user SEEING it:
//  - nextPaint(): the panel must actually be painted before any result can
//    replace it. Without this, a fast lookup (a curated capture returns
//    without any network wait) unhides and re-hides the panel inside one
//    microtask — the browser never paints it, so the user sees no loading
//    phase at all. That was the second-raise bug: the first search was a
//    slow archive fetch (loading painted for a minute), the next was a
//    curated demo link (loading lived for 0 ms).
//  - MIN_LOADING_MS: even after a paint, a single 16 ms frame is
//    imperceptible. The panel stays up for at least this long on every
//    search, so the loading phase is genuinely visible. Slow lookups already
//    exceed it, so this only ever stretches instant ones.
const MIN_LOADING_MS = 600;
const nextPaint = () =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

async function ensureMinLoading(startedAt) {
  const remaining = MIN_LOADING_MS - (performance.now() - startedAt);
  if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
}

function showResurrectLoading(url) {
  els.frame.src = "about:blank";
  showResult(false);
  els.loadingText.textContent = resurrectLoadingText(url);
  els.loading.hidden = false;
}

function hideResurrectLoading() {
  els.loading.hidden = true;
}

function showAuditLoading(total) {
  els.auditTable.hidden = true;
  els.csvBtn.hidden = true;
  els.auditSummary.textContent = "";
  els.auditLoadingText.textContent = auditLoadingText(0, total);
  els.auditLoading.hidden = false;
}

function hideAuditLoading() {
  els.auditLoading.hidden = true;
}

/** Fetch the closest snapshot for a URL, with a timeout. Throws on failure. */
async function fetchAvailability(url) {
  // Some dead domains lived on as redirects (or as a successor's page), so the
  // snapshot closest to now is not the dead site at all. For those we skip the
  // "closest" lookup and use the last capture verified to be the original site.
  // (The Availability API's `timestamp` parameter is not usable here: it
  // consistently times out server-side. The curated timestamp is verified, so
  // the snapshot URL is built directly and the archive resolves it.)
  const known = knownGoodCapture(url);
  if (known) {
    return {
      available: true,
      timestamp: known.timestamp,
      snapshotUrl: waybackUrl(known.timestamp, url),
      status: null,
      redirected: true,
      reason: known.reason,
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(AVAILABILITY_ENDPOINT + encodeURIComponent(url), {
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Archive answered HTTP ${response.status}`);
    const payload = await response.json();
    return parseAvailability(payload, url);
  } finally {
    clearTimeout(timer);
  }
}

function renderResurrection(url, availability) {
  hideResurrectLoading();
  const when = availability.timestamp ? formatTimestamp(availability.timestamp) : null;
  const snapshotLink = availability.timestamp
    ? waybackUrl(availability.timestamp, url)
    : availability.snapshotUrl;

  els.meta.textContent = "";
  const parts = [];
  // `approximate` means the timestamp was stepped back by hand: the archive
  // shows the capture nearest to that date, not necessarily that exact date.
  if (when) parts.push(availability.approximate ? `Capture nearest to ${when}` : `Last captured ${when}`);
  if (availability.status) parts.push(`archived status ${availability.status}`);
  parts.push(url);
  els.meta.textContent = parts.join(" · ");

  els.frame.src = snapshotLink;
  els.openBtn.href = snapshotLink;
  currentResurrection = {
    url,
    timestamp: availability.timestamp,
    snapshotUrl: snapshotLink,
    status: availability.status,
  };
  showResult(true);
  if (availability.redirected) {
    setStatus(
      `Risen from the dead — showing an earlier capture, because ${availability.reason}. ` +
        "The page below is the archived copy.",
      "ok",
    );
  } else {
    setStatus("Risen from the dead. The page below is the archived copy.", "ok");
  }
}

function renderNoSnapshot(url) {
  hideResurrectLoading();
  currentResurrection = null;
  showResult(false);
  setStatus(
    "No snapshot found — the Wayback Machine never captured this page. " +
      "You can ask it to save the live page now, if it still loads.",
    "warn",
  );
  els.openBtn.href = `https://web.archive.org/save/${encodeURIComponent(url)}`;
  els.openBtn.textContent = "Ask the Wayback Machine to save it";
  // Reuse the result panel as the "save now" escape hatch.
  els.result.hidden = false;
  els.frameWrap.hidden = true;
  els.copyBtn.hidden = true;
  els.saveBtn.hidden = true;
  els.earlierBtn.hidden = true;
}

function resetViewerChrome() {
  els.frameWrap.hidden = false;
  els.copyBtn.hidden = false;
  els.saveBtn.hidden = false;
  els.earlierBtn.hidden = false;
  els.openBtn.textContent = "Open snapshot on archive.org";
}

// --- Earlier capture --------------------------------------------------------
// Step the current snapshot back two years and load the capture nearest to
// that date. The archive resolves the stepped timestamp to the closest capture
// it actually has, so this walks back past a redirect era without needing the
// Availability API's (unreliable) timestamp parameter.

els.earlierBtn.addEventListener("click", () => {
  if (!currentResurrection || !currentResurrection.timestamp) return;
  const stepped = stepTimestampBack(currentResurrection.timestamp, 2);
  if (!stepped) {
    setStatus("No earlier capture to step to — the archive starts in 1996.", "warn");
    return;
  }
  const snapshotLink = waybackUrl(stepped, currentResurrection.url);
  if (!snapshotLink) return;
  renderResurrection(currentResurrection.url, {
    available: true,
    timestamp: stepped,
    snapshotUrl: snapshotLink,
    status: null,
    approximate: true,
  });
});

async function resurrect(rawInput, forcedTimestamp) {
  const url = normalizeUrl(rawInput);
  if (!url) {
    setStatus("That does not look like a web address. Paste a full URL, e.g. https://example.com/page", "error");
    return;
  }
  const mySeq = ++resurrectSeq;
  resetViewerChrome();
  setStatus("Digging through the archive…", "");
  showResurrectLoading(url);
  const loadingStartedAt = performance.now();
  try {
    await nextPaint(); // let the loading panel actually paint before any result
    if (forcedTimestamp) {
      const snapshotLink = waybackUrl(forcedTimestamp, url);
      if (!snapshotLink) throw new Error("Bad snapshot timestamp in the shared link.");
      if (mySeq !== resurrectSeq) return; // a newer raise owns the screen now
      await ensureMinLoading(loadingStartedAt);
      if (mySeq !== resurrectSeq) return;
      renderResurrection(url, {
        available: true,
        timestamp: forcedTimestamp,
        snapshotUrl: snapshotLink,
        status: null,
      });
      return;
    }
    const availability = await fetchAvailability(url);
    if (mySeq !== resurrectSeq) return; // a newer raise started; stay silent
    await ensureMinLoading(loadingStartedAt);
    if (mySeq !== resurrectSeq) return;
    if (!availability.available) {
      renderNoSnapshot(url);
      return;
    }
    renderResurrection(url, availability);
  } catch (err) {
    if (mySeq !== resurrectSeq) return; // a newer raise owns the screen now
    await ensureMinLoading(loadingStartedAt);
    if (mySeq !== resurrectSeq) return;
    hideResurrectLoading();
    showResult(false);
    const reason = err && err.name === "AbortError"
      ? "the archive took too long to answer"
      : "the archive could not be reached";
    setStatus(`Could not check the archive (${reason}). Check your connection and try again.`, "error");
  }
}

// --- Share link -------------------------------------------------------------

async function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  document.execCommand("copy");
  document.body.removeChild(area);
}

els.copyBtn.addEventListener("click", async () => {
  if (!currentResurrection) return;
  const base = `${window.location.origin}${window.location.pathname}`;
  const link = buildShareLink(base, currentResurrection.url, currentResurrection.timestamp);
  try {
    await copyText(link);
    els.copyBtn.textContent = "Link copied ✓";
    setTimeout(() => { els.copyBtn.textContent = "Copy share link"; }, 2000);
  } catch {
    setStatus("Could not copy automatically — long-press the address bar link instead.", "error");
  }
});

// --- Graveyard (localStorage) ------------------------------------------------

function loadGraveyard() {
  try {
    const raw = window.localStorage.getItem(GRAVEYARD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function storeGraveyard(entries) {
  try {
    window.localStorage.setItem(GRAVEYARD_KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

function renderGraveyard() {
  const entries = loadGraveyard();
  els.graveyardList.textContent = "";
  els.graveyardEmpty.hidden = entries.length > 0;
  for (const entry of entries) {
    const card = document.createElement("article");
    card.className = "tombstone";

    const title = document.createElement("button");
    title.className = "tombstone-title";
    title.type = "button";
    title.textContent = entry.url;
    title.title = "Open this resurrection";
    title.addEventListener("click", () => {
      els.urlInput.value = entry.url;
      resurrect(entry.url, entry.timestamp || null);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    const date = document.createElement("p");
    date.className = "tombstone-date";
    date.textContent = entry.timestamp
      ? `Captured ${formatTimestamp(entry.timestamp) || entry.timestamp}`
      : "Capture date unknown";

    const remove = document.createElement("button");
    remove.className = "tombstone-remove";
    remove.type = "button";
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", `Remove ${entry.url} from the Graveyard`);
    remove.addEventListener("click", () => {
      storeGraveyard(loadGraveyard().filter((e) => e.url !== entry.url || e.timestamp !== entry.timestamp));
      renderGraveyard();
    });

    card.append(title, date, remove);
    els.graveyardList.appendChild(card);
  }
}

els.saveBtn.addEventListener("click", () => {
  if (!currentResurrection) return;
  const entries = loadGraveyard();
  const exists = entries.some(
    (e) => e.url === currentResurrection.url && e.timestamp === currentResurrection.timestamp,
  );
  if (exists) {
    els.saveBtn.textContent = "Already in the Graveyard";
    setTimeout(() => { els.saveBtn.textContent = "Save to Graveyard"; }, 2000);
    return;
  }
  entries.unshift({
    url: currentResurrection.url,
    timestamp: currentResurrection.timestamp,
    snapshotUrl: currentResurrection.snapshotUrl,
    savedAt: new Date().toISOString(),
  });
  if (storeGraveyard(entries)) {
    renderGraveyard();
    els.saveBtn.textContent = "Saved ✓";
  } else {
    els.saveBtn.textContent = "Could not save (storage unavailable)";
  }
  setTimeout(() => { els.saveBtn.textContent = "Save to Graveyard"; }, 2000);
});

// --- Audit -------------------------------------------------------------------

function auditRowElement(row) {
  const tr = document.createElement("tr");
  tr.className = `audit-${row.status.replace(" ", "-")}`;

  const urlCell = document.createElement("td");
  urlCell.className = "audit-url";
  urlCell.textContent = row.url;

  const statusCell = document.createElement("td");
  statusCell.textContent = row.status;

  const dateCell = document.createElement("td");
  dateCell.textContent = row.closest ? formatTimestamp(row.closest) || row.closest : "—";

  const linkCell = document.createElement("td");
  if (row.snapshotUrl) {
    const a = document.createElement("a");
    a.href = row.snapshotUrl;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = "View snapshot";
    linkCell.appendChild(a);
  } else {
    linkCell.textContent = "—";
  }

  tr.append(urlCell, statusCell, dateCell, linkCell);
  return tr;
}

async function runAudit(urls) {
  const mySeq = ++auditSeq;
  auditResults = [];
  els.auditTableBody.textContent = "";
  els.auditProgress.textContent = "";
  showAuditLoading(urls.length);
  const loadingStartedAt = performance.now();
  await nextPaint(); // paint the loading panel before any result can replace it
  let done = 0;
  const updateProgress = () => {
    els.auditLoadingText.textContent = auditLoadingText(done, urls.length);
  };
  updateProgress();

  let next = 0;
  async function worker() {
    while (next < urls.length) {
      if (mySeq !== auditSeq) return; // a newer audit started
      const url = urls[next];
      next += 1;
      let result = null;
      const normalized = normalizeUrl(url);
      if (normalized) {
        try {
          result = await fetchAvailability(normalized);
        } catch {
          result = null; // error row, keep going
        }
      }
      if (mySeq !== auditSeq) return; // don't append into the newer audit's table
      const row = auditRow(normalized || url, result);
      auditResults.push(row);
      els.auditTableBody.appendChild(auditRowElement(row));
      done += 1;
      updateProgress();
    }
  }

  await Promise.all(Array.from({ length: Math.min(AUDIT_CONCURRENCY, urls.length) }, worker));

  if (mySeq !== auditSeq) return; // a newer audit owns the summary now
  await ensureMinLoading(loadingStartedAt);
  if (mySeq !== auditSeq) return;
  const archived = auditResults.filter((r) => r.status === "archived").length;
  const atRisk = auditResults.filter((r) => r.status === "at risk").length;
  const errors = auditResults.filter((r) => r.status === "error").length;
  hideAuditLoading();
  els.auditTable.hidden = false;
  els.auditProgress.textContent = `Done — ${urls.length} checked.`;
  els.auditSummary.textContent =
    `${archived} already preserved · ${atRisk} at risk (no snapshot) · ${errors} could not be checked.`;
  els.csvBtn.hidden = false;
}

els.auditForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const lines = els.auditInput.value.split("\n").map((l) => l.trim()).filter(Boolean);
  if (!lines.length) {
    els.auditProgress.textContent = "Paste at least one URL, one per line.";
    return;
  }
  const urls = lines.slice(0, AUDIT_MAX_URLS);
  if (lines.length > AUDIT_MAX_URLS) {
    els.auditProgress.textContent = `First ${AUDIT_MAX_URLS} URLs only — the audit is capped at ${AUDIT_MAX_URLS} per run.`;
  }
  runAudit(urls);
});

els.csvBtn.addEventListener("click", () => {
  const blob = new Blob([toCsv(auditResults)], { type: "text/csv" });
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = "lazarus-audit.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(href);
});

// --- Boot --------------------------------------------------------------------

els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  resurrect(els.urlInput.value, null);
});

renderGraveyard();

// Auto-run from a shared resurrection link (?u=...&t=...).
const shared = parseShareParams(window.location.search);
if (shared) {
  els.urlInput.value = shared.url;
  resurrect(shared.url, shared.timestamp);
}
