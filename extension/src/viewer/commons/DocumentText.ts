export function fetchXmlText(
  url: URL,
  withCredentials = false,
): Promise<string> {
  // XHR uses the HTTP charset and XML encoding declaration when decoding.
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("GET", url.href);
    if (url.protocol === "blob:") request.overrideMimeType("application/xml");
    request.timeout = 30_000;
    request.withCredentials = withCredentials;
    request.onload = () => {
      const successful = request.status >= 200 && request.status < 300;
      const localFile = request.status === 0 && url.protocol === "file:";
      if (successful || localFile) {
        resolve(request.responseText);
      } else {
        reject(
          new Error(
            `GET ${url.href} - ${request.status} ${request.statusText}`,
          ),
        );
      }
    };
    const fail = () => reject(new Error(`Unable to load ${url.href}`));
    request.onerror = fail;
    request.ontimeout = fail;
    request.send();
  });
}
