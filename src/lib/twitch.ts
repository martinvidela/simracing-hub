// Cliente de Twitch SOLO para el servidor (Server Actions / Route Handlers).
// Nunca debe importarse desde un Client Component: usa TWITCH_CLIENT_SECRET.
import { z } from "zod";
import { isSafeHttpUrl } from "@/validators/post";

const TWITCH_TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const HELIX_BASE_URL = "https://api.twitch.tv/helix";
const REQUEST_TIMEOUT_MS = 4000;
const TOKEN_REFRESH_MARGIN_MS = 60_000;

const SLUG_REGEX = /^[a-zA-Z0-9_-]+$/;
const LOGIN_REGEX = /^[a-zA-Z0-9_]{3,25}$/;
const TWITCH_USER_ID_REGEX = /^[0-9]{1,20}$/;
const TWITCH_HOSTS = new Set(["twitch.tv", "www.twitch.tv", "m.twitch.tv"]);

// ---------------------------------------------------------------------------
// App Access Token (cache en memoria)
// ---------------------------------------------------------------------------

const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive(),
});

type CachedToken = {
  accessToken: string;
  expiresAt: number;
};

let cachedToken: CachedToken | null = null;
let inflightTokenRequest: Promise<string> | null = null;

function getCredentials(): { clientId: string; clientSecret: string } {
  const clientId = process.env.TWITCH_CLIENT_ID;
  const clientSecret = process.env.TWITCH_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("Faltan TWITCH_CLIENT_ID o TWITCH_CLIENT_SECRET.");
  }

  return { clientId, clientSecret };
}

async function requestNewToken(): Promise<string> {
  const { clientId, clientSecret } = getCredentials();

  const response = await fetch(TWITCH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "client_credentials",
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Twitch token request falló con status ${response.status}.`);
  }

  const parsed = tokenResponseSchema.parse(await response.json());

  cachedToken = {
    accessToken: parsed.access_token,
    expiresAt: Date.now() + parsed.expires_in * 1000,
  };

  return parsed.access_token;
}

async function getAppAccessToken(forceRefresh = false): Promise<string> {
  if (
    !forceRefresh &&
    cachedToken &&
    cachedToken.expiresAt - TOKEN_REFRESH_MARGIN_MS > Date.now()
  ) {
    return cachedToken.accessToken;
  }

  if (!inflightTokenRequest) {
    inflightTokenRequest = requestNewToken().finally(() => {
      inflightTokenRequest = null;
    });
  }

  return inflightTokenRequest;
}

async function helixFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const { clientId } = getCredentials();

  async function attempt(forceRefresh: boolean): Promise<Response> {
    const token = await getAppAccessToken(forceRefresh);
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    headers.set("Client-Id", clientId);

    return fetch(`${HELIX_BASE_URL}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  }

  const response = await attempt(false);

  if (response.status === 401) {
    // Token revocado o vencido antes de tiempo: renovar y reintentar una vez.
    cachedToken = null;
    return attempt(true);
  }

  return response;
}

// ---------------------------------------------------------------------------
// Clips
// ---------------------------------------------------------------------------

export function extractTwitchClipSlug(rawUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return null;
  }

  const hostname = url.hostname.toLowerCase();
  const segments = url.pathname.split("/").filter(Boolean);
  let slug: string | undefined;

  if (hostname === "clips.twitch.tv") {
    slug = segments[0];
  } else if (TWITCH_HOSTS.has(hostname)) {
    // /<canal>/clip/<slug>
    if (segments.length >= 3 && segments[1].toLowerCase() === "clip") {
      slug = segments[2];
    }
  }

  if (!slug || !SLUG_REGEX.test(slug)) {
    return null;
  }

  return slug;
}

const clipsResponseSchema = z.object({
  data: z.array(z.object({ thumbnail_url: z.string().optional() })),
});

// Fail-soft: cualquier error (red, timeout, clip inexistente) devuelve null.
export async function getTwitchClipThumbnail(
  slug: string,
): Promise<string | null> {
  if (!SLUG_REGEX.test(slug)) {
    return null;
  }

  try {
    const response = await helixFetch(
      `/clips?id=${encodeURIComponent(slug)}`,
    );

    if (!response.ok) {
      return null;
    }

    const parsed = clipsResponseSchema.safeParse(await response.json());
    if (!parsed.success) {
      return null;
    }

    const thumbnail = parsed.data.data[0]?.thumbnail_url;
    return isSafeHttpUrl(thumbnail) ? thumbnail : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Usuarios y streams
// Estas funciones LANZAN error si Helix falla (red, 5xx, credenciales) para que
// el llamador no confunda "Twitch caído" con "no encontrado / offline".
// ---------------------------------------------------------------------------

const usersResponseSchema = z.object({
  data: z.array(z.object({ id: z.string(), login: z.string() })),
});

export async function getTwitchUserByLogin(
  login: string,
): Promise<{ id: string; login: string } | null> {
  if (!LOGIN_REGEX.test(login)) {
    return null;
  }

  const response = await helixFetch(`/users?login=${encodeURIComponent(login)}`);

  if (!response.ok) {
    throw new Error(`Helix /users falló con status ${response.status}.`);
  }

  const parsed = usersResponseSchema.parse(await response.json());
  const user = parsed.data[0];

  return user ? { id: user.id, login: user.login } : null;
}

const streamsResponseSchema = z.object({
  data: z.array(
    z.object({
      title: z.string(),
      game_name: z.string(),
      type: z.string().optional(),
    }),
  ),
});

export async function getTwitchLiveStream(
  twitchUserId: string,
): Promise<{ title: string; gameName: string } | null> {
  if (!TWITCH_USER_ID_REGEX.test(twitchUserId)) {
    return null;
  }

  const response = await helixFetch(
    `/streams?user_id=${encodeURIComponent(twitchUserId)}`,
  );

  if (!response.ok) {
    throw new Error(`Helix /streams falló con status ${response.status}.`);
  }

  const parsed = streamsResponseSchema.parse(await response.json());
  const stream = parsed.data[0];

  return stream ? { title: stream.title, gameName: stream.game_name } : null;
}

// ---------------------------------------------------------------------------
// EventSub (webhooks)
// ---------------------------------------------------------------------------

const EVENTSUB_TYPES = ["stream.online", "stream.offline"] as const;

export type EnsureEventSubResult = {
  ok: boolean;
  skipped: boolean;
};

// Nunca lanza: devuelve { ok: false } ante errores para no romper el flujo.
export async function ensureTwitchEventSub(
  twitchUserId: string,
): Promise<EnsureEventSubResult> {
  const callback = process.env.TWITCH_WEBHOOK_CALLBACK_URL;
  const secret = process.env.TWITCH_WEBHOOK_SECRET;

  if (!callback || !callback.startsWith("https://") || !secret) {
    return { ok: false, skipped: true };
  }

  if (!TWITCH_USER_ID_REGEX.test(twitchUserId)) {
    return { ok: false, skipped: true };
  }

  try {
    const results = await Promise.all(
      EVENTSUB_TYPES.map(async (type) => {
        const response = await helixFetch("/eventsub/subscriptions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type,
            version: "1",
            condition: { broadcaster_user_id: twitchUserId },
            transport: { method: "webhook", callback, secret },
          }),
        });

        // 202 = creada, 409 = ya existe (éxito idempotente).
        return response.status === 202 || response.status === 409;
      }),
    );

    return { ok: results.every(Boolean), skipped: false };
  } catch (error) {
    console.error("Error registrando EventSub de Twitch:", error);
    return { ok: false, skipped: false };
  }
}
