import { scanXmlTokens } from "./XmlTokens";

const XML_WHITESPACE = /^[ \t\r\n]*$/;

type Segment = {
  start: number;
  end: number;
  depth: number;
  resumeAt?: number;
};

type OpenElement = {
  opening: Segment;
  hasMarkup: boolean;
  preserve: boolean;
};

// The viewer validates XML before formatting. Keep the original markup and only
// reflow whitespace around child markup in elements with no character data.
export function formatXml(source: string, indentation: number): string {
  const start = source.startsWith("\uFEFF") ? 1 : 0;
  const segments = collectSegments(source);
  if (!segments) return source;

  const indent = " ".repeat(Math.max(0, Math.min(10, indentation)));
  const lines: string[] = [];
  for (let index = 0; index < segments.length; ) {
    const segment = segments[index];
    lines.push(
      indent.repeat(segment.depth) + source.slice(segment.start, segment.end),
    );
    index = segment.resumeAt ?? index + 1;
  }

  return source.slice(0, start) + lines.join("\n");
}

function collectSegments(source: string): Segment[] | null {
  const segments: Segment[] = [];
  const openElements: OpenElement[] = [];

  for (const token of scanXmlTokens(source)) {
    if (!token) return null;
    const { text, start, end } = token;

    // A DTD can set xml:space without an attribute in the element source.
    if (text.startsWith("<!DOCTYPE") && /xml:space|%[^\s;]+;/.test(text)) {
      return null;
    }

    recordSegment(
      text,
      { start, end, depth: openElements.length },
      openElements,
      segments,
    );
  }

  return openElements.length ? null : segments;
}

function recordSegment(
  tokenText: string,
  segment: Segment,
  openElements: OpenElement[],
  segments: Segment[],
) {
  const parent = openElements[openElements.length - 1];
  if (!tokenText.startsWith("<") || tokenText.startsWith("<![CDATA[")) {
    if (parent && !XML_WHITESPACE.test(tokenText)) parent.preserve = true;
    return;
  }

  if (tokenText.startsWith("</") && parent) {
    openElements.pop();
    if (parent.preserve || !parent.hasMarkup) {
      parent.opening.end = segment.end;
      parent.opening.resumeAt = segments.length;
    } else {
      segments.push({ ...segment, depth: segment.depth - 1 });
    }
    return;
  }

  if (parent) parent.hasMarkup = true;
  segments.push(segment);
  if (/^<[^!?/]/.test(tokenText) && !tokenText.endsWith("/>")) {
    openElements.push({
      opening: segment,
      hasMarkup: false,
      preserve: preservesSpace(tokenText),
    });
  }
}

function preservesSpace(tag: string): boolean {
  const attributes = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (const [, name, doubleQuoted, singleQuoted] of tag.matchAll(attributes)) {
    if (name === "xml:space")
      return (doubleQuoted ?? singleQuoted) !== "default";
  }
  return false;
}
