import { ViewerEventType, dispatch } from "@/viewer/commons/EventBus";
import { Icon, IconButton } from "@/viewer/components";
import {
  CHORD_KEY,
  KeydownEvent,
  isUpperCaseKeypress,
  useGlobalKeydownEvent,
} from "@/viewer/hooks";
import { TranslationContext } from "@/viewer/localization";
import classNames from "classnames";
import { JSX, useCallback, useContext } from "react";

export type OpenStateToggleProps = {
  rawFormat?: {
    enabled: boolean;
    setEnabled: (enabled: boolean) => void;
  };
};

export function OpenStateToggle({
  rawFormat,
}: OpenStateToggleProps): JSX.Element {
  const t = useContext(TranslationContext);

  const setRawFormatted = rawFormat?.setEnabled;
  const handleShortcut = useCallback(
    (e: KeydownEvent) => {
      if (!e[CHORD_KEY]) return;
      if (e.key === "e" && !e.shiftKey) {
        e.preventDefault();
        if (setRawFormatted) setRawFormatted(true);
        else expand();
      } else if (isUpperCaseKeypress(e, "E")) {
        e.preventDefault();
        if (setRawFormatted) setRawFormatted(false);
        else collapse();
      }
    },
    [setRawFormatted],
  );
  useGlobalKeydownEvent(handleShortcut);

  if (rawFormat) {
    return (
      <button
        type="button"
        className={classNames(
          "text-toolbar-foreground hover:bg-toolbar-focus h-7 cursor-pointer rounded-sm px-2 text-sm",
          { "bg-toolbar-focus": rawFormat.enabled },
        )}
        aria-pressed={rawFormat.enabled}
        onClick={() => rawFormat.setEnabled(!rawFormat.enabled)}
      >
        {t.toolbar.format}
      </button>
    );
  }

  return (
    <span className="h-7 w-14 px-px">
      <IconButton
        title={t.toolbar.expand}
        icon={Icon.ExpandAll}
        onClick={expand}
        className="fill-toolbar-foreground hover:bg-toolbar-focus w-1/2"
      />

      <IconButton
        title={t.toolbar.collapse}
        icon={Icon.CollapseAll}
        onClick={collapse}
        className="fill-toolbar-foreground hover:bg-toolbar-focus w-1/2"
      />
    </span>
  );
}

function expand() {
  dispatch(ViewerEventType.Expand);
}

function collapse() {
  dispatch(ViewerEventType.Collapse);
}
