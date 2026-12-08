import { formatXml } from "./FormatXml";
import * as Json from "./Json";
import { splitLines } from "./Xml";

type RawTextOptions = {
  formatted: boolean;
  indentation: number;
  sortKeys: boolean;
  xmlSource?: string;
};

export function rawTextBlocks(
  jsonLines: Json.Lines,
  { formatted, indentation, sortKeys, xmlSource }: RawTextOptions,
): string[] {
  if (xmlSource !== undefined) {
    return splitLines(
      formatted ? formatXml(xmlSource, indentation) : xmlSource,
    );
  }

  const space = formatted ? indentation : undefined;
  return jsonLines.map((line) => Json.toString(line, { sortKeys, space }));
}
