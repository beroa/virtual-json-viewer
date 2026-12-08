import type { JObject, Lines, Root } from "./Json";

const PARSER_ERROR_NAMESPACE =
  "http://www.mozilla.org/newlayout/xml/parsererror.xml";

export function looksLikeXml(text: string): boolean {
  return text.trimStart().startsWith("<");
}

export function splitLines(text: string): string[] {
  return text.split(/\r\n?|\n/);
}

export function withUtf8Declaration(text: string): string {
  return text.replace(/^<\?xml\s[^?]*\?>/, (declaration) =>
    declaration.replace(
      /\bencoding\s*=\s*(["'])([^"']*)\1/,
      'encoding="UTF-8"',
    ),
  );
}

export function tryParseLines(text: string): Result<Lines> {
  const document = new DOMParser().parseFromString(text, "application/xml");
  const error = document.getElementsByTagNameNS(
    PARSER_ERROR_NAMESPACE,
    "parsererror",
  )[0];
  if (error) {
    return new Error(error.textContent?.trim() || "Invalid XML");
  }

  // Walk from leaves to root without recursing through deeply nested XML.
  const projected = new Map<Node, JObject>();
  const walker = document.createTreeWalker(document);
  let node: Node = document;
  let child: Node | null;
  while ((child = walker.lastChild())) node = child;

  while (node !== document) {
    const entry = projectNode(node, projected);
    if (entry) projected.set(node, entry);

    const sibling = walker.previousSibling();
    if (sibling) {
      node = sibling;
      while ((child = walker.lastChild())) node = child;
    } else {
      node = walker.parentNode()!;
    }
  }

  return [object([["#document", takeChildren(document, projected)]])];
}

function projectNode(
  node: Node,
  projected: Map<Node, JObject>,
): JObject | undefined {
  switch (node.nodeType) {
    case Node.ELEMENT_NODE: {
      const element = node as Element;
      const fields: [string, Root][] = Array.from(
        element.attributes,
        ({ name, value }) => [`@${name}`, value],
      );
      const children = takeChildren(element, projected);
      if (children.length) fields.push(["#children", children]);
      const entry = object([[element.tagName, object(fields)]]);
      const id = element.getAttribute("xml:id") ?? element.getAttribute("id");
      entry.arrayMatchKey = JSON.stringify([element.tagName, id]);
      return entry;
    }
    case Node.TEXT_NODE:
      return object([["#text", node.nodeValue ?? ""]]);
    case Node.CDATA_SECTION_NODE:
      return object([["#cdata", node.nodeValue ?? ""]]);
    case Node.COMMENT_NODE:
      return object([["#comment", node.nodeValue ?? ""]]);
    case Node.PROCESSING_INSTRUCTION_NODE:
      return object([[`?${node.nodeName}`, node.nodeValue ?? ""]]);
    case Node.DOCUMENT_TYPE_NODE:
      return object([
        ["#doctype", new XMLSerializer().serializeToString(node)],
      ]);
  }
}

function takeChildren(parent: Node, projected: Map<Node, JObject>): Root[] {
  const children: Root[] = [];
  for (let child = parent.firstChild; child; child = child.nextSibling) {
    const entry = projected.get(child);
    if (entry) {
      children.push(entry);
      projected.delete(child);
    }
  }
  return children;
}

function object(entries: [string, Root][]): JObject {
  const content: JObject["content"] = Object.create(null);
  const keys = entries.map(([key, value]) => {
    content[key] = value;
    return key;
  });
  return { content, keys, length: keys.length };
}
