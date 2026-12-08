import Image from "next/image";
import { connection } from "next/server";
import { getLiveStreams } from "@/lib/queries/streams";
import { isSafeHttpUrl } from "@/validators/post";

const TWITCH_USERNAME_REGEX = /^[a-zA-Z0-9_]{3,25}$/;

function isValidTwitchUsername(username: string | null): username is string {
  return username !== null && TWITCH_USERNAME_REGEX.test(username);
}

export async function LiveRadarStrip() {
  await connection();

  const liveStreams = await getLiveStreams();
  const visibleStreams = liveStreams.filter((stream) =>
    isValidTwitchUsername(stream.user.twitchUsername),
  );

  if (visibleStreams.length === 0) {
    return null;
  }

  return (
    <div
      aria-label="Canales en vivo en Twitch"
      className="mb-2.5 flex min-w-0 items-center gap-2 overflow-x-auto border-b border-line pb-2.5 sm:mb-3 sm:pb-3"
    >
      {visibleStreams.map((stream) => {
        const twitchUsername = stream.user.twitchUsername!;
        const safeAvatarUrl = isSafeHttpUrl(stream.user.avatarUrl)
          ? stream.user.avatarUrl
          : null;
        const initial = stream.user.username.slice(0, 2).toUpperCase();
        const gameName = stream.gameName?.trim() || null;

        return (
          <a
            key={stream.id}
            href={`https://twitch.tv/${twitchUsername}`}
            target="_blank"
            rel="noopener noreferrer"
            title={stream.streamTitle ?? `Ver a @${stream.user.username} en Twitch`}
            className="inline-flex min-h-[38px] max-w-[240px] shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-xs whitespace-nowrap transition-[transform,opacity,border-color,background-color] duration-150 hover:border-accent hover:bg-surface-2 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:max-w-[260px] sm:gap-2 sm:px-3 sm:py-1.5"
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full bg-red-500"
            />
            {safeAvatarUrl ? (
              <Image
                src={safeAvatarUrl}
                alt=""
                width={20}
                height={20}
                unoptimized
                className="h-5 w-5 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[9px] font-bold text-fg"
              >
                {initial}
              </span>
            )}
            <span className="truncate font-medium text-fg">
              @{stream.user.username}
            </span>
            {gameName && (
              <span className="truncate text-muted">· {gameName}</span>
            )}
          </a>
        );
      })}
    </div>
  );
}
