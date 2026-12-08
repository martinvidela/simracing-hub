import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getTwitchDirectory } from "@/lib/queries/streams";
import { isSafeHttpUrl } from "@/validators/post";

const TWITCH_USERNAME_REGEX = /^[a-zA-Z0-9_]{3,25}$/;

function isValidTwitchUsername(username: string | null): username is string {
  return username !== null && TWITCH_USERNAME_REGEX.test(username);
}

async function TwitchDirectoryGate() {
  await connection();

  const { liveChannels, restChannels } = await getTwitchDirectory();

  const validLiveChannels = liveChannels.filter((channel) =>
    isValidTwitchUsername(channel.twitchUsername),
  );
  const validRestChannels = restChannels.filter((channel) =>
    isValidTwitchUsername(channel.twitchUsername),
  );

  return (
    <div className="animate-enter w-full max-w-2xl min-w-0 space-y-5 sm:space-y-8">
      <header className="border-b border-line pb-3.5 sm:pb-4">
        <h1 className="text-lg font-bold tracking-tight text-fg sm:text-2xl">
          Canales de Twitch
        </h1>
        <p className="mt-1 text-sm text-muted">
          Canales del paddock con detección automática de transmisiones.
        </p>
      </header>

      <section aria-label="En vivo ahora" className="min-w-0 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-fg">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-red-500"
            />
            En vivo ahora
          </h2>
          {validLiveChannels.length > 0 && (
            <span className="font-mono text-xs tabular-nums text-muted">
              {validLiveChannels.length}
            </span>
          )}
        </div>

        {validLiveChannels.length === 0 ? (
          <p className="border-t border-b border-line py-6 text-sm text-muted">
            No hay canales transmitiendo en este momento.
          </p>
        ) : (
          <ul className="border-t border-line">
            {validLiveChannels.map((channel) => {
              const twitchUsername = channel.twitchUsername!;
              const safeAvatarUrl = isSafeHttpUrl(channel.avatarUrl)
                ? channel.avatarUrl
                : null;
              const initial = channel.username.slice(0, 2).toUpperCase();
              const streamTitle =
                channel.streamStatus?.streamTitle?.trim() || null;
              const gameName = channel.streamStatus?.gameName?.trim() || null;

              return (
                <li
                  key={channel.id}
                  className="min-w-0 border-b border-line py-4"
                >
                  <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      {safeAvatarUrl ? (
                        <Image
                          src={safeAvatarUrl}
                          alt={channel.username}
                          width={36}
                          height={36}
                          unoptimized
                          className="mt-0.5 h-9 w-9 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-bold text-fg">
                          {initial}
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <Link
                            href={`/u/${channel.username}`}
                            className="truncate text-sm font-semibold text-fg transition-colors hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                          >
                            @{channel.username}
                          </Link>
                          <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-500/10 px-2 py-0.5 text-[11px] font-semibold text-red-500">
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 rounded-full bg-red-500"
                            />
                            EN VIVO
                          </span>
                          {gameName && (
                            <span className="truncate text-xs text-muted">
                              {gameName}
                            </span>
                          )}
                        </div>

                        {streamTitle && (
                          <p className="min-w-0 break-words text-sm text-fg/90">
                            {streamTitle}
                          </p>
                        )}
                      </div>
                    </div>

                    <a
                      href={`https://twitch.tv/${twitchUsername}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[40px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
                    >
                      twitch.tv/{twitchUsername} ↗
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-label="Canales vinculados" className="min-w-0 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-fg">
            Canales vinculados del paddock
          </h2>
          {validRestChannels.length > 0 && (
            <span className="font-mono text-xs tabular-nums text-muted">
              {validRestChannels.length}
            </span>
          )}
        </div>

        {validRestChannels.length === 0 ? (
          <p className="border-t border-b border-line py-6 text-sm text-muted">
            {validLiveChannels.length > 0
              ? "Todos los canales vinculados están transmitiendo en este momento."
              : "Todavía no hay canales de Twitch vinculados en la comunidad."}
          </p>
        ) : (
          <ul className="border-t border-line">
            {validRestChannels.map((channel) => {
              const twitchUsername = channel.twitchUsername!;
              const safeAvatarUrl = isSafeHttpUrl(channel.avatarUrl)
                ? channel.avatarUrl
                : null;
              const initial = channel.username.slice(0, 2).toUpperCase();

              return (
                <li
                  key={channel.id}
                  className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-line py-3"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    {safeAvatarUrl ? (
                      <Image
                        src={safeAvatarUrl}
                        alt={channel.username}
                        width={32}
                        height={32}
                        unoptimized
                        className="h-8 w-8 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-bold text-fg">
                        {initial}
                      </div>
                    )}

                    <div className="min-w-0">
                      <Link
                        href={`/u/${channel.username}`}
                        className="block truncate text-sm font-medium text-fg transition-colors hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        @{channel.username}
                      </Link>
                      {channel.iracingName && (
                        <p className="truncate text-xs text-muted">
                          {channel.iracingName}
                        </p>
                      )}
                    </div>
                  </div>

                  <a
                    href={`https://twitch.tv/${twitchUsername}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap text-xs font-medium text-muted transition-colors hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
                  >
                    twitch.tv/{twitchUsername} ↗
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function TwitchSkeleton() {
  return (
    <div className="w-full max-w-2xl animate-pulse space-y-6">
      <div className="border-b border-line pb-4">
        <div className="h-7 w-48 rounded bg-surface" />
        <div className="mt-2 h-4 w-72 rounded bg-surface" />
      </div>
      <div className="space-y-3 border-t border-line pt-4">
        <div className="h-12 w-full rounded bg-surface" />
        <div className="h-12 w-full rounded bg-surface" />
      </div>
    </div>
  );
}

export default function TwitchPage() {
  return (
    <main className="flex flex-1 flex-col items-center px-3.5 py-3.5 sm:px-6 sm:py-8">
      <Suspense fallback={<TwitchSkeleton />}>
        <TwitchDirectoryGate />
      </Suspense>
    </main>
  );
}
