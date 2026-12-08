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
    <div className="flex flex-col items-end gap-1">
      {!confirming ? (
        <button
          type="button"
          onClick={() => {
            setErrorMessage(null);
            setConfirming(true);
          }}
          className="inline-flex min-h-[44px] cursor-pointer items-center rounded-md px-1.5 py-1 text-xs font-medium text-muted transition-[transform,opacity,color] duration-150 hover:text-danger active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
        >
          Borrar
        </button>
      ) : (
        <div className="inline-flex items-center gap-2">
          <button
            type="button"
            onClick={handleConfirmDelete}
            disabled={isPending}
            className="inline-flex min-h-[44px] cursor-pointer items-center rounded-md px-1.5 py-1 text-xs font-semibold text-danger transition-[transform,opacity] duration-150 hover:opacity-80 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0"
          >
            {isPending ? "Borrando..." : "Confirmar"}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={isPending}
            className="inline-flex min-h-[44px] cursor-pointer items-center rounded-md px-1.5 py-1 text-xs text-muted transition-[transform,opacity,color] duration-150 hover:text-fg active:scale-[0.98] disabled:opacity-60 sm:min-h-0"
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
