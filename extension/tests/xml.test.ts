import assert from "node:assert/strict";
import { test } from "node:test";
import { isXmlContentType } from "../src/content/Activator";
import { compareRawLines, DiffKind } from "../src/viewer/commons/Diff";
import { splitLines, withUtf8Declaration } from "../src/viewer/commons/Xml";
import { matchXmlLines } from "../src/viewer/components/RenderedText/XmlSyntax";

test("activates for XML data MIME types while leaving XHTML and SVG rendering alone", () => {
  for (const mimeType of [
    "text/xml",
    "application/xml",
    "application/rss+xml",
    "application/soap+xml",
  ]) {
    assert.equal(isXmlContentType(mimeType), true, mimeType);
  }
  for (const mimeType of [
    "application/xhtml+xml",
    "image/svg+xml",
    "text/html",
    "application/json",
  ]) {
    assert.equal(isXmlContentType(mimeType), false, mimeType);
  }
});

test("raw XML compare aligns different line endings and retains changed markup", () => {
  const before = splitLines('<root>\r\n  <item id="1" />\r\n</root>\r\n');
  const after = splitLines('<root>\n  <item id="2" />\n</root>\n');
  const diff = compareRawLines(before, after);

  assert.deepEqual(
    diff.right.map(({ kind }) => kind),
    [DiffKind.Same, DiffKind.Added, DiffKind.Same, DiffKind.Same],
  );
  assert.equal(diff.left[1].kind, DiffKind.Removed);
  assert.equal(diff.right[1].text, '  <item id="2" />');
  assert.ok(diff.right[1].inlineDiffs?.length);
});

test("saving decoded XML as UTF-8 updates the declaration and preserves element content", () => {
  const contents = '<entry encoding="windows-1252">Café</entry>';
  assert.equal(
    withUtf8Declaration(
      `<?xml version="1.0" encoding='windows-1252'?>\n${contents}`,
    ),
    `<?xml version="1.0" encoding="UTF-8"?>\n${contents}`,
  );
  assert.equal(withUtf8Declaration(contents), contents);
});

test("RSS markup uses distinct colors for tag names, attributes, values, and entities", () => {
  const lines = [
    { text: '<?xml version="1.0"?>' },
    { text: "<rss><atom:link rel=\"self\" href='/feed?a=1&amp;b=2'/>" },
    { text: "<title>News &amp; updates</title></rss>" },
  ];
  const highlighted = matchXmlLines(lines).map((matches, index) =>
    matches.map(({ start, end, metadata }) => [
      lines[index].text.slice(start, end),
      metadata.className,
    ]),
  );
  assert.deepEqual(highlighted, [
    [['<?xml version="1.0"?>', "text-json-value"]],
    [
      ["<rss", "text-json-key"],
      [">", "text-json-key"],
      ["<atom:link", "text-json-key"],
      ["rel", "text-json-value"],
      ['"self"', "text-json-string"],
      ["href", "text-json-value"],
      ["'/feed?a=1&amp;b=2'", "text-json-string"],
      ["/>", "text-json-key"],
    ],
    [
      ["<title", "text-json-key"],
      [">", "text-json-key"],
      ["&amp;", "text-json-value"],
      ["</title", "text-json-key"],
      [">", "text-json-key"],
      ["</rss", "text-json-key"],
      [">", "text-json-key"],
    ],
  ]);
});

test("multiline XML syntax continues across compare placeholders and empty lines", () => {
  const lines = [
    { text: "<root><!--" },
    { text: "<fake/>", placeholder: true },
    { text: "" },
    { text: " <ignored/> -->" },
    { text: "<![CDATA[<ignored/>" },
    { text: ']]><item name="two' },
    { text: 'lines"/></root>' },
  ];

  const highlights = matchXmlLines(lines);
  assert.deepEqual(highlights.slice(1, 3), [[], []]);
  assert.deepEqual(
    highlights.slice(3, 6).map((matches) => matches[0].metadata.className),
    ["text-viewer-foreground/60", "text-json-string", "text-json-string"],
  );
  assert.equal(highlights[6][0].start, 0);
  assert.equal(highlights[6][0].end, 'lines"'.length);
  assert.equal(highlights[6][0].metadata.className, "text-json-string");
});
