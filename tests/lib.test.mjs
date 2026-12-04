import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeUrl,
  parseAvailability,
  formatTimestamp,
  waybackUrl,
  buildShareLink,
  parseShareParams,
  auditRow,
  csvEscape,
  toCsv,
  hostnameOf,
  knownGoodCapture,
  stepTimestampBack,
  resurrectLoadingText,
  auditLoadingText,
} from "../lib.js";

test("normalizeUrl: adds https:// when the scheme is missing", () => {
  assert.equal(normalizeUrl("example.com"), "https://example.com/");
  assert.equal(normalizeUrl("example.com/page?q=1"), "https://example.com/page?q=1");
});

test("normalizeUrl: keeps a valid scheme, trims whitespace, lowercases host", () => {
  assert.equal(normalizeUrl("  HTTP://EXAMPLE.COM/Path  "), "http://example.com/Path");
  assert.equal(normalizeUrl("https://example.com"), "https://example.com/");
});

test("normalizeUrl: rejects non-HTTP(S) schemes and garbage", () => {
  assert.equal(normalizeUrl("javascript:alert(1)"), null);
  assert.equal(normalizeUrl("ftp://example.com/file"), null);
  assert.equal(normalizeUrl("data:text/html,<h1>x</h1>"), null);
  assert.equal(normalizeUrl("://broken"), null);
  assert.equal(normalizeUrl(""), null);
  assert.equal(normalizeUrl("   "), null);
  assert.equal(normalizeUrl(null), null);
  assert.equal(normalizeUrl(42), null);
});

test("parseAvailability: extracts the closest snapshot", () => {
  const payload = {
    url: "geocities.com",
    archived_snapshots: {
      closest: {
        status: "200",
        available: true,
        url: "http://web.archive.org/web/20190613084634/http://www.geocities.com:80/",
        timestamp: "20190613084634",
      },
    },
  };
  assert.deepEqual(parseAvailability(payload), {
    available: true,
    timestamp: "20190613084634",
    snapshotUrl: "http://web.archive.org/web/20190613084634/http://www.geocities.com:80/",
    status: "200",
  });
});

test("parseAvailability: no snapshot means available:false", () => {
  assert.deepEqual(parseAvailability({ url: "x", archived_snapshots: {} }), {
    available: false, timestamp: null, snapshotUrl: null, status: null,
  });
  assert.deepEqual(parseAvailability({}, null), {
    available: false, timestamp: null, snapshotUrl: null, status: null,
  });
  assert.deepEqual(parseAvailability(null), {
    available: false, timestamp: null, snapshotUrl: null, status: null,
  });
  const unavailable = {
    archived_snapshots: { closest: { status: "404", available: false, url: "", timestamp: "" } },
  };
  assert.equal(parseAvailability(unavailable).available, false);
});

test("formatTimestamp: formats a 14-digit timestamp", () => {
  assert.equal(formatTimestamp("20190613084634"), "13 Jun 2019, 08:46 UTC");
  assert.equal(formatTimestamp("19961022173245"), "22 Oct 1996, 17:32 UTC");
  assert.equal(formatTimestamp("20260101000000"), "1 Jan 2026, 00:00 UTC");
});

test("formatTimestamp: rejects bad input", () => {
  assert.equal(formatTimestamp("20190613"), null);
  assert.equal(formatTimestamp("20191301000000"), null); // month 13
  assert.equal(formatTimestamp("20190001000000"), null); // month 00
  assert.equal(formatTimestamp(""), null);
  assert.equal(formatTimestamp(null), null);
  assert.equal(formatTimestamp(20190613084634), null);
});

test("waybackUrl: builds snapshot URLs and rejects bad timestamps", () => {
  assert.equal(
    waybackUrl("20190613084634", "http://www.geocities.com/"),
    "https://web.archive.org/web/20190613084634/http://www.geocities.com/",
  );
  assert.equal(waybackUrl("20190613", "http://example.com/"), null);
  assert.equal(waybackUrl("20190613084634", ""), null);
});

