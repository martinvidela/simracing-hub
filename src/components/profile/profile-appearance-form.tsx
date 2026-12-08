"use client";

import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  clearUnlinkedTwitchAction,
  deleteOwnAccount,
  updateProfileAppearance,
} from "@/actions/profile";
import { syncTwitchStatusAction } from "@/actions/stream";
import { createClient } from "@/lib/supabase/client";

type ProfileAppearanceFormProps = {
  username: string;
  twitchUsername: string | null;
  hasLinkedTwitchIdentity?: boolean;
  canUnlinkTwitch?: boolean;
  initialBio: string | null;
  onClose?: () => void;
};

export function ProfileAppearanceForm({
  username,
  twitchUsername,
  hasLinkedTwitchIdentity = false,
  canUnlinkTwitch = false,
  initialBio,
  onClose,
}: ProfileAppearanceFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const deleteTitleId = useId();
  const deleteInputId = useId();
  const [bio, setBio] = useState(initialBio ?? "");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [twitchMessage, setTwitchMessage] = useState<string | null>(null);
  const [twitchError, setTwitchError] = useState<string | null>(null);
  const [isTwitchBusy, setIsTwitchBusy] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, startDeleteTransition] = useTransition();

  const isTwitchLinked = Boolean(hasLinkedTwitchIdentity && twitchUsername);
  const isDeleteConfirmed =
    deleteConfirmation.trim().replace(/^@/, "") === username;

  function openDeleteModal() {
    setDeleteError(null);
    setDeleteConfirmation("");
    deleteDialogRef.current?.showModal();
  }

  function closeDeleteModal() {
    if (isDeleting) {
      return;
    }
    setDeleteError(null);
    setDeleteConfirmation("");
    deleteDialogRef.current?.close();
  }

  function handleDeleteAccountSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isDeleteConfirmed || isDeleting) {
      return;
    }

    setDeleteError(null);
    startDeleteTransition(async () => {
      const result = await deleteOwnAccount(deleteConfirmation);
      if (!result.ok) {
        setDeleteError(
          result.error ?? "No pudimos eliminar tu cuenta. Intentá de nuevo.",
        );
      }
    });
  }

  async function handleConnectTwitch() {
    setTwitchError(null);
    setTwitchMessage(null);
    setIsTwitchBusy(true);

    try {
      const supabase = createClient();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set("next", `/u/${encodeURIComponent(username)}`);
      const redirectTo = callbackUrl.toString();

      const {
        data: { user },
      } = await supabase.auth.getUser();

      const { error } = user
        ? await supabase.auth.linkIdentity({
            provider: "twitch",
            options: { redirectTo },
          })
        : await supabase.auth.signInWithOAuth({
            provider: "twitch",
            options: { redirectTo },
          });

      if (error) {
        setTwitchError("No pudimos conectar tu Twitch. Intentá de nuevo.");
        setIsTwitchBusy(false);
      }
    } catch {
      setTwitchError("No pudimos conectar con Twitch OAuth. Intentá de nuevo.");
      setIsTwitchBusy(false);
    }
  }

  async function handleSyncTwitch() {
    setTwitchError(null);
    setTwitchMessage(null);
    setIsTwitchBusy(true);

    try {
      const result = await syncTwitchStatusAction();
      if (!result.ok) {
        setTwitchError(
          result.error ?? "No pudimos sincronizar Twitch en este momento.",
        );
        return;
      }

      setTwitchMessage(result.message ?? "Canal sincronizado.");
      router.refresh();
    } catch {
      setTwitchError("No pudimos sincronizar Twitch en este momento.");
    } finally {
      setIsTwitchBusy(false);
    }
  }

  async function handleUnlinkTwitch() {
    setTwitchError(null);
    setTwitchMessage(null);
    setIsTwitchBusy(true);

    try {
      const supabase = createClient();
      const { data: identitiesData, error: identitiesError } =
        await supabase.auth.getUserIdentities();

      if (identitiesError || !identitiesData) {
        setTwitchError("No pudimos verificar tus identidades vinculadas.");
        return;
      }

      const identities = identitiesData.identities;
      const twitchIdentity = identities.find(
        (identity) => identity.provider === "twitch",
      );

      if (identities.length < 2) {
        setTwitchError(
          "Necesitás otro método de acceso vinculado para poder desvincular Twitch.",
        );
        return;
      }

      if (twitchIdentity) {
        const { error: unlinkError } =
          await supabase.auth.unlinkIdentity(twitchIdentity);
        if (unlinkError) {
          setTwitchError(
            "No pudimos desvincular Twitch de tu cuenta. Intentá de nuevo.",
          );
          return;
        }
      }

      const cleanup = await clearUnlinkedTwitchAction();
      if (!cleanup.ok) {
        setTwitchError(
          cleanup.error ?? "No pudimos actualizar tu perfil tras desvincular.",
        );
        return;
      }

      setTwitchMessage("Twitch desvinculado.");
      router.refresh();
    } catch {
      setTwitchError("No pudimos desvincular Twitch. Intentá de nuevo.");
    } finally {
      setIsTwitchBusy(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await updateProfileAppearance(formData);

      if (!result.ok) {
        setErrorMessage(result.error ?? "No se pudo actualizar tu perfil.");
        return;
      }

      setSuccessMessage(result.message ?? "Perfil actualizado.");
      const avatarInput = formRef.current?.elements.namedItem("avatar");
      const bannerInput = formRef.current?.elements.namedItem("banner");
      if (avatarInput instanceof HTMLInputElement) {
        avatarInput.value = "";
      }
      if (bannerInput instanceof HTMLInputElement) {
        bannerInput.value = "";
      }
      router.refresh();
    });
  }

  return (
    <section
      aria-label="Editar perfil"
      className="animate-enter mt-4 rounded-2xl border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <h2 className="text-sm font-semibold text-fg">Editar perfil</h2>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] cursor-pointer items-center rounded-xl border border-line bg-surface-2 px-3 py-1 text-xs font-medium text-muted transition-[transform,opacity,background-color] duration-150 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:rounded-lg"
          >
            Cerrar
          </button>
        )}
      </div>

      {/* Fila plana de Twitch sin carga manual ni controles de vivo/offline */}
      <div className="border-b border-line py-3.5">
        {isTwitchLinked ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <span className="truncate text-sm font-medium text-fg">
                twitch.tv/{twitchUsername}
              </span>
              <span className="text-xs text-muted">Detección automática</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSyncTwitch}
                disabled={isTwitchBusy || isPending}
                className="inline-flex min-h-[44px] cursor-pointer items-center px-2 text-xs font-medium text-muted transition-colors hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0"
              >
                {isTwitchBusy ? "Sincronizando..." : "Sincronizar"}
              </button>

              {canUnlinkTwitch && (
                <button
                  type="button"
                  onClick={handleUnlinkTwitch}
                  disabled={isTwitchBusy || isPending}
                  className="inline-flex min-h-[44px] cursor-pointer items-center px-2 text-xs font-medium text-muted transition-colors hover:text-danger focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0"
                >
                  Desvincular
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted">
              ¿Stremeás? Conectá tu Twitch para aparecer en vivo solo
            </p>
            <button
              type="button"
              onClick={handleConnectTwitch}
              disabled={isTwitchBusy || isPending}
              className="inline-flex min-h-[44px] w-full shrink-0 cursor-pointer items-center justify-center rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0 sm:w-auto sm:rounded-lg"
            >
              {isTwitchBusy ? "Conectando..." : "Conectar Twitch"}
            </button>
          </div>
        )}

        {twitchError && (
          <p role="alert" className="mt-2 text-xs text-danger">
            {twitchError}
          </p>
        )}

        {twitchMessage && !twitchError && (
          <p role="status" className="mt-2 text-xs text-fg">
            {twitchMessage}
          </p>
        )}
      </div>

      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="mt-4 space-y-4"
      >
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="profile-bio"
              className="text-xs font-medium text-fg"
            >
              Bio
            </label>
            <span className="font-mono text-[11px] tabular-nums text-muted">
              {bio.length}/280
            </span>
          </div>
          <textarea
            id="profile-bio"
            name="bio"
            rows={3}
            maxLength={280}
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            placeholder="Contá qué categorías corrés, tu setup o lo que quieras..."
            className="w-full resize-y rounded-xl border border-line bg-bg px-3.5 py-2.5 text-base text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="min-w-0">
            <label
              htmlFor="profile-avatar"
              className="mb-1.5 block text-xs font-medium text-fg"
            >
              Avatar{" "}
              <span className="text-[11px] font-normal text-muted">
                (JPG, PNG, WEBP · máx. 5 MB)
              </span>
            </label>
            <input
              id="profile-avatar"
              name="avatar"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="block min-h-[44px] w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-accent-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-fg hover:file:bg-accent hover:file:text-on-accent sm:min-h-0 sm:text-xs"
            />
          </div>

          <div className="min-w-0">
            <label
              htmlFor="profile-banner"
              className="mb-1.5 block text-xs font-medium text-fg"
            >
              Banner{" "}
              <span className="text-[11px] font-normal text-muted">
                (JPG, PNG, WEBP · máx. 5 MB)
              </span>
            </label>
            <input
              id="profile-banner"
              name="banner"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="block min-h-[44px] w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-accent-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-fg hover:file:bg-accent hover:file:text-on-accent sm:min-h-0 sm:text-xs"
            />
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-danger/50 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            {errorMessage}
          </div>
        )}

        {successMessage && !errorMessage && (
          <div
            role="status"
            className="rounded-xl border border-accent bg-accent-soft px-4 py-3 text-sm text-fg"
          >
            {successMessage}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isPending || isDeleting}
            className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0 sm:w-auto"
          >
            {isPending ? "Guardando..." : "Guardar cambios"}
          </button>
        </div>
      </form>

      <div className="mt-6 border-t border-line pt-4">
        <h3 className="text-sm font-semibold text-fg">Eliminar cuenta</h3>
        <p className="mt-1 text-xs text-muted">
          Borra tu perfil, posts, comentarios, audios y puntajes sin vuelta
          atrás.
        </p>
        <button
          type="button"
          onClick={openDeleteModal}
          disabled={isPending || isTwitchBusy || isDeleting}
          className="mt-2 inline-flex min-h-[44px] cursor-pointer items-center px-0.5 text-xs font-semibold text-danger transition-[transform,opacity] duration-150 hover:opacity-80 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-danger disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0"
        >
          Eliminar mi cuenta
        </button>
      </div>

      <dialog
        ref={deleteDialogRef}
        aria-labelledby={deleteTitleId}
        onCancel={(event) => {
          event.preventDefault();
          closeDeleteModal();
        }}
        onClick={(event) => {
          if (event.target === deleteDialogRef.current) {
            closeDeleteModal();
          }
        }}
        className="m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-fg shadow-glow backdrop:bg-black/60"
      >
        <div className="space-y-4 p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6">
          <div className="space-y-1">
            <h3
              id={deleteTitleId}
              className="text-lg font-bold tracking-tight text-fg"
            >
              ¿Eliminar tu cuenta?
            </h3>
            <p className="text-sm text-muted">
              Esta acción borra para siempre tu perfil, publicaciones,
              comentarios, audios y puntajes.
            </p>
          </div>

          <form onSubmit={handleDeleteAccountSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor={deleteInputId}
                className="block text-xs font-medium text-fg"
              >
                Escribí <span className="font-semibold">{username}</span> para
                confirmar
              </label>
              <input
                id={deleteInputId}
                type="text"
                autoComplete="off"
                spellCheck={false}
                required
                disabled={isDeleting}
                value={deleteConfirmation}
                onChange={(event) => setDeleteConfirmation(event.target.value)}
                placeholder={username}
                className="min-h-[44px] w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-base text-fg placeholder:text-muted/70 focus:border-danger focus:outline-none focus:ring-2 focus:ring-danger/40 disabled:opacity-60 sm:text-sm"
              />
            </div>

            {deleteError && (
              <p role="alert" className="text-xs font-medium text-danger">
                {deleteError}
              </p>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeDeleteModal}
                disabled={isDeleting}
                className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-xl border border-line bg-surface-2 px-4 py-2 text-xs font-semibold text-fg transition-[transform,opacity,background-color] duration-150 hover:bg-bg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!isDeleteConfirmed || isDeleting}
                className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-xl border border-danger/60 bg-danger/15 px-4 py-2 text-xs font-semibold text-danger transition-[transform,opacity,background-color] duration-150 hover:bg-danger/25 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-danger focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                {isDeleting ? "Eliminando..." : "Eliminar definitivamente"}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </section>
  );
}
