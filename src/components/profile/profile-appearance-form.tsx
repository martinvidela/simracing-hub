"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { updateProfileAppearance } from "@/actions/profile";

type ProfileAppearanceFormProps = {
  initialBio: string | null;
  onClose?: () => void;
};

export function ProfileAppearanceForm({
  initialBio,
  onClose,
}: ProfileAppearanceFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [bio, setBio] = useState(initialBio ?? "");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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
        <h2 className="text-sm font-semibold text-fg">
          Editar bio, avatar y banner
        </h2>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] cursor-pointer items-center rounded-xl border border-line bg-surface-2 px-3 py-1 font-mono text-xs text-muted transition-[transform,opacity,background-color] duration-150 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:rounded-lg"
          >
            Cerrar
          </button>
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
            className="w-full resize-y rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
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
                (JPG, PNG, WEBP · máx. 2 MB)
              </span>
            </label>
            <input
              id="profile-avatar"
              name="avatar"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="block w-full rounded-xl border border-line bg-bg px-3 py-2 text-xs text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-accent-soft file:px-3 file:py-1.5 file:font-mono file:text-xs file:font-semibold file:text-fg hover:file:bg-accent hover:file:text-on-accent"
            />
          </div>

          <div className="min-w-0">
            <label
              htmlFor="profile-banner"
              className="mb-1.5 block text-xs font-medium text-fg"
            >
              Banner{" "}
              <span className="text-[11px] font-normal text-muted">
                (JPG, PNG, WEBP · máx. 2 MB)
              </span>
            </label>
            <input
              id="profile-banner"
              name="banner"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="block w-full rounded-xl border border-line bg-bg px-3 py-2 text-xs text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-accent-soft file:px-3 file:py-1.5 file:font-mono file:text-xs file:font-semibold file:text-fg hover:file:bg-accent hover:file:text-on-accent"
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
            disabled={isPending}
            className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0 sm:w-auto"
          >
            {isPending ? "Guardando..." : "Guardar cambios"}
          </button>
        </div>
      </form>
    </section>
  );
}
