import { scanXmlTokens } from "@/viewer/commons/XmlTokens";
import { SYNTAX_TYPE, type SyntaxMatch } from "./JsonSyntax";

type SourceLine = {
  text: string;
  placeholder?: boolean;
};

export function matchXmlLines(lines: readonly SourceLine[]): SyntaxMatch[][] {
  // Diff placeholders are alignment rows and must never enter the XML source.
  const source = lines
    .filter((line) => !line.placeholder)
    .map(({ text }) => text)
    .join("\n");
  const matches = matchXmlSyntax(source);
  let offset = 0;
  let matchIndex = 0;

  return lines.map(({ text, placeholder }) => {
    if (placeholder) return [];

    const end = offset + text.length;
    const lineMatches: SyntaxMatch[] = [];
    while (matchIndex < matches.length && matches[matchIndex].start < end) {
      const match = matches[matchIndex];
      if (text.length && match.end > offset) {
        lineMatches.push({
          ...match,
          start: Math.max(0, match.start - offset),
          end: Math.min(text.length, match.end - offset),
        });
      }
      if (match.end > end) break;
      matchIndex++;
    }

    offset = end + 1;
    return lineMatches;
  });
}

function matchXmlSyntax(source: string): SyntaxMatch[] {
  const matches: SyntaxMatch[] = [];
  for (const token of scanXmlTokens(source)) {
    if (!token) break;
    const { text, start, end } = token;

    if (text.startsWith("<!--")) {
      matches.push(syntax(start, end, "text-viewer-foreground/60"));
    } else if (text.startsWith("<![CDATA[")) {
      matches.push(syntax(start, end, "text-json-string"));
    } else if (text.startsWith("<!") || text.startsWith("<?")) {
      matches.push(syntax(start, end, "text-json-value"));
    } else if (text.startsWith("<")) {
      for (const match of matchTag(text, start)) matches.push(match);
    } else {
      for (const entity of text.matchAll(/&[^;\s<&]+;/g)) {
        const entityStart = start + entity.index;
        matches.push(
          syntax(
            entityStart,
            entityStart + entity[0].length,
            "text-json-value",
          ),
        );
      }
    }
  }
  return matches;
}

function* matchTag(tag: string, offset: number): Generator<SyntaxMatch> {
  const opening = /^<\/?[^\s/>]+/.exec(tag)![0];
  yield syntax(offset, offset + opening.length, "text-json-key");
  const attributes = /([^\s=]+)\s*=\s*("[^"]*"|'[^']*')/g;
  attributes.lastIndex = opening.length;
  for (const attribute of tag.matchAll(attributes)) {
    const [, name, quotedValue] = attribute;
    const start = offset + attribute.index;
    const end = start + attribute[0].length;
    yield syntax(start, start + name.length, "text-json-value");
    yield syntax(end - quotedValue.length, end, "text-json-string");
  }

  const closingLength = tag.endsWith("/>") ? 2 : 1;
  const end = offset + tag.length;
  yield syntax(end - closingLength, end, "text-json-key");
}

function syntax(start: number, end: number, className: string): SyntaxMatch {
  return {
    id: `syntax-${start}`,
    type: SYNTAX_TYPE,
    start,
    end,
    metadata: { className },
  };
}
