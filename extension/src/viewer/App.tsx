import "@/global.css";
import { fetchCompareText } from "@/viewer/commons/CompareUrl";
import * as Diff from "@/viewer/commons/Diff";
import { fetchXmlText } from "@/viewer/commons/DocumentText";
import * as Json from "@/viewer/commons/Json";
import { rawTextBlocks } from "@/viewer/commons/RawText";
import * as Xml from "@/viewer/commons/Xml";
import classNames from "classnames";
import {
  Dispatch,
  JSX,
  SetStateAction,
  useCallback,
  useContext,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";
import { isActiveElementEditable } from "./commons/Dom";
import {
  Alert,
  DiffViewer,
  RawViewer,
  RawViewerProps,
  Toolbar,
  TreeViewer,
  TreeViewerProps,
  ViewerPlaceholder,
} from "./components";
import { MultiContextProvider } from "./components/MultiContextProvider";
import {
  CHORD_KEY,
  JQResult,
  KeydownEvent,
  useEffectAsync,
  useGlobalKeydownEvent,
  useJQ,
} from "./hooks";
import {
  Translation,
  TranslationContext,
  useLocalization,
} from "./localization";
import {
  ApplicationState,
  DispatchSettings,
  EmptyJQCommand,
  EmptySearchNavigation,
  SearchNavigation,
  Settings,
  SettingsContext,
  ViewerMode,
  resolveTextSizeClass,
  useApplicationState,
  useSettings,
  useTheme,
} from "./state";

// heuristic: https://media.tenor.com/6PFS7ABeJGEAAAAC/dr-evil-one-billion-dollars.gif
const LARGE_JSON_LENGTH = 1_000_000;
const EMPTY_DIFF_RESULT: Diff.DiffResult = {
  left: {},
  right: {},
  hasDiff: false,
};

export type AppProps = {
  sourceText: string;
  format?: "xml" | "json";
  sourceUrl?: string;
  onFragmentChange?: (fragment: string) => void;
  onReady?: () => void;
};

type ViewerProps = TreeViewerProps & RawViewerProps;

export function App({
  sourceText,
  format = Xml.looksLikeXml(sourceText) ? "xml" : "json",
  sourceUrl = window.location.href,
  onFragmentChange,
  onReady,
}: AppProps): JSX.Element {
  // Global settings
  const [theme] = useTheme();
  const [translation] = useLocalization();
  const [settings, updateSettings] = useSettings();

  const isLoaded = theme != null && translation != null && settings != null;

  return isLoaded ? (
    <LoadedApp
      sourceText={sourceText}
      format={format}
      sourceUrl={sourceUrl}
      onFragmentChange={onFragmentChange}
      settings={settings}
      updateSettings={updateSettings}
      translation={translation}
      onReady={onReady}
    />
  ) : (
    <div />
  );
}

type LoadedAppProps = Required<Pick<AppProps, "format" | "sourceUrl">> &
  AppProps & {
    settings: Settings;
    updateSettings: DispatchSettings;
    translation: Translation;
  };

type CompareLoadState = {
  status: "idle" | "loading" | "loaded" | "error";
  sourceText: string;
  error: Nullable<string>;
};

function LoadedApp({
  sourceText,
  format,
  sourceUrl,
  onFragmentChange,
  settings,
  updateSettings,
  translation,
  onReady,
}: LoadedAppProps): JSX.Element {
  const isXml = format === "xml";
  const [rawFormatted, setRawFormatted] = useState(true);
  const jsonResult = useMemo(
    () =>
      isXml
        ? Xml.tryParseLines(sourceText)
        : Json.tryParseLines(sourceText, { sortKeys: settings.sortKeys }),
    [isXml, sourceText, settings.sortKeys],
  );
  const isInputMultiline = isMultipleJsonLines(jsonResult);

  // Application state
  const state = useApplicationState(
    settings,
    isInputMultiline,
    sourceUrl,
    onFragmentChange,
  );

  // Apply jq filter
  const jqCommand =
    isXml || state.diffMode.value ? EmptyJQCommand : state.jqCommand.value;
  const [jqEnabled, jqResult, jqUnavailable] = useJQ(
    sourceText,
    jqCommand,
    settings,
  );
  const [jsonLines, error] = resolveJson(
    jsonResult,
    isXml ? undefined : jqResult,
  );

  const [compareRequestId, setCompareRequestId] = useState(0);
  const [compareLoadState, setCompareLoadState] = useState<CompareLoadState>({
    status: "idle",
    sourceText: "",
    error: null,
  });
  const [compareControlsVisible, setCompareControlsVisible] = useState(() =>
    Boolean(state.compareUrl.value || state.diffMode.value),
  );
  const [showParentKeys, setShowParentKeys] = useState(true);

  useEffectAsync(
    async (mutex) => {
      if (!state.diffMode.value || !state.compareUrl.value) {
        if (mutex.hasLock()) {
          setCompareLoadState({ status: "idle", sourceText: "", error: null });
        }
        return;
      }

      // A compare URL from a shared fragment is only a draft until the user
      // explicitly submits it.
      if (compareRequestId === 0) return;

      setCompareLoadState((current) => ({
        status: "loading",
        sourceText: current.sourceText,
        error: null,
      }));

      try {
        const compareText = await fetchCompareText(
          state.compareUrl.value,
          sourceUrl,
          isXml ? (url) => fetchCompareXml(url, sourceUrl) : fetchJsonText,
          () => mutex.hasLock(),
        );
        if (!mutex.hasLock()) return;

        setCompareLoadState({
          status: "loaded",
          sourceText: compareText,
          error: null,
        });
      } catch (e) {
        if (!mutex.hasLock()) return;
        setCompareLoadState({
          status: "error",
          sourceText: "",
          error: (e as Error).message,
        });
      }
    },
    [
      state.diffMode.value,
      state.compareUrl.value,
      compareRequestId,
      isXml,
      sourceUrl,
    ],
  );

  const compareJsonResult = useMemo(() => {
    if (compareLoadState.status !== "loaded") {
      return null;
    }

    return isXml
      ? Xml.tryParseLines(compareLoadState.sourceText)
      : Json.tryParseLines(compareLoadState.sourceText, {
          sortKeys: settings.sortKeys,
        });
  }, [compareLoadState, isXml, settings.sortKeys]);

  const compareJsonLines =
    compareJsonResult instanceof Error || compareJsonResult === null
      ? null
      : compareJsonResult;

  const compareError =
    compareLoadState.error ??
    (compareJsonResult instanceof Error ? compareJsonResult.message : null);

  const diffResult = useMemo(() => {
    if (
      !state.diffMode.value ||
      jsonLines === null ||
      compareJsonLines === null
    ) {
      return null;
    }

    if (state.viewerMode.value === ViewerMode.Raw) {
      return EMPTY_DIFF_RESULT;
    }

    return Diff.compareJsonLines(jsonLines, compareJsonLines);
  }, [
    state.diffMode.value,
    state.viewerMode.value,
    jsonLines,
    compareJsonLines,
  ]);

  const [leftSearchNavigation, setLeftSearchNavigation] = useState(
    EmptySearchNavigation,
  );
  const [rightSearchNavigation, setRightSearchNavigation] = useState(
    EmptySearchNavigation,
  );
  const [activePane, setActivePane] = useState<"left" | "right">("left");
  const [ignorePatternText, setIgnorePatternText] = useState("");

  const diffReady =
    state.diffMode.value &&
    jsonLines !== null &&
    compareJsonLines !== null &&
    diffResult !== null &&
    compareError === null;

  useEffect(() => {
    if (!diffReady) {
      return;
    }

    state.searchNavigation.setValue(
      activePane === "left" ? leftSearchNavigation : rightSearchNavigation,
    );
  }, [
    activePane,
    diffReady,
    leftSearchNavigation,
    rightSearchNavigation,
    state.searchNavigation,
  ]);

  // Build props for the viewer, with deferred transition for large JSON
  const viewerPropsParams = {
    state,
    jsonLines,
    isLargeJson: sourceText.length > LARGE_JSON_LENGTH,
    enableEnterNode:
      !isXml && !state.diffMode.value && jqEnabled && error === null,
    showParentKeys,
  };
  const viewerProps = useTransitionViewerProps(viewerPropsParams);

  useEffect(() => {
    if (jsonLines === null || viewerProps !== null) onReady?.();
  }, [jsonLines, viewerProps, onReady]);

  // Browser default's "select all" behavior is not meaningful in the viewer,
  // children components should handle their own selection (except for standard input elements)
  const disableSelectAll = useCallback((e: KeydownEvent) => {
    if (e[CHORD_KEY] && e.key === "a" && !isActiveElementEditable()) {
      e.preventDefault();
    }
  }, []);
  useGlobalKeydownEvent(disableSelectAll);

  // -- No hooks below -- //

  // Fatal error page
  if (jsonLines === null) {
    return (
      <div className="flex h-full flex-col font-mono">
        <Alert>{error?.message}</Alert>
        <div className="p-3 whitespace-pre">{sourceText}</div>
      </div>
    );
  }

  const toolbarProps = {
    jsonLines,
    xmlSource: isXml ? sourceText : undefined,
    sourceUrl,
    sortKeys: settings.sortKeys,
    setSortKeys: (sortKeys: boolean) => updateSettings({ sortKeys }),
    viewerModeState: state.viewerMode,
    rawFormatted,
    setRawFormatted,
    searchState: state.search,
    searchNavigation: diffReady
      ? activePane === "left"
        ? leftSearchNavigation
        : rightSearchNavigation
      : state.searchNavigation.value,
    jqCommandState:
      !isXml && !state.diffMode.value && jqEnabled
        ? state.jqCommand
        : undefined,
    jqUnavailable: !state.diffMode.value && jqUnavailable,
    compareState: {
      url: state.compareUrl.value,
      isDiffMode: state.diffMode.value,
      isAccurate: diffReady,
      isLoading: compareLoadState.status === "loading",
      error: compareError,
      activeViewerId: diffReady ? activePane : "main",
    },
    compareControlsVisible,
    setCompareControlsVisible,
    ignorePatternText,
    setIgnorePatternText,
    showParentKeys,
    setShowParentKeys,
    onCompare: (url: string) => {
      if (!url) return;
      state.compareUrl.setValue(url);
      setCompareControlsVisible(true);
      state.diffMode.setValue(true);
      state.viewerMode.setValue(ViewerMode.Raw);
      setCompareRequestId((id) => id + 1);
    },
    onClearCompare: () => {
      state.diffMode.setValue(false);
      state.compareUrl.setValue("");
      setCompareLoadState({ status: "idle", sourceText: "", error: null });
    },
  };

  const Viewer =
    state.viewerMode.value === ViewerMode.Tree ? TreeViewer : RawViewer;

  return (
    <MultiContextProvider
      contexts={[
        [TranslationContext, translation],
        [SettingsContext, settings],
      ]}
    >
      <div className="bg-viewer-background flex h-full min-h-[500px] min-w-[500px] flex-col overflow-hidden font-mono">
        <Toolbar {...toolbarProps} />

        {error && (
          <Alert>
            <JqErrorTitle error={error} />
            {error.message}
          </Alert>
        )}

        {viewerProps === null ? (
          <ViewerPlaceholder className="flex-auto" />
        ) : diffReady ? (
          <DiffModeView
            state={state}
            sourceText={sourceText}
            sourceUrl={sourceUrl}
            isXml={isXml}
            rawFormatted={rawFormatted}
            jsonLines={jsonLines}
            compareUrl={state.compareUrl.value}
            compareSourceText={compareLoadState.sourceText}
            compareJsonLines={compareJsonLines}
            diffResult={diffResult}
            leftSearchNavigation={setLeftSearchNavigation}
            rightSearchNavigation={setRightSearchNavigation}
            activePane={activePane}
            setActivePane={setActivePane}
            ignorePatternText={ignorePatternText}
            showParentKeys={showParentKeys}
          />
        ) : (
          <Viewer
            {...viewerProps}
            rawFormatted={rawFormatted}
            xmlSource={isXml ? sourceText : undefined}
            className={classNames(
              // min-h-0 prevents overflow when showing an error banner (https://stackoverflow.com/a/66689926)
              "text-viewer-foreground min-h-0 flex-auto pt-1.5 pl-1.5 selection:bg-amber-200 selection:text-black",
              resolveTextSizeClass(settings.textSize),
            )}
          />
        )}
      </div>
    </MultiContextProvider>
  );
}

type DiffModeViewProps = {
  state: ApplicationState;
  sourceText: string;
  sourceUrl: string;
  isXml: boolean;
  rawFormatted: boolean;
  jsonLines: Json.Lines;
  compareUrl: string;
  compareSourceText: string;
  compareJsonLines: Json.Lines;
  diffResult: Diff.DiffResult;
  leftSearchNavigation: Dispatch<SetStateAction<SearchNavigation>>;
  rightSearchNavigation: Dispatch<SetStateAction<SearchNavigation>>;
  activePane: "left" | "right";
  setActivePane: (pane: "left" | "right") => void;
  ignorePatternText: string;
  showParentKeys: boolean;
};

function DiffModeView({
  state,
  sourceText,
  sourceUrl,
  isXml,
  rawFormatted,
  jsonLines,
  compareUrl,
  compareSourceText,
  compareJsonLines,
  diffResult,
  leftSearchNavigation,
  rightSearchNavigation,
  activePane,
  setActivePane,
  ignorePatternText,
  showParentKeys,
}: DiffModeViewProps): JSX.Element {
  const { indentation, sortKeys, textSize } = useContext(SettingsContext);
  const isRawMode = state.viewerMode.value === ViewerMode.Raw;

  const rawDiff = useMemo(() => {
    if (!isRawMode) return { left: [], right: [] };

    const options = { formatted: rawFormatted, indentation, sortKeys };
    const left = rawTextBlocks(jsonLines, {
      ...options,
      xmlSource: isXml ? sourceText : undefined,
    });
    const right = rawTextBlocks(compareJsonLines, {
      ...options,
      xmlSource: isXml ? compareSourceText : undefined,
    });
    return Diff.compareRawLines(
      left.flatMap((block) => block.split("\n")),
      right.flatMap((block) => block.split("\n")),
    );
  }, [
    isRawMode,
    rawFormatted,
    indentation,
    sortKeys,
    isXml,
    sourceText,
    jsonLines,
    compareSourceText,
    compareJsonLines,
  ]);

  return (
    <DiffViewer
      className={resolveTextSizeClass(textSize)}
      viewerMode={state.viewerMode.value}
      search={state.search.value}
      searchStartingIndex={state.searchStartingIndex}
      isLargeJsonLeft={sourceText.length > LARGE_JSON_LENGTH}
      isLargeJsonRight={compareSourceText.length > LARGE_JSON_LENGTH}
      leftLabel={sourceUrl}
      isXml={isXml}
      rightLabel={compareUrl}
      leftJsonLines={jsonLines}
      rightJsonLines={compareJsonLines}
      leftDiffByPath={diffResult.left}
      rightDiffByPath={diffResult.right}
      leftRawLines={rawDiff.left}
      rightRawLines={rawDiff.right}
      ignorePatternText={ignorePatternText}
      showParentKeys={showParentKeys}
      setLeftSearchNavigation={leftSearchNavigation}
      setRightSearchNavigation={rightSearchNavigation}
      activePane={activePane}
      setActivePane={setActivePane}
    />
  );
}

type ViewerPropsParams = {
  state: ApplicationState;
  jsonLines: Nullable<Json.Lines>;
  isLargeJson: boolean;
  enableEnterNode: boolean;
  showParentKeys: boolean;
};

// Defer state transition in case of large JSON in order to show loading placeholder
function useTransitionViewerProps({
  state,
  jsonLines,
  isLargeJson,
  enableEnterNode,
  showParentKeys,
}: ViewerPropsParams): Nullable<ViewerProps> {
  const [nextProps, setNextProps] = useState<Nullable<ViewerProps>>(null);
  const deferredProps = useDeferredValue<Nullable<ViewerProps>>(nextProps);

  // Changes to these props will trigger a possibly expensive render of the viewer
  const transitionDeps = [
    // Transition between viewer modes
    state.viewerMode.value,
    // Viewer props
    jsonLines,
    state.search.value,
    isLargeJson,
    enableEnterNode,
    showParentKeys,
    // searchStartingIndex MUST not trigger re-render: changes are meaningful only if search-related props change
  ];

  const targetProps = useMemo(() => {
    if (jsonLines === null) {
      // nothing to show
      return null;
    }

    // Remember to add expensive props to transitionDeps
    return {
      jsonLines,
      search: state.search.value,
      setSearchNavigation: state.searchNavigation.setValue,
      searchStartingIndex: state.searchStartingIndex,
      isLargeJson,
      enableEnterNode,
      showParentKeys,
    };
  }, transitionDeps);

  useEffect(() => {
    const updateTask = setTimeout(() => setNextProps(targetProps), 1);
    return () => clearTimeout(updateTask);
  }, [setNextProps, targetProps]);

  // If the JSON is small, target props are applied immediately
  if (!isLargeJson) {
    return targetProps;
  }

  // The JSON is large, target props will be applied after a short delay
  const isTransition = deferredProps !== targetProps;
  return isTransition ? null : deferredProps;
}

function resolveJson(
  jsonResult: Result<Json.Lines>,
  jqResult: JQResult,
): [Nullable<Json.Lines>, Nullable<Error>] {
  if (jsonResult instanceof Error) {
    return [null, jsonResult];
  }

  if (jqResult === undefined) {
    return [jsonResult, null];
  }

  if (jqResult instanceof Error) {
    return [jsonResult, jqResult];
  }

  return [jqResult, null];
}

function isMultipleJsonLines(
  result: Json.Lines | Error | undefined | null,
): result is Json.Lines {
  return Array.isArray(result) && result.length > 1;
}

type JqErrorTitleProps = Props<{
  error: Error;
}>;

function JqErrorTitle(_props: JqErrorTitleProps): JSX.Element {
  const t = useContext(TranslationContext);
  return <div className={"font-bold"}>{t.toolbar.jq.genericError}</div>;
}

async function fetchJsonText(url: URL): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`GET ${url} - ${response.status} ${response.statusText}`);
  }
  return response.text();
}

function fetchCompareXml(url: URL, sourceUrl: string): Promise<string> {
  if (!["http:", "https:", "file:"].includes(url.protocol)) {
    throw new Error("Compare requires an HTTP, HTTPS, or file URL");
  }
  const sameOrigin =
    url.protocol !== "file:" && url.origin === new URL(sourceUrl).origin;
  return fetchXmlText(url, sameOrigin);
}
