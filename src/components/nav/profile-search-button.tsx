"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { ProfileSearchItem } from "@/types/profile-search";
import { isSafeHttpUrl } from "@/validators/post";

export function ProfileSearchButton() {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const inputId = useId();

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ProfileSearchItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const trimmed = query.trim();
    const delayMs = trimmed.length === 0 ? 0 : 250;
    const controller = new AbortController();

    const timerId = window.setTimeout(async () => {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const response = await fetch(
          `/api/profiles/search?q=${encodeURIComponent(trimmed)}`,
          {
            method: "GET",
            signal: controller.signal,
            cache: "no-store",
          },
        );

        if (!response.ok) {
          let message = "No pudimos buscar perfiles.";
          try {
            const errorBody = (await response.json()) as { error?: string };
            if (typeof errorBody.error === "string" && errorBody.error) {
              message = errorBody.error;
            }
          } catch {
            // Ignorar error de parseo y usar mensaje genérico.
          }
          setErrorMessage(message);
          setResults([]);
          return;
        }

        const data = (await response.json()) as {
          profiles?: ProfileSearchItem[];
        };
        setResults(Array.isArray(data.profiles) ? data.profiles : []);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setErrorMessage("Error de conexión al buscar perfiles.");
        setResults([]);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
      controller.abort();
    };
  }, [isOpen, query]);

  function openModal() {
    setErrorMessage(null);
    setIsOpen(true);
    dialogRef.current?.showModal();
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }

  function closeModal() {
    setIsOpen(false);
    setQuery("");
    setErrorMessage(null);
    dialogRef.current?.close();
  }

  function handleSelectProfile(username: string) {
    closeModal();
    router.push(`/u/${encodeURIComponent(username)}`);
  }

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        aria-label="Buscar perfiles"
        title="Buscar perfiles"
        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition-[transform,opacity,color,background-color] duration-150 hover:bg-surface-2/60 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <svg
          viewBox="0 0 24 24"
          width="19"
          height="19"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          closeModal();
        }}
        onClick={(event) => {
          if (event.target === dialogRef.current) {
            closeModal();
          }
        }}
        className="m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-md overflow-hidden rounded-xl border border-line bg-surface p-0 text-fg shadow-glow backdrop:bg-black/60"
      >
        <div className="flex max-h-[90dvh] flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
            <h2
              id={titleId}
              className="text-base font-bold tracking-tight text-fg"
            >
              Buscar perfiles
            </h2>

            <button
              type="button"
              onClick={closeModal}
              aria-label="Cerrar búsqueda"
              title="Cerrar"
              className="-mr-2 inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-lg text-muted transition-[transform,color,background-color] duration-150 hover:bg-surface-2 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              ×
            </button>
          </div>

          <div className="border-b border-line px-4 py-3 sm:px-5">
            <label htmlFor={inputId} className="sr-only">
              Buscar por @usuario o piloto de iRacing
            </label>
            <input
              ref={inputRef}
              id={inputId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar por @usuario o piloto de iRacing..."
              autoComplete="off"
              spellCheck={false}
              className="min-h-[44px] w-full rounded-lg border border-line bg-bg px-3.5 py-2 text-base text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:text-sm"
            />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-5 sm:pb-4">
            {isLoading && (
              <p className="py-3 font-mono text-xs text-muted">Buscando...</p>
            )}

            {errorMessage && (
              <p role="alert" className="py-3 text-xs text-danger">
                {errorMessage}
              </p>
            )}

            {!isLoading && !errorMessage && results.length === 0 && (
              <p className="py-6 text-sm text-muted">
                {query.trim().length === 0
                  ? "Todavía no hay perfiles cargados."
                  : "No encontramos pilotos con esa búsqueda."}
              </p>
            )}

            {results.length > 0 && (
              <ul className="divide-y divide-line">
                {results.map((profile) => {
                  const safeAvatarUrl = isSafeHttpUrl(profile.avatarUrl)
                    ? profile.avatarUrl
                    : null;
                  const initials =
                    profile.username.slice(0, 2).toUpperCase() || "P";

                  return (
                    <li key={profile.id} className="min-w-0 border-b border-line last:border-b-0">
                      <button
                        type="button"
                        onClick={() => handleSelectProfile(profile.username)}
                        className="flex min-h-[44px] w-full cursor-pointer items-center gap-3 py-2.5 text-left transition-[background-color,opacity] duration-150 hover:bg-surface-2/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        {safeAvatarUrl ? (
                          <Image
                            src={safeAvatarUrl}
                            alt={profile.username}
                            width={32}
                            height={32}
                            unoptimized
                            className="h-8 w-8 shrink-0 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2 font-mono text-[11px] font-bold text-fg">
                            {initials}
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-fg">
                            @{profile.username}
                          </p>
                          {profile.iracingName && (
                            <p className="truncate text-xs text-muted">
                              iRacing: {profile.iracingName}
                            </p>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
