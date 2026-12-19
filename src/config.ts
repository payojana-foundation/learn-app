/**
 * src/config.ts — app-wide configuration constants.
 *
 * All external base URLs are single config values, set at BUILD time from Vite
 * env vars (Cloudflare Builds → Variables, or .env.local in development). They
 * are NEVER derived from `location`, so the app behaves the same on the
 * workers.dev test address, on a subpath, and on the custom domain.
 *
 * Each base URL must NOT end with a slash.
 */

function trimBase(v: string | undefined): string {
  return (v ?? '').trim().replace(/\/+$/, '');
}

/**
 * The production R2 media host (docs/DEPLOY.md, tech.md). Committed here so a build
 * with the Cloudflare variable missing can never produce an empty base: an empty base
 * made every audio address relative to the app itself, which answers with the site's
 * fallback page, so the player could not play (11 Nov 2026).
 */
export const DEFAULT_MEDIA_BASE_URL = 'https://media.84000.digital' as const;

/** PURE: the media base - the build variable when set, else the committed default. */
export function resolveMediaBase(v: string | undefined): string {
  return trimBase(v) || DEFAULT_MEDIA_BASE_URL;
}

/**
 * R2 media host for course audio/video (`VITE_MEDIA_BASE_URL` overrides the committed
 * default), e.g. https://media.84000.digital. The only place this env var is read.
 */
export const MEDIA_BASE_URL: string = resolveMediaBase(import.meta.env.VITE_MEDIA_BASE_URL);

/**
 * The production Pitaka host. Committed here so a build with the Cloudflare variable
 * missing can never produce an empty base: the Pitaka link must not disappear (P-16).
 */
export const DEFAULT_PITAKA_BASE_URL = 'https://pitaka.84000.digital' as const;

/** PURE: the Pitaka base - the build variable when set, else the committed default. */
export function resolvePitakaBase(v: string | undefined): string {
  return trimBase(v) || DEFAULT_PITAKA_BASE_URL;
}

/**
 * The Pitaka app (`VITE_PITAKA_BASE_URL` overrides the committed default), e.g.
 * https://pitaka.84000.digital. Used by the Pitaka row in More and the hand-off link when a
 * search has no result here (P-16).
 */
export const PITAKA_BASE_URL: string = resolvePitakaBase(import.meta.env.VITE_PITAKA_BASE_URL);

/**
 * The Library app (`VITE_LIBRARY_BASE_URL`), e.g. https://library.84000.digital. Shown only
 * while `LIBRARY_PUBLIC` is true.
 */
export const LIBRARY_BASE_URL: string = trimBase(import.meta.env.VITE_LIBRARY_BASE_URL);

/**
 * Whether the Library app is public. `false` hides the Library row in More and the Library
 * hand-off link on a search with no result (P-16). A literal constant, not an env var: the
 * coordinator flips it in this file when Library opens.
 */
export const LIBRARY_PUBLIC: boolean = false;

/**
 * Launch placeholders the coordinator fills (R5, bulk-03). All live here, in
 * ONE place, so there is a single file to edit at launch. No values are
 * invented — the defaults are the "nothing yet" state.
 */

// "Start here" course ids now live in data/paths.json (path "start-here"),
// not here (bulk-05 P1). Empty or approved=false = the row is hidden (P-10).

/**
 * Feedback destination for the "Send feedback" row in More. EMPTY string = the
 * row is hidden (no link invented). The coordinator sets a mailto: or form URL.
 * (Unused since bulk-10 item 4: the row opens the in-app form below.)
 */
export const FEEDBACK_URL: string = '';

/**
 * bulk-10 item 4: the Operations web app (Apps Script, GET) that stores feedback, the same
 * endpoint as the Pitaka report form (vacana-app APP-25). Fixed constant from the
 * coordinator's prompt; `app=learn` tells this app's rows apart.
 */
export const FEEDBACK_ENDPOINT =
  'https://script.google.com/macros/s/AKfycbwp09n9FklQmorERgPSjkF2zJC67Xu9I5pUt8cKGPX_v5l-bV7cG6-uhwjKVhmuut5H/exec' as const;

/**
 * Whether offline listening (media download for offline play) is offered. v1 is
 * streaming only, so this is `false`. The coordinator flips it when offline
 * media ships. Keep as a literal `false` type so dead branches are caught.
 */
export const OFFLINE_ALLOWED: boolean = false;

/**
 * P-14 (bulk 10 P4): the ONLY outside player — a KillerPlayer playlist, on a partner class page,
 * after a tap. Learn builds the iframe address from the class's playlist UUID (strict uuid v4) and
 * loads the helper script once; the team's pasted embed HTML is never used. Fixed constants (not
 * env): public/_headers allows exactly this host in frame-src and script-src.
 */
export const KP_PLAYLIST_BASE = 'https://killerplayer.com/watch/video/playlist/' as const;
export const KP_HELPER_SRC = 'https://killerplayer.com/watch/embed.js' as const;

/** IndexedDB database name. Shared by all stores in this app. */
export const DB_NAME = 'learn-app' as const;

/** IndexedDB schema version. Increment when the schema changes. */
export const DB_VERSION = 3 as const;
