/**
 * @deprecated Import from `@/lib/auth/token-store` for new code.
 * Re-exports preserve existing import paths during the Phase 4 storage migration.
 */
export {
  AUTH_COOKIE_DOMAIN,
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  setAuthTokens,
} from "./token-store";