test("buildShareLink: encodes url + timestamp, strips existing query/hash", () => {
  assert.equal(
    buildShareLink("https://example.com/lazarus/?old=1#frag", "https://www.geocities.com/", "20190613084634"),
    "https://example.com/lazarus/?u=https%3A%2F%2Fwww.geocities.com%2F&t=20190613084634",
  );
  assert.equal(
    buildShareLink("https://example.com/", "https://example.com/a?b=c", null),
    "https://example.com/?u=https%3A%2F%2Fexample.com%2Fa%3Fb%3Dc",
  );
  assert.equal(buildShareLink("not a url", "https://example.com/", null), null);
});

test("parseShareParams: round-trips buildShareLink output", () => {
  const link = buildShareLink("https://example.com/", "https://www.geocities.com/", "20190613084634");
  const parsed = parseShareParams(new URL(link).search);
  assert.deepEqual(parsed, { url: "https://www.geocities.com/", timestamp: "20190613084634" });
});

test("parseShareParams: tolerates missing timestamp and missing param", () => {
  assert.deepEqual(parseShareParams("?u=https%3A%2F%2Fexample.com%2F"), {
    url: "https://example.com/", timestamp: null,
  });
  assert.deepEqual(parseShareParams("u=https%3A%2F%2Fexample.com%2F&t=bad"), {
    url: "https://example.com/", timestamp: null,
  });
  assert.equal(parseShareParams("?t=20190613084634"), null);
  assert.equal(parseShareParams(""), null);
  assert.equal(parseShareParams(null), null);
});

test("auditRow: classifies archived, at risk, and error", () => {
  assert.deepEqual(
    auditRow("https://a.com/", { available: true, timestamp: "20190613084634", snapshotUrl: "https://web.archive.org/web/20190613084634/https://a.com/", status: "200" }),
    { url: "https://a.com/", status: "archived", closest: "20190613084634", snapshotUrl: "https://web.archive.org/web/20190613084634/https://a.com/" },
  );
  assert.deepEqual(
    auditRow("https://b.com/", { available: false, timestamp: null, snapshotUrl: null, status: null }),
    { url: "https://b.com/", status: "at risk", closest: null, snapshotUrl: null },
  );
  assert.deepEqual(
    auditRow("https://c.com/", null),
    { url: "https://c.com/", status: "error", closest: null, snapshotUrl: null },
  );
});

test("csvEscape: quotes only when needed", () => {
  assert.equal(csvEscape("plain"), "plain");
  assert.equal(csvEscape("has,comma"), '"has,comma"');
  assert.equal(csvEscape('has"quote'), '"has""quote"');
  assert.equal(csvEscape("has\nnewline"), '"has\nnewline"');
  assert.equal(csvEscape(null), "");
  assert.equal(csvEscape(200), "200");
});

test("toCsv: header plus one line per row, quoted where needed", () => {
  const csv = toCsv([
    { url: "https://a.com/", status: "archived", closest: "20190613084634", snapshotUrl: "https://web.archive.org/web/20190613084634/https://a.com/" },
    { url: "https://b.com/?x=1,2", status: "at risk", closest: null, snapshotUrl: null },
  ]);
  assert.equal(
    csv,
    "url,status,closest_snapshot,snapshot_url\n" +
      "https://a.com/,archived,20190613084634,https://web.archive.org/web/20190613084634/https://a.com/\n" +
      '"https://b.com/?x=1,2",at risk,,\n',
  );
});

test("hostnameOf: lowercases and strips a leading www.", () => {
  assert.equal(hostnameOf("https://WWW.GeoCities.com/"), "geocities.com");
  assert.equal(hostnameOf("http://altavista.com/search?q=x"), "altavista.com");
  assert.equal(hostnameOf("https://sub.example.com/"), "sub.example.com");
  assert.equal(hostnameOf("https://www.www.example.com/"), "www.example.com");
});

test("hostnameOf: rejects bad input", () => {
  assert.equal(hostnameOf("javascript:alert(1)"), null);
  assert.equal(hostnameOf("ftp://example.com/"), null);
  assert.equal(hostnameOf("not a url"), null);
  assert.equal(hostnameOf(""), null);
  assert.equal(hostnameOf(null), null);
  assert.equal(hostnameOf(42), null);
});

