import { ServerResponse } from "@/types/response";
import { ErrorCode } from "@/enums/error-code";

type QueryValue = string | number | boolean | null | undefined;

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Query parameters; null and undefined are skipped. */
  query?: Record<string, QueryValue>;
  /** Sent as JSON. */
  body?: unknown;
}

// Address of the API with its version, without the slash at the end
const API_URL = import.meta.env.VITE_APP_API.replace(/\/+$/, "");

/**
 * Full URL of an API method on the server.
 * @param path Path after the API version, e.g. "/movies/1/check".
 * @param query Query parameters.
 */
export const apiUrl = (path: string, query?: RequestOptions["query"]): string => {
  const url = new URL(API_URL + path);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== null && value !== undefined) url.searchParams.set(key, String(value));
  }
  return url.toString();
};

/**
 * Sends a request to the background script, which adds the user's token and performs it.
 * @param url Full URL of the request.
 * @param options Request options (method, headers, body).
 */
const fetchBackground = <T>(url: string, options: RequestInit): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    chrome.runtime.sendMessage({ type: "fetchData", url, options }, (response) =>
      chrome.runtime.lastError ? reject(chrome.runtime.lastError) : resolve(response),
    );
  });

/**
 * The answer when the server could not be reached or answered with something other than its JSON.
 */
const notReceived = <T extends ServerResponse>(): T =>
  ({
    success: false,
    error: { code: ErrorCode.CLIENT_RESPONSE_NOT_RECEIVED, status: 0, message: null },
  }) as T;

/**
 * Request to the server API.
 *
 * Never throws: a network failure or an unreadable answer comes back as an unsuccessful response with the CLIENT_RESPONSE_NOT_RECEIVED code, so every failure is handled the same way, by `success` and `error.code`.
 *
 * @param path Path after the API version, e.g. "/movies/1/check".
 * @param options Method, query parameters and body.
 */
export const request = async <T extends ServerResponse = ServerResponse>(
  path: string,
  { method = "GET", query, body }: RequestOptions = {},
): Promise<T> => {
  try {
    const response = await fetchBackground<T>(apiUrl(path, query), {
      method,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    if (typeof response?.success === "boolean") return response;
    if (import.meta.env.DEV) console.error("Unexpected API response", path, response);
  } catch (e) {
    if (import.meta.env.DEV) console.error("API request failed", path, e);
  }
  return notReceived<T>();
};
