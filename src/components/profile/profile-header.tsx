"use client";

import { useEffect, useState } from "react";
import { ProfileAppearanceForm } from "@/components/profile/profile-appearance-form";

interface ProfileHeaderProps {
  username: string;
  role: string;
  bio: string | null;
  iracingName: string | null;
  twitchUsername: string | null;
  safeAvatarUrl: string | null;
  safeBannerUrl: string | null;
  isOwner: boolean;
  initialOpenEditor?: boolean;
  hasLinkedTwitchIdentity?: boolean;
  canUnlinkTwitch?: boolean;
  isLive: boolean;
  streamTitle: string | null;
  streamGameName: string | null;
  counts: {
    posts: number;
    comments: number;
    wall: number;
  };
}

export function ProfileHeader({
  username,
  role,
  bio,
  iracingName,
  twitchUsername,
  safeAvatarUrl,
  safeBannerUrl,
  isOwner,
  initialOpenEditor = false,
  hasLinkedTwitchIdentity = false,
  canUnlinkTwitch = false,
  isLive,
  streamTitle,
  streamGameName,
  counts,
}: ProfileHeaderProps) {
  const [isEditing, setIsEditing] = useState(initialOpenEditor);
  const initials = username.slice(0, 2).toUpperCase();

  useEffect(() => {
    if (!isOwner) {
      return;
    }

    const syncEditorWithHash = () => {
      if (window.location.hash === "#iracing") {
        setIsEditing(true);
        window.requestAnimationFrame(() => {
          document.getElementById("iracing")?.scrollIntoView({ block: "center" });
        });
      }
    };

    const rafId = window.requestAnimationFrame(syncEditorWithHash);
    window.addEventListener("hashchange", syncEditorWithHash);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("hashchange", syncEditorWithHash);
    };
  }, [isOwner]);

  return (
    <header className="animate-enter min-w-0">
      {/* Banner independiente sin texto encima */}
      <div className="h-24 w-full overflow-hidden rounded-xl border border-line bg-surface-2 sm:h-36 sm:rounded-2xl">
        {safeBannerUrl && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={safeBannerUrl}
            alt={`Banner de ${username}`}
            className="h-full w-full object-cover"
          />
        )}
      </div>

      {/* Fila de avatar + botón Editar perfil: el margen negativo aplica solo al avatar */}
      <div className="flex items-end justify-between gap-3 px-0.5 pt-1.5 sm:px-2 sm:pt-2">
        <div className="-mt-9 shrink-0 sm:-mt-12">
          {safeAvatarUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={safeAvatarUrl}
              alt={username}
              className="relative z-10 h-18 w-18 rounded-xl border-4 border-bg bg-surface-2 object-cover sm:h-24 sm:w-24 sm:rounded-2xl"
            />
          ) : (
            <div className="relative z-10 flex h-18 w-18 items-center justify-center rounded-xl border-4 border-bg bg-surface-2 font-mono text-xl font-bold text-fg sm:h-24 sm:w-24 sm:rounded-2xl sm:text-2xl">
              {initials}
            </div>
          )}
        </div>

        {isOwner && (
          <button
            type="button"
            onClick={() => setIsEditing((prev) => !prev)}
            aria-expanded={isEditing}
            className={`inline-flex min-h-[40px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-[transform,opacity,border-color,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:px-3.5 sm:py-2 ${
              isEditing
                ? "border-accent bg-accent-soft text-fg"
                : "border-line bg-surface text-fg hover:bg-surface-2"
            }`}
          >
            {isEditing ? "Cerrar editor" : "Editar perfil"}
          </button>
        )}
      </div>

      {/* Datos del perfil en flujo normal (debajo del banner y fila de avatar) */}
      <div className="mt-2.5 min-w-0 space-y-2 px-0.5 sm:mt-3 sm:space-y-2.5 sm:px-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h1 className="min-w-0 truncate text-lg font-bold tracking-tight text-fg sm:text-2xl">
            @{username}
          </h1>
          <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] font-medium text-muted">
            {role}
          </span>
          {isLive && twitchUsername && (
            <a
              href={`https://twitch.tv/${twitchUsername}`}
              target="_blank"
              rel="noopener noreferrer"
              title={
                streamTitle ??
                (streamGameName
                  ? `En vivo: ${streamGameName}`
                  : "Ver transmisión en Twitch")
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-red-500/40 bg-red-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-red-500 transition-[transform,opacity,background-color] duration-150 hover:bg-red-500/20 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-red-500" />
              EN VIVO
            </a>
          )}
        </div>

        <p className="min-w-0 whitespace-pre-line break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-fg/90">
          {bio ?? "Todavía no puso nada acá."}
        </p>

        {(twitchUsername || iracingName || isOwner) && (
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            {twitchUsername && (
              <a
                href={`https://twitch.tv/${twitchUsername}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1 font-medium text-fg transition-[transform,opacity,border-color,background-color] duration-150 hover:bg-surface-2 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:px-3 sm:py-1.5"
              >
                <span className="truncate">twitch.tv/{twitchUsername} ↗</span>
              </a>
            )}
            {iracingName ? (
              <span className="min-w-0 truncate text-muted">
                iRacing: <span className="text-fg">{iracingName}</span>
              </span>
            ) : (
              isOwner && (
                <a
                  href="#iracing"
                  onClick={(event) => {
                    event.preventDefault();
                    setIsEditing(true);
                    window.history.replaceState(null, "", "#iracing");
                    window.requestAnimationFrame(() => {
                      document
                        .getElementById("iracing")
                        ?.scrollIntoView({ block: "center" });
                      document.getElementById("profile-iracing-name")?.focus();
                    });
                  }}
                  className="inline-flex min-h-[40px] items-center font-medium text-muted transition-[color,transform] duration-150 hover:text-accent active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
                >
                  + Sumar piloto de iRacing
                </a>
              )
            )}
          </div>
        )}

        {/* Línea compacta de contadores */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <span>
            <span className="font-mono font-semibold tabular-nums text-fg">
              {counts.posts}
            </span>{" "}
            {counts.posts === 1 ? "post" : "posts"}
          </span>
          <span>
            <span className="font-mono font-semibold tabular-nums text-fg">
              {counts.comments}
            </span>{" "}
            {counts.comments === 1 ? "comentario" : "comentarios"}
          </span>
          <a
            href="#muro"
            className="inline-flex min-h-[44px] items-center gap-1 transition-colors hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
          >
            <span className="font-mono font-semibold tabular-nums text-fg">
              {counts.wall}
            </span>
            <span>
              {counts.wall === 1 ? "mensaje en el muro" : "mensajes en el muro"}
            </span>
          </a>
        </div>
      </div>

      {isOwner && isEditing && (
        <ProfileAppearanceForm
          username={username}
          twitchUsername={twitchUsername}
          hasLinkedTwitchIdentity={hasLinkedTwitchIdentity}
          canUnlinkTwitch={canUnlinkTwitch}
          initialBio={bio}
          initialIracingName={iracingName}
          initialAvatarUrl={safeAvatarUrl}
          initialBannerUrl={safeBannerUrl}
          onClose={() => setIsEditing(false)}
        />
      )}
    </header>
  );
}
