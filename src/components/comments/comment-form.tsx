"use client";

import { useActionState } from "react";
import {
  createComment,
  type CreateCommentActionState,
} from "@/actions/comment";

const initialState: CreateCommentActionState = {};

type CommentFormProps = {
  postId: string;
  parentId?: string;
  placeholder?: string;
  submitLabel?: string;
  onCancel?: () => void;
};

export function CommentForm({
  postId,
  parentId,
  placeholder = "Sumá tu comentario sobre la vuelta, setup o incidente...",
  submitLabel = "Comentar",
  onCancel,
}: CommentFormProps) {
  const [state, formAction, isPending] = useActionState(
    createComment,
    initialState,
  );

  return (
    <form
      key={state.resetToken ?? "initial"}
      action={formAction}
      className="space-y-3"
    >
      <input type="hidden" name="postId" value={postId} />
      {parentId && <input type="hidden" name="parentId" value={parentId} />}

      <div>
        <textarea
          name="content"
          rows={parentId ? 2 : 3}
          required
          minLength={1}
          maxLength={1000}
          placeholder={placeholder}
          className="w-full resize-y rounded-xl border border-[#7B2FFF]/40 bg-black/90 px-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#7B2FFF] focus:outline-none focus:ring-2 focus:ring-[#7B2FFF]/40"
        />
        {state.fieldErrors?.content?.[0] && (
          <p className="mt-1.5 text-xs text-red-300">
            {state.fieldErrors.content[0]}
          </p>
        )}
      </div>

      {state.error && !state.fieldErrors?.content?.[0] && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/50 bg-red-950/50 px-3.5 py-2.5 text-xs text-red-200"
        >
          {state.error}
        </div>
      )}

      {state.successMessage && !state.error && (
        <div
          role="status"
          className="rounded-xl border border-[#7B2FFF] bg-[#7B2FFF]/20 px-3.5 py-2 text-xs text-white"
        >
          {state.successMessage}
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-[#7B2FFF]/35 bg-black/70 px-3.5 py-2 font-mono text-xs text-white/75 transition hover:border-[#7B2FFF] hover:text-white"
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          disabled={isPending}
          className="rounded-xl bg-[#7B2FFF] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#8E4DFF] focus:outline-none focus:ring-2 focus:ring-[#7B2FFF] focus:ring-offset-2 focus:ring-offset-black disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Enviando..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
