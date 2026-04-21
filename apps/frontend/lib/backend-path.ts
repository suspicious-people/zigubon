const FRONTEND_API_PREFIX = "/api";

function normalizePrefix(prefix: string) {
  if (!prefix) return "";
  let value = prefix.trim();
  if (!value) return "";
  if (!value.startsWith("/")) value = `/${value}`;
  if (value !== "/" && value.endsWith("/")) value = value.slice(0, -1);
  return value === "/" ? "" : value;
}

function normalizePath(path: string) {
  if (!path) return "/";
  return path.startsWith("/") ? path : `/${path}`;
}

export function mapFrontendApiPathToBackend(path: string, backendApiPrefix: string) {
  const normalizedPath = normalizePath(path);
  const normalizedBackendPrefix = normalizePrefix(backendApiPrefix);

  if (
    normalizedPath === FRONTEND_API_PREFIX ||
    normalizedPath.startsWith(`${FRONTEND_API_PREFIX}/`)
  ) {
    const suffix = normalizedPath.slice(FRONTEND_API_PREFIX.length);
    if (!suffix) return normalizedBackendPrefix || "/";
    return `${normalizedBackendPrefix}${suffix}`;
  }

  return normalizedPath;
}
