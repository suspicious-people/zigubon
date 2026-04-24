import { AI_BASE_URL, API_BASE_URL, BFF_BASE_PATH } from "@/lib/constants";
import { mapFrontendApiPathToBackend } from "@/lib/backend-path";

type QueryValue = string | number | boolean | null | undefined;
type Query = Record<string, QueryValue>;

type RequestOptions = RequestInit & {
  query?: Query;
};

const BACKEND_API_PREFIX = process.env.NEXT_PUBLIC_BACKEND_API_PREFIX ?? "/api";

function withQuery(url: string, query?: Query) {
  if (!query) return url;

  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value === null || value === undefined) return;
    params.set(key, String(value));
  });

  const queryString = params.toString();
  return queryString ? `${url}?${queryString}` : url;
}

async function requestJson<T>(
  url: string,
  options: RequestOptions = {},
): Promise<T> {
  const { query, headers, ...rest } = options;
  const response = await fetch(withQuery(url, query), {
    ...rest,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Request failed: ${response.status}`);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function requestBackend<T>(path: string, options?: RequestOptions) {
  const backendPath = mapFrontendApiPathToBackend(path, BACKEND_API_PREFIX);
  return requestJson<T>(`${API_BASE_URL}${backendPath}`, {
    credentials: "include",
    ...options,
  });
}

export function requestAiService<T>(path: string, options?: RequestOptions) {
  return requestJson<T>(`${AI_BASE_URL}${path}`, options);
}

export function requestBff<T>(path: string, options?: RequestOptions) {
  return requestJson<T>(`${BFF_BASE_PATH}${path}`, options);
}
