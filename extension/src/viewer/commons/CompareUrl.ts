const SCHEME = /^[a-z][a-z\d+.-]*:/i;
const HOST_WITH_PORT = /^[^:/?#]+:\d+(?:[/?#]|$)/;
const RELATIVE_REFERENCE = /^(?:\.{1,2}(?:\/|$)|[/?#])/;

export async function fetchCompareText(
  input: string,
  sourceUrl: string,
  load: (url: URL) => Promise<string>,
  canRetry = () => true,
): Promise<string> {
  const address = input.trim();
  const hostWithPort = HOST_WITH_PORT.test(address);
  const absolute = SCHEME.test(address) && !hostWithPort;
  const relative =
    RELATIVE_REFERENCE.test(address) && !address.startsWith("//");
  if (absolute || relative) return load(new URL(address, sourceUrl));

  const target = address.startsWith("//") ? address.slice(2) : address;
  const https = new URL(`https://${target}`);
  try {
    return await load(https);
  } catch (httpsError) {
    if (!canRetry()) throw httpsError;
    // Construct from the input again so an explicitly entered port survives
    // the HTTPS URL's default-port normalization.
    const fallback = new URL(`http://${target}`);
    try {
      return await load(fallback);
    } catch (httpError) {
      throw new Error(
        `Could not load ${https.href} or ${fallback.href}. HTTPS: ${errorMessage(httpsError)}. HTTP: ${errorMessage(httpError)}.`,
        { cause: httpError },
      );
    }
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
