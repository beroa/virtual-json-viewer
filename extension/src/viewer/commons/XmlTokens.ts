const XML_TOKEN =
  /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE\b|<\/?[^!/?\s<>](?:[^<>"']|"[^"]*"|'[^']*')*>|[^<]+/gy;

type XmlToken = {
  text: string;
  start: number;
  end: number;
};

export function* scanXmlTokens(source: string): Generator<XmlToken | null> {
  const tokens = new RegExp(XML_TOKEN);
  if (source.startsWith("\uFEFF")) tokens.lastIndex = 1;

  while (tokens.lastIndex < source.length) {
    const match = tokens.exec(source);
    if (!match) {
      yield null;
      return;
    }

    const end =
      match[0] === "<!DOCTYPE"
        ? doctypeEnd(source, tokens.lastIndex)
        : tokens.lastIndex;
    if (end === null) {
      yield null;
      return;
    }

    tokens.lastIndex = end;
    yield { text: source.slice(match.index, end), start: match.index, end };
  }
}

function doctypeEnd(source: string, start: number): number | null {
  const boundaries = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|"[^"]*"|'[^']*'|\[|\]|>/g;
  boundaries.lastIndex = start;
  let inSubset = false;

  for (
    let match = boundaries.exec(source);
    match;
    match = boundaries.exec(source)
  ) {
    if (match[0] === "[") inSubset = true;
    if (match[0] === "]") inSubset = false;
    if (match[0] === ">" && !inSubset) return boundaries.lastIndex;
  }
  return null;
}
