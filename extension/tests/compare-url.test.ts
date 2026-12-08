import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchCompareText } from "../src/viewer/commons/CompareUrl";

const SOURCE = "https://viewer.example/api/document.json";

test("a bare hostname attempts HTTPS before falling back to HTTP and preserves the port", async () => {
  const attempts: string[] = [];
  const text = await fetchCompareText(
    " example.test:443/feed ",
    SOURCE,
    async (url) => {
      attempts.push(url.href);
      if (url.protocol === "https:") throw new Error("Connection refused");
      return "feed";
    },
  );
  assert.equal(text, "feed");
  assert.deepEqual(attempts, [
    "https://example.test/feed",
    "http://example.test:443/feed",
  ]);
});

test("successful HTTPS, explicit URLs, and relative paths each make one request", async () => {
  for (const [input, expected] of [
    ["//example.test/feed", "https://example.test/feed"],
    ["http://example.test/feed", "http://example.test/feed"],
    ["./other.json", "https://viewer.example/api/other.json"],
    ["file:///tmp/feed.xml", "file:///tmp/feed.xml"],
  ]) {
    const attempts: string[] = [];
    const text = await fetchCompareText(input, SOURCE, async (url) => {
      attempts.push(url.href);
      return "feed";
    });
    assert.equal(text, "feed");
    assert.deepEqual(attempts, [expected], input);
  }
});

test("failed attempts report both protocols, while an explicit HTTPS error is returned directly", async () => {
  const fail = async (url: URL) => {
    throw new Error(`Unavailable at ${url.href}`);
  };

  await assert.rejects(
    fetchCompareText("example.test/feed", SOURCE, fail),
    /HTTPS: Unavailable at https:\/\/example\.test\/feed.*HTTP: Unavailable at http:\/\/example\.test\/feed/,
  );
  await assert.rejects(
    fetchCompareText("https://example.test/feed", SOURCE, fail),
    { message: "Unavailable at https://example.test/feed" },
  );
});
