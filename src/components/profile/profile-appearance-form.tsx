"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { updateProfileAppearance } from "@/actions/profile";

type ProfileAppearanceFormProps = {
  initialBio: string | null;
};

export function ProfileAppearanceForm({
  initialBio,
}: ProfileAppearanceFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [isOpen, setIsOpen] = useState(false);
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
      aria-label="Personalizar perfil"
      className="rounded-2xl border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-accent">
            Pit Box // Customization
          </p>
          <h2 className="mt-0.5 text-base font-semibold text-fg">
            Personalizar apariencia y bio
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            setIsOpen((prev) => !prev);
            setErrorMessage(null);
            setSuccessMessage(null);
          }}
          aria-expanded={isOpen}
          className="rounded-xl border border-line bg-surface-2 px-3.5 py-1.5 font-mono text-xs font-semibold text-fg transition hover:border-accent"
        >
          {isOpen ? "Cerrar editor" : "Editar perfil"}
        </button>
      </div>

      {isOpen && (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="mt-4 space-y-4 border-t border-line pt-4"
        >
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="profile-bio"
                className="font-mono text-xs uppercase tracking-wider text-fg"
              >
                Bio de piloto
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
              placeholder="Contá qué categorías corrés, tu setup o tu historia en pista..."
              className="w-full resize-y rounded-xl border border-line bg-bg px-4 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-avatar"
                className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-fg"
              >
                Avatar{" "}
                <span className="font-sans text-[11px] normal-case text-muted">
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

            <div>
              <label
                htmlFor="profile-banner"
                className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-fg"
              >
                Banner{" "}
                <span className="font-sans text-[11px] normal-case text-muted">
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
              className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent transition hover:bg-accent/85 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPending ? "Guardando..." : "Guardar cambios"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
