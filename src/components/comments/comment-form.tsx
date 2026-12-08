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
          className="min-h-[44px] w-full resize-y rounded-xl border border-line bg-bg px-3.5 py-2.5 text-base text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40 sm:px-4 sm:text-sm"
        />
        {state.fieldErrors?.content?.[0] && (
          <p className="mt-1.5 text-xs text-danger">
            {state.fieldErrors.content[0]}
          </p>
        )}
      </div>

      {state.error && !state.fieldErrors?.content?.[0] && (
        <div
          role="alert"
          className="rounded-xl border border-danger/50 bg-danger/10 px-3.5 py-2.5 text-xs text-danger"
        >
          {state.error}
        </div>
      )}

      {state.successMessage && !state.error && (
        <div
          role="status"
          className="rounded-xl border border-accent bg-accent-soft px-3.5 py-2 text-xs text-fg"
        >
          {state.successMessage}
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[40px] cursor-pointer items-center rounded-xl border border-line bg-surface-2 px-3.5 py-2 font-mono text-xs text-muted transition hover:border-accent hover:text-fg sm:min-h-0"
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-[40px] cursor-pointer items-center rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-on-accent transition hover:bg-accent/85 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0"
        >
          {isPending ? "Enviando..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
