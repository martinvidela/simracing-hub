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
      className="space-y-2.5"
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
          className="min-h-[44px] w-full resize-y rounded-lg border border-line bg-bg px-3 py-2 text-base text-fg placeholder:text-muted/70 transition-[border-color] duration-150 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40 sm:px-3.5 sm:text-sm"
        />
        {state.fieldErrors?.content?.[0] && (
          <p className="mt-1.5 text-xs text-danger">
            {state.fieldErrors.content[0]}
          </p>
        )}
      </div>

      {state.error && !state.fieldErrors?.content?.[0] && (
        <p role="alert" className="text-xs text-danger">
          {state.error}
        </p>
      )}

      {state.successMessage && !state.error && (
        <p role="status" className="text-xs text-muted">
          {state.successMessage}
        </p>
      )}

      <div className="flex items-center justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[44px] cursor-pointer items-center rounded-lg px-3 py-1.5 text-xs font-medium text-muted transition-[transform,color,background-color] duration-150 hover:bg-surface-2/60 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-[44px] cursor-pointer items-center rounded-lg bg-accent px-4 py-1.5 text-xs font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[38px]"
        >
          {isPending ? "Enviando..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
