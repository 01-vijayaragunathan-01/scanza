/** Auth constants (SCANZAA.md Part 2: access 15 min, refresh 7 days). */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

/**
 * A refresh token presented again within this window after it was rotated is treated as a
 * benign race (two tabs refreshing at once): answered without new cookies, no family revoke.
 * After the window, reuse revokes every session of that user.
 */
export const REFRESH_REUSE_GRACE_MS = 30_000;

export const BCRYPT_COST = 12;

export const ACCESS_COOKIE = 'scanzaa_at';
export const REFRESH_COOKIE = 'scanzaa_rt';
/** Refresh cookie is only sent to the auth routes. */
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

export const JWT_ISSUER = 'scanzaa-api';
export const JWT_AUDIENCE = 'scanzaa';
