import Cookies from "js-cookie";

export const AUTH_COOKIE_DOMAIN = (
  import.meta.env.VITE_AUTH_COOKIE_DOMAIN as string | undefined
)?.trim();

const ACCESS_STORAGE_KEY = "access_token";
const REFRESH_COOKIE_KEY = "refresh_token";

function cookieOptions(): Cookies.CookieAttributes {
  const opts: Cookies.CookieAttributes = {
    sameSite: "Lax",
    secure:
      typeof window !== "undefined" && window.location.protocol === "https:",
  };
  if (AUTH_COOKIE_DOMAIN) {
    opts.domain = AUTH_COOKIE_DOMAIN;
  }
  return opts;
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  return localStorage.getItem(ACCESS_STORAGE_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  return (
    Cookies.get(REFRESH_COOKIE_KEY) ?? localStorage.getItem(REFRESH_COOKIE_KEY)
  );
}

export function setAuthTokens(
  accessToken: string,
  refreshToken?: string | null,
): void {
  if (typeof window === "undefined") {
    return;
  }
  localStorage.setItem(ACCESS_STORAGE_KEY, accessToken);
  if (refreshToken) {
    Cookies.set(REFRESH_COOKIE_KEY, refreshToken, cookieOptions());
    localStorage.setItem(REFRESH_COOKIE_KEY, refreshToken);
  }
}

export function clearAuthTokens(): void {
  if (typeof window === "undefined") {
    return;
  }
  localStorage.removeItem(ACCESS_STORAGE_KEY);
  localStorage.removeItem(REFRESH_COOKIE_KEY);
  Cookies.remove(REFRESH_COOKIE_KEY, cookieOptions());
}
