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
          className="rounded-lg border border-line bg-surface-2 px-2.5 py-1 font-mono text-[11px] font-semibold text-muted transition hover:border-danger/60 hover:text-danger focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Borrar
        </button>
      ) : (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleConfirmDelete}
            disabled={isPending}
            className="rounded-lg border border-danger/60 bg-danger/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-danger transition hover:bg-danger/20 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? "Borrando..." : "Confirmar"}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={isPending}
            className="rounded-lg border border-line bg-surface-2 px-2.5 py-1 font-mono text-[11px] text-muted transition hover:text-fg disabled:opacity-60"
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
