"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deletePost } from "@/actions/post";

type DeletePostButtonProps = {
  postId: string;
  redirectToHome?: boolean;
};

export function DeletePostButton({
  postId,
  redirectToHome = false,
}: DeletePostButtonProps) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleConfirmDelete() {
    setErrorMessage(null);

    startTransition(async () => {
      const result = await deletePost(postId);

      if (!result.ok) {
        setErrorMessage(result.error ?? "No se pudo borrar la publicación.");
        setConfirming(false);
        return;
      }

      if (redirectToHome) {
        router.push("/");
        router.refresh();
      }
    });
  }

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      {!confirming ? (
        <button
          type="button"
          onClick={() => {
            setErrorMessage(null);
            setConfirming(true);
          }}
          aria-label="Borrar post"
          title="Borrar post"
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-md p-2 -mr-2 text-muted transition-[transform,opacity,color] duration-150 hover:text-danger active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:min-w-0"
        >
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M3 6h18" />
            <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
            <path d="M10 11v6" />
            <path d="M14 11v6" />
          </svg>
        </button>
      ) : (
        <div className="inline-flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleConfirmDelete}
            disabled={isPending}
            className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-md px-1.5 py-1 text-xs font-semibold text-danger transition-[transform,opacity] duration-150 hover:opacity-80 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0"
          >
            {isPending ? "Borrando..." : "Confirmar"}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={isPending}
            className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-md px-1.5 py-1 text-xs text-muted transition-[transform,opacity,color] duration-150 hover:text-fg active:scale-[0.98] disabled:opacity-60 sm:min-h-0"
          >
            Cancelar
          </button>
        </div>
      )}

      {errorMessage && (
        <p role="alert" className="font-mono text-[11px] text-danger">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
