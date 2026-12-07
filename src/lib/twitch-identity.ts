import type { User } from "@supabase/supabase-js";
import { isSafeHttpUrl } from "@/validators/post";

const TWITCH_USER_ID_REGEX = /^[0-9]{1,20}$/;
const TWITCH_LOGIN_REGEX = /^[a-z0-9_]{3,25}$/;

export type TwitchIdentity = {
  twitchUserId: string | null;
  twitchUsername: string | null;
  avatarUrl: string | null;
};

function readString(
  source: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = source[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

// Lee los metadatos de Twitch del usuario de Supabase (sin tocar la red).
// Devuelve null si el usuario no tiene una identidad de Twitch.
export function getTwitchIdentity(user: User): TwitchIdentity | null {
  const identity = user.identities?.find(
    (candidate) => candidate.provider === "twitch",
  );

  const source: Record<string, unknown> | null =
    identity?.identity_data ??
    (user.app_metadata?.provider === "twitch" ? user.user_metadata : null);

  if (!source) {
    return null;
  }

  const rawId = readString(source, "provider_id") ?? readString(source, "sub");
  const rawLogin =
    readString(source, "preferred_username") ?? readString(source, "user_name");
  const rawAvatar = readString(source, "avatar_url") ?? readString(source, "picture");

  const login = rawLogin?.toLowerCase();

  return {
    twitchUserId: rawId && TWITCH_USER_ID_REGEX.test(rawId) ? rawId : null,
    twitchUsername: login && TWITCH_LOGIN_REGEX.test(login) ? login : null,
    avatarUrl: isSafeHttpUrl(rawAvatar) ? rawAvatar : null,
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
