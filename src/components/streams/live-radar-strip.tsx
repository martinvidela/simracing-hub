import Image from "next/image";
import { connection } from "next/server";
import { getLiveStreams } from "@/lib/queries/streams";
import { formatStreamSource } from "@/lib/stream-source";

const TWITCH_USERNAME_REGEX = /^[a-zA-Z0-9_]{3,25}$/;

function isValidTwitchUsername(username: string | null): username is string {
  return username !== null && TWITCH_USERNAME_REGEX.test(username);
}

function getSafeAvatarUrl(avatarUrl: string | null): string | null {
  if (!avatarUrl) {
    return null;
  }
  try {
    const parsed = new URL(avatarUrl);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export async function LiveRadarStrip() {
  await connection();

  const liveStreams = await getLiveStreams();

  return (
    <section
      aria-label="Radar En Vivo"
      className="w-full max-w-4xl rounded-2xl border border-[#7B2FFF]/40 bg-[#2A0F4F]/60 p-4 shadow-[0_0_50px_-15px_rgba(123,47,255,0.45)] backdrop-blur-md sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#7B2FFF]/30 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            {liveStreams.length > 0 && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            )}
            <span
              className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                liveStreams.length > 0 ? "bg-emerald-400" : "bg-[#7B2FFF]"
              }`}
            />
          </span>
          <h2 className="font-mono text-xs font-semibold uppercase tracking-widest text-white">
            Radar // En Vivo
          </h2>
        </div>

        <span className="rounded-full border border-[#7B2FFF]/40 bg-black/70 px-3 py-0.5 font-mono text-[11px] text-white/80">
          {liveStreams.length}{" "}
          {liveStreams.length === 1 ? "piloto en pista" : "pilotos en pista"}
        </span>
      </div>

      {liveStreams.length === 0 ? (
        <p className="mt-3 font-mono text-xs text-white/65">
          Ningún piloto está transmitiendo en este momento. Activá tu radar
          cuando salgas a pista.
        </p>
      ) : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {liveStreams.map((stream) => {
            const safeAvatarUrl = getSafeAvatarUrl(stream.user.avatarUrl);
            const hasValidTwitch = isValidTwitchUsername(
              stream.user.twitchUsername,
            );
            const initial = stream.user.username.slice(0, 2).toUpperCase();

            return (
              <li
                key={stream.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[#7B2FFF]/35 bg-black/75 p-4 transition hover:border-[#7B2FFF]"
              >
                <div className="flex items-start gap-3">
                  {safeAvatarUrl ? (
                    <Image
                      src={safeAvatarUrl}
                      alt={stream.user.username}
                      width={36}
                      height={36}
                      unoptimized
                      className="h-9 w-9 shrink-0 rounded-full border border-[#7B2FFF]/60 object-cover"
                    />
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#7B2FFF]/60 bg-[#2A0F4F] font-mono text-xs font-bold text-white">
                      {initial}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-white">
                        @{stream.user.username}
                      </p>
                      <span className="shrink-0 rounded bg-[#7B2FFF]/25 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-white border border-[#7B2FFF]/50">
                        LIVE
                      </span>
                    </div>

                    {stream.user.iracingName && (
                      <p className="truncate font-mono text-[11px] text-white/60">
                        {stream.user.iracingName}
                      </p>
                    )}

                    <p className="mt-1.5 line-clamp-2 text-xs text-white/85">
                      {stream.streamTitle ?? "Transmisión en curso"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[#7B2FFF]/20 pt-2.5">
                  <span className="truncate rounded-md border border-[#7B2FFF]/35 bg-[#2A0F4F]/70 px-2 py-0.5 font-mono text-[11px] text-white/90">
                    {stream.gameName ?? "iRacing"}
                    <span className="ml-1.5 text-white/45">
                      {formatStreamSource(stream.source)}
                    </span>
                  </span>

                  {hasValidTwitch ? (
                    <a
                      href={`https://twitch.tv/${stream.user.twitchUsername}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 rounded-lg bg-[#7B2FFF] px-2.5 py-1 font-mono text-[11px] font-semibold text-white transition hover:bg-[#8E4DFF]"
                    >
                      Twitch ↗
                    </a>
                  ) : (
                    <span className="font-mono text-[11px] text-white/45">
                      Sin canal
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
