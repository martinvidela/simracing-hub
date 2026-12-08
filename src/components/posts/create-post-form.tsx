"use client";

import { useActionState, useState } from "react";
import { createPost, type CreatePostActionState } from "@/actions/post";
import { POST_CATEGORIES, POST_CATEGORY_LABELS } from "@/validators/post";

const initialState: CreatePostActionState = {};
const MAX_POLL_OPTIONS = 4;
const MIN_POLL_OPTIONS = 2;

export function CreatePostForm() {
  const [state, formAction, isPending] = useActionState(
    createPost,
    initialState,
  );
  const [open, setOpen] = useState(false);
  const [pollOptions, setPollOptions] = useState<string[] | null>(null);
  const [handledResetToken, setHandledResetToken] = useState<string | undefined>(
    undefined,
  );
  const [dismissedState, setDismissedState] =
    useState<CreatePostActionState | null>(null);

  // Ajuste de estado durante el render: al publicar con éxito, plegar y limpiar encuesta.
  if (state.resetToken && state.resetToken !== handledResetToken) {
    setHandledResetToken(state.resetToken);
    setOpen(false);
    setPollOptions(null);
  }

  // Con error de validación el formulario queda abierto para no perder lo escrito.
  // Si el usuario lo cierra a mano, solo se reabre ante un nuevo envío con error.
  const showForm = open || (Boolean(state.error) && dismissedState !== state);

  function handleClose() {
    setOpen(false);
    setDismissedState(state);
  }

  function handleEnablePoll() {
    setPollOptions(["", ""]);
  }

  function handleRemovePoll() {
    setPollOptions(null);
  }

  function handleAddOption() {
    setPollOptions((prev) => {
      if (!prev || prev.length >= MAX_POLL_OPTIONS) {
        return prev;
      }
      return [...prev, ""];
    });
  }

  function handleRemoveOption(index: number) {
    setPollOptions((prev) => {
      if (!prev || prev.length <= MIN_POLL_OPTIONS) {
        return prev;
      }
      return prev.filter((_, i) => i !== index);
    });
  }

  function handleOptionChange(index: number, value: string) {
    setPollOptions((prev) => {
      if (!prev) {
        return prev;
      }
      return prev.map((item, i) => (i === index ? value : item));
    });
  }

  return (
    <section
      aria-label="Publicar en el feed"
      className="rounded-2xl border border-line bg-surface"
    >
      {!showForm && (
        <div className="p-3">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={false}
            aria-controls="create-post-panel"
            className="flex min-h-[44px] w-full cursor-pointer items-center gap-3 rounded-xl border border-line bg-bg px-4 py-3 text-left text-sm text-muted transition-[transform,opacity,border-color,background-color] duration-150 hover:bg-surface-2 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
              className="shrink-0 text-accent"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            Publicar clip, incidente o setup...
          </button>

          {state.successMessage && !state.error && (
            <p role="status" className="mt-2 px-1 font-mono text-xs text-live">
              {state.successMessage}
            </p>
          )}
        </div>
      )}

      <div id="create-post-panel" hidden={!showForm} className="animate-enter p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-muted">
              Paddock Feed // New Entry
            </p>
            <h2 className="mt-0.5 text-base font-semibold text-fg">
              Publicar en el feed
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar formulario de publicación"
            className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-line bg-surface-2 text-muted transition-[transform,opacity,background-color] duration-150 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:min-w-0 sm:h-8 sm:w-8 sm:rounded-lg"
          >
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <form
          key={state.resetToken ?? "initial"}
          action={formAction}
          className="mt-4 space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="post-title"
                className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-fg"
              >
                Título <span className="text-accent">*</span>
              </label>
              <input
                id="post-title"
                name="title"
                type="text"
                required
                minLength={3}
                maxLength={140}
                placeholder="Ej: Vuelta rápida en Spa con Porsche 992 GT3 R"
                className="w-full rounded-xl border border-line bg-bg px-4 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
              {state.fieldErrors?.title?.[0] && (
                <p className="mt-1.5 text-xs text-danger">
                  {state.fieldErrors.title[0]}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="post-category"
                className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-fg"
              >
                Categoría <span className="text-accent">*</span>
              </label>
              <select
                id="post-category"
                name="category"
                defaultValue="CLIP"
                className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-fg focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
              >
                {POST_CATEGORIES.map((category) => (
                  <option key={category} value={category} className="bg-bg">
                    {POST_CATEGORY_LABELS[category]}
                  </option>
                ))}
              </select>
              {state.fieldErrors?.category?.[0] && (
                <p className="mt-1.5 text-xs text-danger">
                  {state.fieldErrors.category[0]}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="post-media-url"
              className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-fg"
            >
              Link de clip o captura{" "}
              <span className="font-sans text-[11px] normal-case text-muted">
                (opcional, http:// o https://)
              </span>
            </label>
            <input
              id="post-media-url"
              name="mediaUrl"
              type="text"
              inputMode="url"
              maxLength={2048}
              placeholder="https://clips.twitch.tv/..."
              className="w-full rounded-xl border border-line bg-bg px-4 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
            {state.fieldErrors?.mediaUrl?.[0] && (
              <p className="mt-1.5 text-xs text-danger">
                {state.fieldErrors.mediaUrl[0]}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="post-content"
              className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-fg"
            >
              Descripción o contexto{" "}
              <span className="font-sans text-[11px] normal-case text-muted">
                (opcional, máx. 2000 caracteres)
              </span>
            </label>
            <textarea
              id="post-content"
              name="content"
              rows={3}
              maxLength={2000}
              placeholder="Contá la maniobra, detalles del setup o abrí debate..."
              className="w-full resize-y rounded-xl border border-line bg-bg px-4 py-2.5 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
            {state.fieldErrors?.content?.[0] && (
              <p className="mt-1.5 text-xs text-danger">
                {state.fieldErrors.content[0]}
              </p>
            )}
          </div>

          {pollOptions === null ? (
            <div>
              <button
                type="button"
                onClick={handleEnablePoll}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface-2 px-3.5 py-2 font-mono text-xs font-semibold text-fg transition-[transform,opacity,background-color] duration-150 hover:bg-surface active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
              >
                + Agregar encuesta
              </button>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-line bg-surface-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
                  Encuesta opcional (2 a 4 opciones)
                </p>
                <button
                  type="button"
                  onClick={handleRemovePoll}
                  className="font-mono text-xs text-muted transition hover:text-danger"
                >
                  Quitar encuesta
                </button>
              </div>

              <div className="space-y-2">
                {pollOptions.map((optionValue, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <input
                      name="pollOptions"
                      type="text"
                      maxLength={80}
                      value={optionValue}
                      onChange={(event) =>
                        handleOptionChange(index, event.target.value)
                      }
                      placeholder={`Opción ${index + 1}`}
                      aria-label={`Opción ${index + 1} de la encuesta`}
                      className="w-full rounded-xl border border-line bg-bg px-3.5 py-2 text-sm text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
                    />

                    {pollOptions.length > MIN_POLL_OPTIONS && (
                      <button
                        type="button"
                        onClick={() => handleRemoveOption(index)}
                        aria-label={`Quitar opción ${index + 1}`}
                        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line bg-bg font-mono text-xs text-muted transition-[transform,opacity,border-color] duration-150 hover:border-danger/60 hover:text-danger active:scale-[0.98] sm:min-h-0 sm:min-w-0 sm:h-9 sm:w-9 sm:rounded-lg"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {state.fieldErrors?.pollOptions?.[0] && (
                <p className="text-xs text-danger">
                  {state.fieldErrors.pollOptions[0]}
                </p>
              )}

              {pollOptions.length < MAX_POLL_OPTIONS && (
                <button
                  type="button"
                  onClick={handleAddOption}
                  className="inline-flex min-h-[44px] cursor-pointer items-center rounded-xl border border-line bg-bg px-3.5 py-1.5 font-mono text-xs font-semibold text-fg transition-[transform,opacity,background-color] duration-150 hover:bg-surface active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:rounded-lg sm:px-3"
                >
                  + Agregar opción
                </button>
              )}
            </div>
          )}

          {state.error && (
            <div
              role="alert"
              className="rounded-xl border border-danger/50 bg-danger/10 px-4 py-3 text-sm text-danger"
            >
              {state.error}
            </div>
          )}

          {state.successMessage && !state.error && (
            <div
              role="status"
              className="rounded-xl border border-accent bg-accent-soft px-4 py-3 text-sm text-fg"
            >
              {state.successMessage}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isPending}
              className="min-h-[44px] w-full cursor-pointer rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {isPending ? "Publicando..." : "Publicar post"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
