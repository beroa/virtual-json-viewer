import { App } from "@/viewer/App";
import { createRoot } from "react-dom/client";

function receiveXml(event: MessageEvent) {
  if (window.parent === window || event.source !== window.parent) return;
  const { sourceText, sourceUrl } = event.data ?? {};
  const [port] = event.ports;
  if (
    typeof sourceText !== "string" ||
    typeof sourceUrl !== "string" ||
    !port
  ) {
    return;
  }

  if (!URL.canParse(sourceUrl)) return;
  const url = new URL(sourceUrl);
  if (
    !["http:", "https:", "file:"].includes(url.protocol) ||
    url.origin !== event.origin
  ) {
    return;
  }

  window.removeEventListener("message", receiveXml);
  document.title = url.pathname.split("/").filter(Boolean).pop() || "document";
  createRoot(document.getElementById("viewer")!).render(
    <App
      sourceText={sourceText}
      sourceUrl={sourceUrl}
      format="xml"
      onFragmentChange={(fragment) => port.postMessage(fragment)}
    />,
  );
  // The parent can keep the frame while the viewer prepares large documents.
  port.postMessage(url.hash);
}

window.addEventListener("message", receiveXml);
