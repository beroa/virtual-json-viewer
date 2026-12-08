import * as Json from "@/viewer/commons/Json";
import { withUtf8Declaration } from "@/viewer/commons/Xml";
import { Icon, IconButton } from "@/viewer/components";
import { CHORD_KEY, KeydownEvent, useGlobalKeydownEvent } from "@/viewer/hooks";
import { TranslationContext } from "@/viewer/localization";
import { SettingsContext } from "@/viewer/state";
import classNames from "classnames";
import { JSX, useCallback, useContext } from "react";

export type SaveButtonProps = Props<{
  jsonLines: Json.Lines;
  xmlSource?: string;
}>;

export function SaveButton({
  jsonLines,
  xmlSource,
  className,
}: SaveButtonProps): JSX.Element {
  const t = useContext(TranslationContext);
  const { sortKeys, indentation } = useContext(SettingsContext);
  const save = useCallback(() => {
    if (xmlSource !== undefined) {
      download(withUtf8Declaration(xmlSource), ".xml", "application/xml");
    } else {
      download(
        Json.linesToString(jsonLines, { sortKeys, space: indentation }),
        jsonLines.length > 1 ? ".jsonl" : ".json",
        "text/plain",
      );
    }
  }, [jsonLines, sortKeys, indentation, xmlSource]);

  // register global shortcut
  const handleShortcut = useCallback(
    (e: KeydownEvent) => {
      if (e[CHORD_KEY] && e.key == "s") {
        e.preventDefault();
        save();
      }
    },
    [save],
  );
  useGlobalKeydownEvent(handleShortcut);

  return (
    <IconButton
      className={classNames(
        "fill-toolbar-foreground hover:bg-toolbar-focus",
        className,
      )}
      title={t.toolbar.save}
      icon={Icon.Save}
      onClick={save}
    />
  );
}

function download(text: string, extension: string, mimeType: string) {
  const filename = document.title || "document";
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(extension)
    ? filename
    : filename + extension;
  link.hidden = true;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
