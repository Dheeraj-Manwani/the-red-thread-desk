import { db } from "@/lib/db";
import { env } from "@/lib/env";

/**
 * YouTube Data API v3, called only when you press a button (Refresh, Send). Nothing here runs on a timer.
 *
 * Every call is counted against Google's daily quota in QuotaUsage before it's made, so the meter on the
 * YouTube screen is what this app used today. Google's day runs midnight to midnight Pacific time.
 */

const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/youtube/v3";
/** Read and reply to comments on your own channel. */
export const YOUTUBE_SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl";

/** Units per call (Google's quota table). Lists cost 1, posting a reply 50. */
export const UNITS = { list: 1, reply: 50 } as const;

export class YouTubeError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly reason?: string,
  ) {
    super(message);
  }
}

export function youtubeConfigured() {
  const e = env();
  return Boolean(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET);
}

export function redirectUri() {
  return `${env().APP_URL.replace(/\/$/, "")}/api/youtube/callback`;
}

// Quota ----------------------------------------------------------------------------------------

const PACIFIC = "America/Los_Angeles";

/** Google's quota day: the date in Pacific time, e.g. 2026-11-06. */
export function quotaDay(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: PACIFIC,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** When today's quota resets (next midnight Pacific). */
export function quotaResetsAt(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: PACIFIC,
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((p) => [p.type, Number(p.value)]),
  );
  const elapsed = ((parts.hour ?? 0) * 3600 + (parts.minute ?? 0) * 60 + (parts.second ?? 0)) * 1000;
  return new Date(now.getTime() - elapsed - now.getMilliseconds() + 86_400_000);
}

async function spend(units: number) {
  const day = quotaDay();
  await db.$executeRaw`
    INSERT INTO "QuotaUsage" ("day", "units", "updatedAt") VALUES (${day}, ${units}::int, now())
    ON CONFLICT ("day") DO UPDATE SET "units" = "QuotaUsage"."units" + ${units}::int, "updatedAt" = now()`;
}

export async function quotaToday() {
  const row = await db.quotaUsage.findUnique({ where: { day: quotaDay() } });
  const limit = env().YOUTUBE_DAILY_QUOTA;
  const used = row?.units ?? 0;
  return { used, limit, left: Math.max(0, limit - used), resetsAt: quotaResetsAt() };
}

// OAuth ----------------------------------------------------------------------------------------

/** Google's consent page. `prompt=consent` makes Google send a refresh token every time. */
export function authUrl(state: string) {
  const params = new URLSearchParams({
    client_id: env().GOOGLE_CLIENT_ID ?? "",
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: YOUTUBE_SCOPE,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `${AUTHORIZE_URL}?${params}`;
}

type TokenResponse = { access_token: string; expires_in: number; refresh_token?: string; scope?: string };

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const e = env();
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: e.GOOGLE_CLIENT_ID ?? "",
      client_secret: e.GOOGLE_CLIENT_SECRET ?? "",
      ...body,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as TokenResponse & { error?: string; error_description?: string };
  if (!res.ok) {
    throw new YouTubeError(
      `Google sign-in failed: ${json.error_description ?? json.error ?? res.status}`,
      res.status,
      json.error,
    );
  }
  return json;
}

export function exchangeCode(code: string) {
  return tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri() });
}

/** A working access token for the connected channel, renewed from the refresh token when it's near expiry. */
async function accessToken(force = false) {
  const account = await db.account.findUnique({ where: { channel: "YOUTUBE" } });
  if (!account?.refreshToken)
    throw new YouTubeError("YouTube isn't connected. Press Connect YouTube first.", 401, "not_connected");
  if (
    !force &&
    account.accessToken &&
    account.tokenExpiresAt &&
    account.tokenExpiresAt.getTime() > Date.now() + 60_000
  ) {
    return account.accessToken;
  }
  try {
    const token = await tokenRequest({ refresh_token: account.refreshToken, grant_type: "refresh_token" });
    await db.account.update({
      where: { channel: "YOUTUBE" },
      data: { accessToken: token.access_token, tokenExpiresAt: new Date(Date.now() + token.expires_in * 1000) },
    });
    return token.access_token;
  } catch (error) {
    if (error instanceof YouTubeError && error.reason === "invalid_grant") {
      throw new YouTubeError(
        "Google no longer accepts the saved sign-in (access was removed, or the app is still in Testing mode, where sign-ins expire after 7 days). Press Connect YouTube again.",
        401,
        "invalid_grant",
      );
    }
    throw error;
  }
}

// API calls ------------------------------------------------------------------------------------

type ApiError = { error?: { code?: number; message?: string; errors?: { reason?: string }[] } };

