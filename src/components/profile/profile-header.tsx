"use client";

import { useState } from "react";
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
  hasLinkedTwitchIdentity = false,
  canUnlinkTwitch = false,
  isLive,
  streamTitle,
  streamGameName,
  counts,
}: ProfileHeaderProps) {
  const [isEditing, setIsEditing] = useState(false);
  const initials = username.slice(0, 2).toUpperCase();

  return (
    <header className="animate-enter min-w-0">
      {/* Banner independiente sin texto encima */}
      <div className="h-28 w-full overflow-hidden rounded-2xl border border-line bg-surface-2 sm:h-36">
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
      <div className="flex items-end justify-between gap-3 px-1 pt-2 sm:px-2">
        <div className="-mt-10 shrink-0 sm:-mt-12">
          {safeAvatarUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={safeAvatarUrl}
              alt={username}
              className="relative z-10 h-20 w-20 rounded-2xl border-4 border-bg bg-surface-2 object-cover sm:h-24 sm:w-24"
            />
          ) : (
            <div className="relative z-10 flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-bg bg-surface-2 font-mono text-2xl font-bold text-fg sm:h-24 sm:w-24">
              {initials}
            </div>
          )}
        </div>

        {isOwner && (
          <button
            type="button"
            onClick={() => setIsEditing((prev) => !prev)}
            aria-expanded={isEditing}
            className={`inline-flex min-h-[44px] shrink-0 cursor-pointer items-center rounded-xl border px-3.5 py-2 text-xs font-semibold transition-[transform,opacity,border-color,background-color] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:rounded-lg ${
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
      <div className="mt-3 min-w-0 space-y-2.5 px-1 sm:px-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h1 className="min-w-0 truncate text-2xl font-bold tracking-tight text-fg sm:text-3xl">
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

        {(twitchUsername || iracingName) && (
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            {twitchUsername && (
              <a
                href={`https://twitch.tv/${twitchUsername}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 font-medium text-fg transition-[transform,opacity,border-color,background-color] duration-150 hover:bg-surface-2 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:rounded-lg"
              >
                <span className="truncate">twitch.tv/{twitchUsername} ↗</span>
              </a>
            )}
            {iracingName && (
              <span className="min-w-0 truncate text-muted">
                iRacing: <span className="text-fg">{iracingName}</span>
              </span>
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
          onClose={() => setIsEditing(false)}
        />
      )}
    </header>
  );
}
