import assert from "node:assert/strict";
import { test } from "node:test";
import { compareRawLines, DiffKind } from "../src/viewer/commons/Diff";
import { tryParseLines } from "../src/viewer/commons/Json";
import { rawTextBlocks } from "../src/viewer/commons/RawText";

test("formatting both XML compare panes removes indentation-only differences", () => {
  const before = '<root><group><item id="1"/></group></root>';
  const after = [
    "<root>",
    "    <group>",
    '        <item id="1"/>',
    "    </group>",
    "</root>",
    "",
  ].join("\n");
  const options = { formatted: true, indentation: 2, sortKeys: false };
  const left = rawTextBlocks([], { ...options, xmlSource: before });
  const right = rawTextBlocks([], { ...options, xmlSource: after });

  assert.deepEqual(left, [
    "<root>",
    "  <group>",
    '    <item id="1"/>',
    "  </group>",
    "</root>",
  ]);
  assert.ok(
    compareRawLines(left, right).right.every(
      ({ kind }) => kind === DiffKind.Same,
    ),
  );
  assert.deepEqual(
    rawTextBlocks([], { ...options, formatted: false, xmlSource: before }),
    [before],
  );
});

test("XML formatting retains declarations, mixed content, and whitespace-sensitive subtrees", () => {
  const declarations = [
    '<?xml version="1.0"?>',
    '<!DOCTYPE root [<!-- ]> --><!ENTITY word "hello > world">]>',
  ];
  const children = [
    '<mixed attr=">"> Read <b>this</b> <![CDATA[<tag/>]]> &word; </mixed>',
    '<keep xml:space="preserve"><a/>  <b><c/></b></keep>',
    "<!-- <example/> -->",
    "<?note text?>",
  ];
  const xmlSource =
    declarations.join("") + "<root>" + children.join("") + "</root>";
  assert.deepEqual(
    rawTextBlocks([], {
      formatted: true,
      indentation: 2,
      sortKeys: false,
      xmlSource,
    }),
    [
      ...declarations,
      "<root>",
      ...children.map((child) => "  " + child),
      "</root>",
    ],
  );
});

test("JSON Lines toggle indentation without merging records", () => {
  const jsonLines = tryParseLines('{"z":1,"a":[2]}\n{"empty":{}}');
  assert.ok(Array.isArray(jsonLines));
  const options = { indentation: 2, sortKeys: true };
  assert.deepEqual(rawTextBlocks(jsonLines, { ...options, formatted: true }), [
    '{\n  "a": [\n    2\n  ],\n  "z": 1\n}',
    '{\n  "empty": {}\n}',
  ]);
  assert.deepEqual(rawTextBlocks(jsonLines, { ...options, formatted: false }), [
    '{"a":[2],"z":1}',
    '{"empty":{}}',
  ]);
});
