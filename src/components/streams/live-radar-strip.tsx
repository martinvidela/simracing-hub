import { connection } from "next/server";
import { getLiveStreams } from "@/lib/queries/streams";
import { formatStreamSource } from "@/lib/stream-source";

const TWITCH_USERNAME_REGEX = /^[a-zA-Z0-9_]{3,25}$/;

function isValidTwitchUsername(username: string | null): username is string {
  return username !== null && TWITCH_USERNAME_REGEX.test(username);
}

export async function LiveRadarStrip() {
  await connection();

  const liveStreams = await getLiveStreams();
  const liveCount = liveStreams.length;

  return (
    <section
      aria-label="Radar En Vivo"
      className="w-full max-w-4xl rounded-2xl border border-line bg-surface p-4 shadow-glow"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            {liveCount > 0 && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-live opacity-75 motion-reduce:animate-none" />
            )}
            <span
              className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                liveCount > 0 ? "bg-live" : "bg-muted"
              }`}
            />
          </span>
          <h2 className="font-mono text-xs font-semibold uppercase tracking-widest text-fg">
            Radar
          </h2>
        </div>

        <p
          aria-live="polite"
          className={`font-mono text-sm font-semibold ${
            liveCount > 0 ? "text-live" : "text-muted"
          }`}
        >
          {liveCount > 0 ? `${liveCount} en vivo` : "Nadie en vivo ahora"}
        </p>

        {liveCount > 0 && (
          <ul className="flex flex-wrap items-center gap-2">
            {liveStreams.map((stream) => {
              const twitchUsername = stream.user.twitchUsername;
              const chipClass =
                "inline-flex max-w-full items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1 font-mono text-xs text-fg";
              const content = (
                <>
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-live" />
                  <span className="truncate font-semibold">
                    @{stream.user.username}
                  </span>
                  <span className="truncate text-muted">
                    {stream.gameName ?? "iRacing"}
                  </span>
                  <span className="hidden text-[10px] text-muted sm:inline">
                    {formatStreamSource(stream.source)}
                  </span>
                </>
              );

              return (
                <li key={stream.id} className="min-w-0">
                  {isValidTwitchUsername(twitchUsername) ? (
                    <a
                      href={`https://twitch.tv/${twitchUsername}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={stream.streamTitle ?? "Transmisión en curso"}
                      className={`${chipClass} transition hover:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent`}
                    >
                      {content}
                      <span aria-hidden="true" className="text-accent">
                        ↗
                      </span>
                    </a>
                  ) : (
                    <span
                      title={stream.streamTitle ?? "Transmisión en curso"}
                      className={chipClass}
                    >
                      {content}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
