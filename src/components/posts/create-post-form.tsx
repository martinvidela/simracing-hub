"use client";

import { useActionState } from "react";
import { createPost, type CreatePostActionState } from "@/actions/post";
import { POST_CATEGORIES, POST_CATEGORY_LABELS } from "@/validators/post";

const initialState: CreatePostActionState = {};

export function CreatePostForm() {
  const [state, formAction, isPending] = useActionState(
    createPost,
    initialState,
  );

  return (
    <section
      aria-label="Publicar en el feed"
      className="mt-6 rounded-xl border border-[#7B2FFF]/40 bg-black/70 p-5"
    >
      <div className="border-b border-[#7B2FFF]/25 pb-3">
        <p className="font-mono text-[11px] uppercase tracking-widest text-[#7B2FFF]">
          Paddock Feed // New Entry
        </p>
        <h2 className="mt-0.5 text-base font-semibold text-white">
          Publicar en el feed
        </h2>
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
              className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-white/80"
            >
              Título <span className="text-[#7B2FFF]">*</span>
            </label>
            <input
              id="post-title"
              name="title"
              type="text"
              required
              minLength={3}
              maxLength={140}
              placeholder="Ej: Vuelta rápida en Spa con Porsche 992 GT3 R"
              className="w-full rounded-xl border border-[#7B2FFF]/40 bg-black/90 px-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#7B2FFF] focus:outline-none focus:ring-2 focus:ring-[#7B2FFF]/40"
            />
            {state.fieldErrors?.title?.[0] && (
              <p className="mt-1.5 text-xs text-red-300">
                {state.fieldErrors.title[0]}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="post-category"
              className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-white/80"
            >
              Categoría <span className="text-[#7B2FFF]">*</span>
            </label>
            <select
              id="post-category"
              name="category"
              defaultValue="CLIP"
              className="w-full rounded-xl border border-[#7B2FFF]/40 bg-black/90 px-3.5 py-2.5 text-sm text-white focus:border-[#7B2FFF] focus:outline-none focus:ring-2 focus:ring-[#7B2FFF]/40"
            >
              {POST_CATEGORIES.map((category) => (
                <option key={category} value={category} className="bg-black">
                  {POST_CATEGORY_LABELS[category]}
                </option>
              ))}
            </select>
            {state.fieldErrors?.category?.[0] && (
              <p className="mt-1.5 text-xs text-red-300">
                {state.fieldErrors.category[0]}
              </p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="post-media-url"
            className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-white/80"
          >
            Link de clip o captura{" "}
            <span className="font-sans text-[11px] normal-case text-white/50">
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
            className="w-full rounded-xl border border-[#7B2FFF]/40 bg-black/90 px-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#7B2FFF] focus:outline-none focus:ring-2 focus:ring-[#7B2FFF]/40"
          />
          {state.fieldErrors?.mediaUrl?.[0] && (
            <p className="mt-1.5 text-xs text-red-300">
              {state.fieldErrors.mediaUrl[0]}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="post-content"
            className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-white/80"
          >
            Descripción o contexto{" "}
            <span className="font-sans text-[11px] normal-case text-white/50">
              (opcional, máx. 2000 caracteres)
            </span>
          </label>
          <textarea
            id="post-content"
            name="content"
            rows={3}
            maxLength={2000}
            placeholder="Contá la maniobra, detalles del setup o abrí debate..."
            className="w-full resize-y rounded-xl border border-[#7B2FFF]/40 bg-black/90 px-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#7B2FFF] focus:outline-none focus:ring-2 focus:ring-[#7B2FFF]/40"
          />
          {state.fieldErrors?.content?.[0] && (
            <p className="mt-1.5 text-xs text-red-300">
              {state.fieldErrors.content[0]}
            </p>
          )}
        </div>

        {state.error && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/50 bg-red-950/50 px-4 py-3 text-sm text-red-200"
          >
            {state.error}
          </div>
        )}

        {state.successMessage && !state.error && (
          <div
            role="status"
            className="rounded-xl border border-[#7B2FFF] bg-[#7B2FFF]/20 px-4 py-3 text-sm text-white"
          >
            {state.successMessage}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isPending}
            className="rounded-xl bg-[#7B2FFF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#8E4DFF] focus:outline-none focus:ring-2 focus:ring-[#7B2FFF] focus:ring-offset-2 focus:ring-offset-black disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? "Publicando..." : "Publicar post"}
          </button>
        </div>
      </form>
    </section>
  );
}
