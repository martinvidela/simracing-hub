import type { User } from "@supabase/supabase-js";
import { isSafeHttpUrl } from "@/validators/post";

const TWITCH_USER_ID_REGEX = /^[0-9]{1,20}$/;
const TWITCH_LOGIN_REGEX = /^[a-z0-9_]{3,25}$/;
const LOGIN_METADATA_KEYS = [
  "preferred_username",
  "user_name",
  "slug",
  "nickname",
] as const;
const ID_METADATA_KEYS = ["provider_id", "sub"] as const;
const AVATAR_METADATA_KEYS = ["avatar_url", "picture"] as const;

export type TwitchIdentity = {
  twitchUserId: string | null;
  twitchUsername: string | null;
  avatarUrl: string | null;
};

function readString(
  source: Record<string, unknown> | null | undefined,
  key: string,
): string | undefined {
  if (!source) {
    return undefined;
  }

  const value = source[key];
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function findMatchingValue(
  sources: ReadonlyArray<Record<string, unknown> | null | undefined>,
  keys: ReadonlyArray<string>,
  transform: (raw: string) => string | null,
): string | null {
  for (const source of sources) {
    for (const key of keys) {
      const raw = readString(source, key);
      if (!raw) {
        continue;
      }

      const matched = transform(raw);
      if (matched) {
        return matched;
      }
    }
  }

  return null;
}

export function hasTwitchAuthProvider(user: User): boolean {
  if (user.identities?.some((candidate) => candidate.provider === "twitch")) {
    return true;
  }

  const appMetadata = user.app_metadata;
  if (appMetadata?.provider === "twitch") {
    return true;
  }

  const providers = appMetadata?.providers;
  return Array.isArray(providers) && providers.includes("twitch");
}

// Lee los metadatos de Twitch del usuario de Supabase (sin tocar la red).
// Devuelve null si el usuario no tiene una identidad de Twitch.
export function getTwitchIdentity(user: User): TwitchIdentity | null {
  const identity = user.identities?.find(
    (candidate) => candidate.provider === "twitch",
  );

  if (!hasTwitchAuthProvider(user)) {
    return null;
  }

  const sources: ReadonlyArray<Record<string, unknown> | null | undefined> = [
    identity?.identity_data,
    user.user_metadata,
  ];

  const twitchUserId =
    findMatchingValue(sources, ID_METADATA_KEYS, (raw) =>
      TWITCH_USER_ID_REGEX.test(raw) ? raw : null,
    ) ??
    (typeof identity?.id === "string" && TWITCH_USER_ID_REGEX.test(identity.id)
      ? identity.id
      : null);

  const twitchUsername = findMatchingValue(sources, LOGIN_METADATA_KEYS, (raw) => {
    const normalized = raw.toLowerCase();
    return TWITCH_LOGIN_REGEX.test(normalized) ? normalized : null;
  });

  const avatarUrl = findMatchingValue(sources, AVATAR_METADATA_KEYS, (raw) =>
    isSafeHttpUrl(raw) ? raw : null,
  );

  return {
    twitchUserId,
    twitchUsername,
    avatarUrl,
  };
}

// Limpia un handle para usarlo como username: [a-z0-9_], 3 a 20 caracteres.
export function cleanHandle(raw: string): string | null {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 20);

  return cleaned.length >= 3 ? cleaned : null;
}
