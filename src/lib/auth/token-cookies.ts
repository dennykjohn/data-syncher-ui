import Cookies from "js-cookie";

/** Set via VITE_AUTH_COOKIE_DOMAIN at build (batch: gcp.datasyncher.com). Omit for host-only cookies. */
const configuredAuthDomain = (
  import.meta.env.VITE_AUTH_COOKIE_DOMAIN as string | undefined
)?.trim();

const scopedCookieDomain =
  configuredAuthDomain &&
  typeof window !== "undefined" &&
  (window.location.hostname === configuredAuthDomain ||
    window.location.hostname.endsWith(`.${configuredAuthDomain}`))
    ? configuredAuthDomain
    : undefined;

const TOKEN_COOKIE_OPTIONS = {
  expires: 7,
  secure:
    typeof window !== "undefined" && window.location.protocol === "https:",
  sameSite: "strict" as const,
  ...(scopedCookieDomain ? { domain: scopedCookieDomain } : {}),
};

/** Remove both host-only and domain-scoped cookie variants. */
const removeTokenCookies = () => {
  Cookies.remove("access_token");
  Cookies.remove("refresh_token");
  if (scopedCookieDomain) {
    Cookies.remove("access_token", { domain: scopedCookieDomain });
    Cookies.remove("refresh_token", { domain: scopedCookieDomain });
  }
};

export const getAccessToken = (): string | null =>
  localStorage.getItem("access_token") ?? Cookies.get("access_token") ?? null;

export const getRefreshToken = (): string | null =>
  localStorage.getItem("refresh_token") ?? Cookies.get("refresh_token") ?? null;

export const setAuthTokens = (accessToken: string, refreshToken: string) => {
  removeTokenCookies();
  Cookies.set("access_token", accessToken, TOKEN_COOKIE_OPTIONS);
  Cookies.set("refresh_token", refreshToken, TOKEN_COOKIE_OPTIONS);
  localStorage.setItem("access_token", accessToken);
  localStorage.setItem("refresh_token", refreshToken);
};

export const clearAuthTokens = () => {
  removeTokenCookies();
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
};
