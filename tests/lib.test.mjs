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
