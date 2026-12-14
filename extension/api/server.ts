export interface ServerFetchOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  headers?: Record<string, string>;
  body?: BodyInit | null;
  accessToken?: string | null;
}

export interface ServerFetchResult {
  status: number;
  data: any;
}

/**
 * Sends the request. 
 * @param url Full URL of the request.
 * @param options Method, headers, body and the access token.
 */
export const fetchServer = async (
  url: string,
  { method = "GET", headers, body, accessToken }: ServerFetchOptions = {},
): Promise<ServerFetchResult> => {
  try {
    const response = await fetch(url, {
      method,
      body,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "Extension-Id": chrome.runtime.id,
        ...headers,
        "Extension-Version": chrome.runtime.getManifest().version,
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
    });
    return { status: response.status, data: await response.json().catch(() => null) };
  } catch {
    return { status: 0, data: null };
  }
};