async function call<T>(
  path: string,
  {
    params = {},
    method = "GET",
    body,
    units,
    token,
  }: { params?: Record<string, string>; method?: string; body?: unknown; units: number; token?: string },
): Promise<T> {
  await spend(units);
  const url = `${API}/${path}?${new URLSearchParams(params)}`;
  const send = async (bearer: string) =>
    fetch(url, {
      method,
      headers: { authorization: `Bearer ${bearer}`, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  let res = await send(token ?? (await accessToken()));
  // An access token can be revoked early: renew once and retry (same request, no extra units counted).
  if (res.status === 401 && !token) res = await send(await accessToken(true));
  const json = (await res.json().catch(() => ({}))) as T & ApiError;
  if (!res.ok) {
    const reason = json.error?.errors?.[0]?.reason;
    const hint =
      reason === "quotaExceeded" ? " Today's YouTube quota is used up; it resets at midnight Pacific time." : "";
    throw new YouTubeError(`YouTube: ${json.error?.message ?? res.statusText}${hint}`, res.status, reason);
  }
  return json;
}

export type YtChannel = {
  id: string;
  snippet: { title: string; customUrl?: string; thumbnails?: { default?: { url: string } } };
};

/** The channel the token belongs to. Pass the fresh token right after sign-in. */
export async function myChannel(token?: string) {
  const res = await call<{ items?: YtChannel[] }>("channels", {
    params: { part: "snippet", mine: "true" },
    units: UNITS.list,
    token,
  });
  const channel = res.items?.[0];
  if (!channel) throw new YouTubeError("This Google account has no YouTube channel.", 404, "no_channel");
  return channel;
}

export type YtPlaylistItem = {
  snippet: {
    title: string;
    publishedAt: string;
    thumbnails?: Record<string, { url: string }>;
    resourceId: { videoId: string };
  };
};

/**
 * Latest uploads (newest first). The uploads playlist of channel UCxxxx is UUxxxx (YouTube's convention),
 * which saves a channels.list call on every refresh.
 */
export async function latestUploads(channelId: string, max = 50) {
  const playlistId = channelId.startsWith("UC") ? `UU${channelId.slice(2)}` : channelId;
  const res = await call<{ items?: YtPlaylistItem[] }>("playlistItems", {
    params: { part: "snippet", playlistId, maxResults: String(Math.min(max, 50)) },
    units: UNITS.list,
  });
  return res.items ?? [];
}

export type YtVideo = { id: string; contentDetails?: { duration?: string } };

/** Durations for up to 50 videos, to tell Shorts (3 minutes or less) from long videos. */
export async function videoDetails(ids: string[]) {
  if (ids.length === 0) return [];
  const res = await call<{ items?: YtVideo[] }>("videos", {
    params: { part: "contentDetails", id: ids.slice(0, 50).join(",") },
    units: UNITS.list,
  });
  return res.items ?? [];
}

/** ISO 8601 duration (PT1M5S) in seconds. */
export function durationSeconds(iso: string | undefined) {
  const m = iso?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return null;
  const [, d, h, min, s] = m.map((v) => Number(v ?? 0));
  return d * 86400 + h * 3600 + min * 60 + s;
}

export type YtThread = {
  id: string;
  snippet: {
    videoId?: string;
    topLevelComment: {
      id: string;
      snippet: {
        textOriginal?: string;
        textDisplay?: string;
        authorDisplayName?: string;
        authorChannelId?: { value: string };
        publishedAt: string;
      };
    };
  };
};

type ThreadPage = { items?: YtThread[]; nextPageToken?: string };

/** Newest comment threads on any of your videos (100 per page, 1 unit per page). */
export function channelThreads(channelId: string, pageToken?: string) {
  return call<ThreadPage>("commentThreads", {
    params: {
      part: "snippet",
      allThreadsRelatedToChannelId: channelId,
      order: "time",
      maxResults: "100",
      textFormat: "plainText",
      ...(pageToken ? { pageToken } : {}),
    },
    units: UNITS.list,
  });
}

/** Newest comment threads on one video (fallback when the channel-wide list isn't available). */
export function videoThreads(videoId: string, pageToken?: string) {
  return call<ThreadPage>("commentThreads", {
    params: {
      part: "snippet",
      videoId,
      order: "time",
      maxResults: "100",
      textFormat: "plainText",
      ...(pageToken ? { pageToken } : {}),
    },
    units: UNITS.list,
  });
}

/** Posts a reply under a top-level comment. 50 units. Returns the reply's ID. */
export async function replyToComment(parentId: string, text: string) {
  const res = await call<{ id: string }>("comments", {
    method: "POST",
    params: { part: "snippet" },
    body: { snippet: { parentId, textOriginal: text } },
    units: UNITS.reply,
  });
  return res.id;
}
