import { fetchXmlText } from "@/viewer/commons/DocumentText";
import { documentLoaded } from "./DomEvents";

const HTML_NAMESPACE = "http://www.w3.org/1999/xhtml";

export async function loadXmlViewer(): Promise<void> {
  const sourceUrl = window.location.href;
  const sourceText = await fetchXmlText(new URL(sourceUrl));
  await documentLoaded();

  const originalRoot = document.documentElement;
  const host = document.createElementNS(HTML_NAMESPACE, "html");
  const body = document.createElementNS(HTML_NAMESPACE, "body");
  const iframe = document.createElementNS(
    HTML_NAMESPACE,
    "iframe",
  ) as HTMLIFrameElement;
  iframe.title = "XML viewer";
  iframe.style.position = "fixed";
  iframe.style.inset = "0";
  iframe.style.width = "100%";
  iframe.style.height = "100%";
  iframe.style.border = "0";
  body.append(iframe);
  host.append(body);

  const viewerUrl = new URL(chrome.runtime.getURL("pages/xml.html"));
  iframe.src = viewerUrl.href;

  const channel = new MessageChannel();
  const timeout = window.setTimeout(() => {
    channel.port1.close();
    host.replaceWith(originalRoot);
    console.warn("Virtual Json Viewer could not open the XML viewer frame");
  }, 10_000);

  let awaitingViewer = true;
  channel.port1.onmessage = ({ data: fragment }) => {
    if (typeof fragment !== "string") return;
    if (awaitingViewer) {
      awaitingViewer = false;
      window.clearTimeout(timeout);
      iframe.focus();
    }
    const url = new URL(window.location.href);
    url.hash = fragment;
    if (url.href !== window.location.href)
      window.history.replaceState(null, "", url);
  };

  iframe.addEventListener(
    "load",
    () => {
      // URL.origin is not consistent for extension schemes across browsers.
      const viewerOrigin = `${viewerUrl.protocol}//${viewerUrl.host}`;
      iframe.contentWindow?.postMessage(
        { sourceText, sourceUrl },
        viewerOrigin,
        [channel.port2],
      );
    },
    { once: true },
  );
  originalRoot.replaceWith(host);
}
