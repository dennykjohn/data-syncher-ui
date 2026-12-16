/**
 * Public API / Django origin for this SPA build.
 * Prefer VITE_* at build time; in the browser, same-origin when unset (never cross-project).
 */
export function resolveApiOrigin(): string {
  const raw =
    (import.meta.env.VITE_API_ORIGIN as string | undefined) ||
    (import.meta.env.VITE_API_BASE_URL as string | undefined);
  const trimmed = raw?.replace(/\/$/, "").trim();
  if (trimmed) {
    return trimmed.includes("://") ? trimmed : `https://${trimmed}`;
  }

  if (typeof window !== "undefined") {
    return window.location.origin.replace(/\/$/, "");
  }

  return "";
}