test("knownGoodCapture: curated last-good capture for hijacked homepages", () => {
  // Verified by reading the archived pages: these are the latest captures
  // that still show the original site, not the Yahoo redirect/successor.
  assert.deepEqual(knownGoodCapture("https://www.geocities.com/"), {
    timestamp: "20071202031442",
    reason: "the newest snapshots redirect to Yahoo Small Business",
  });
  assert.deepEqual(knownGoodCapture("https://geocities.com/"), {
    timestamp: "20071202031442",
    reason: "the newest snapshots redirect to Yahoo Small Business",
  });
  assert.deepEqual(knownGoodCapture("https://www.altavista.com/"), {
    timestamp: "20110525013559",
    reason: "the newest snapshots are Yahoo Search pages",
  });
  assert.deepEqual(knownGoodCapture("http://altavista.com/"), {
    timestamp: "20110525013559",
    reason: "the newest snapshots are Yahoo Search pages",
  });
});

test("knownGoodCapture: only the homepage, only listed hosts", () => {
  // A subpage may not have a capture at the homepage's timestamp.
  assert.equal(knownGoodCapture("https://www.geocities.com/SunsetStrip/1234"), null);
  assert.equal(knownGoodCapture("https://www.altavista.com/search?q=x"), null);
  assert.equal(knownGoodCapture("https://example.com/"), null);
  assert.equal(knownGoodCapture("https://www.yahoo.com/"), null);
  assert.equal(knownGoodCapture("not a url"), null);
  assert.equal(knownGoodCapture(null), null);
});

test("stepTimestampBack: steps back two years by default", () => {
  assert.equal(stepTimestampBack("20190613084634"), "20170613084634");
  assert.equal(stepTimestampBack("20190613084634", 10), "20090613084634");
  assert.equal(stepTimestampBack("20261007150419", 1), "20251007150419");
});

test("stepTimestampBack: Feb 29 becomes Feb 28 in a non-leap year", () => {
  assert.equal(stepTimestampBack("20200229120000", 1), "20190228120000");
  assert.equal(stepTimestampBack("20200229120000", 4), "20160229120000"); // 2016 is a leap year
});

test("stepTimestampBack: rejects bad input and pre-1996 results", () => {
  assert.equal(stepTimestampBack("20190613"), null);
  assert.equal(stepTimestampBack(""), null);
  assert.equal(stepTimestampBack(null), null);
  assert.equal(stepTimestampBack("20190613084634", 0), null);
  assert.equal(stepTimestampBack("20190613084634", -1), null);
  assert.equal(stepTimestampBack("20190613084634", 1.5), null);
  assert.equal(stepTimestampBack("19970101000000", 2), null); // before the archive began
  assert.equal(stepTimestampBack("19960101000000", 1), null);
});

test("resurrectLoadingText: names the URL being raised", () => {
  assert.equal(
    resurrectLoadingText("https://www.geocities.com/"),
    "Raising https://www.geocities.com/ from the dead…",
  );
  assert.equal(
    resurrectLoadingText("https://example.com/page"),
    "Raising https://example.com/page from the dead…",
  );
});

test("resurrectLoadingText: falls back to 'this link' for bad input", () => {
  assert.equal(resurrectLoadingText(""), "Raising this link from the dead…");
  assert.equal(resurrectLoadingText("   "), "Raising this link from the dead…");
  assert.equal(resurrectLoadingText(null), "Raising this link from the dead…");
  assert.equal(resurrectLoadingText(42), "Raising this link from the dead…");
});

test("auditLoadingText: counts checked of total", () => {
  assert.equal(auditLoadingText(0, 12), "Checking 0 of 12 links…");
  assert.equal(auditLoadingText(3, 12), "Checking 3 of 12 links…");
  assert.equal(auditLoadingText(12, 12), "Checking 12 of 12 links…");
});

test("auditLoadingText: clamps bad counts to zero", () => {
  assert.equal(auditLoadingText(-1, 5), "Checking 0 of 5 links…");
  assert.equal(auditLoadingText("3", 5), "Checking 0 of 5 links…");
  assert.equal(auditLoadingText(2, null), "Checking 2 of 0 links…");
});
