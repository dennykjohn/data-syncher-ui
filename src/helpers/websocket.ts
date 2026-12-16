import { getAccessToken as getStoredAccessToken } from "@/lib/auth/token-cookies";

/** Normal closure — do not reconnect. */
export const WS_CLOSE_NORMAL = 1000;
/** Django Channels: JWT/DRF token missing or invalid. */
export const WS_CLOSE_UNAUTHENTICATED = 4401;
/** Django Channels: user lacks access to the scoped resource. */
export const WS_CLOSE_FORBIDDEN = 4403;

const WS_TERMINAL_CLOSE_CODES = new Set<number>([
  WS_CLOSE_NORMAL,
  WS_CLOSE_UNAUTHENTICATED,
  WS_CLOSE_FORBIDDEN,
]);

/** Reconnect only for transient network/server closes (not auth/tenant denials). */
export function shouldReconnectAfterWebSocketClose(
  closeEvent: CloseEvent,
): boolean {
  return !WS_TERMINAL_CLOSE_CODES.has(closeEvent.code);
}

export const getAccessToken = (): string | null => {
  return getStoredAccessToken();
};

export const getWebSocketUrl = (path: string): string | null => {
  if (!path) return null;

  const envWs =
    (import.meta.env.VITE_WS_ORIGIN as string | undefined) ||
    (import.meta.env.VITE_API_ORIGIN as string | undefined) ||
    (import.meta.env.VITE_WS_URL as string | undefined);

  let socketBaseUrl = "";

  if (envWs) {
    const u = new URL(
      envWs.replace(/^ws:/, "http:").replace(/^wss:/, "https:"),
    );
    u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
    socketBaseUrl = u.origin;
  } else if (
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1"
  ) {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    socketBaseUrl = `${protocol}//${window.location.host}`;
  } else {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    socketBaseUrl = `${protocol}//${window.location.host}`;
  }

  const token = getAccessToken();

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  if (!token) return null;

  const socketUrl = new URL(normalizedPath, `${socketBaseUrl}/`);
  socketUrl.searchParams.set("token", token);

  return socketUrl.toString();
};
