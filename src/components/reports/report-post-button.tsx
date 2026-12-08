"use client";

import Link from "next/link";
import {
  useId,
  useRef,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import { reportPost } from "@/actions/report";
import type { ReportStatusValue } from "@/validators/report";

type ReportPostButtonProps = {
  postId: string;
  isAuthenticated: boolean;
  existingStatus: ReportStatusValue | null;
};

export function ReportPostButton({
  postId,
  isAuthenticated,
  existingStatus,
}: ReportPostButtonProps) {
  const titleId = useId();
  const reasonId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [needsAuth, setNeedsAuth] = useState(!isAuthenticated);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reportedMessage, setReportedMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (existingStatus === "OPEN" || reportedMessage) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/comisarios"
          className="inline-flex min-h-[44px] items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-fg transition-[transform,opacity,background-color] duration-150 hover:bg-surface-2/60 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
        >
          En Comisarios →
        </Link>
        {reportedMessage && (
          <span className="font-mono text-[11px] text-live">
            {reportedMessage}
          </span>
        )}
      </div>
    );
  }

  if (existingStatus === "KEPT") {
    return (
      <span className="inline-flex items-center px-1.5 py-1 text-xs text-muted">
        Absuelto por Comisarios
      </span>
    );
  }

  function openModal() {
    setErrorMessage(null);
    setNeedsAuth(!isAuthenticated);
    dialogRef.current?.showModal();
  }

  function closeModal() {
    if (isPending) {
      return;
    }
    setErrorMessage(null);
    dialogRef.current?.close();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    startTransition(async () => {
      const result = await reportPost({ postId, reason });

      if (result.requiresAuth) {
        setNeedsAuth(true);
        return;
      }

      if (!result.ok) {
        setErrorMessage(
          result.error ?? "No se pudo mandar a Comisarios.",
        );
        return;
      }

      setReason("");
      setErrorMessage(null);
      dialogRef.current?.close();
      setReportedMessage(result.message ?? "Enviado a Comisarios.");
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        title="Post de mierda"
        aria-label="PDM: Post de mierda"
        className="inline-flex min-h-[40px] cursor-pointer items-center rounded-md px-2 py-1 text-xs font-medium tracking-wide text-muted transition-[transform,opacity,color,background-color] duration-150 hover:bg-surface-2/60 hover:text-danger active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0"
      >
        PDM
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          closeModal();
        }}
        onClick={(event) => {
          if (event.target === dialogRef.current) {
            closeModal();
          }
        }}
        className="m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-fg shadow-glow backdrop:bg-black/60"
      >
        <div className="space-y-4 p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6">
          <div className="space-y-1">
            <h2
              id={titleId}
              className="text-lg font-bold tracking-tight text-fg"
            >
              Mandar a Comisarios
            </h2>
            <p className="text-sm text-muted">
              PDM (Post de mierda). Contá por qué lo querés volar.
            </p>
          </div>

          {needsAuth ? (
            <div className="space-y-4">
              <p className="text-sm text-fg">
                Para mandar un post a Comisarios tenés que iniciar sesión.
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-line bg-surface-2 px-4 text-xs font-semibold text-fg transition-[transform,opacity,background-color] duration-150 hover:bg-bg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Cancelar
                </button>
                <Link
                  href="/login"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-accent px-4 text-xs font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Iniciar sesión
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <textarea
                  id={reasonId}
                  rows={3}
                  required
                  minLength={5}
                  maxLength={200}
                  aria-label="Motivo para mandar a Comisarios"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Humo, spam o nada que ver con el grupo"
                  className="min-h-[44px] w-full resize-none rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-base text-fg placeholder:text-muted/75 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
                />
                <div className="flex items-center justify-between gap-2 text-xs text-muted">
                  <span>Entre 5 y 200 caracteres</span>
                  <span className="font-mono tabular-nums">
                    {reason.trim().length}/200
                  </span>
                </div>
              </div>

              {errorMessage && (
                <p role="alert" className="text-xs font-medium text-danger">
                  {errorMessage}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={isPending}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-line bg-surface-2 px-4 text-xs font-semibold text-fg transition-[transform,opacity,background-color] duration-150 hover:bg-bg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl bg-accent px-4 text-xs font-semibold text-on-accent transition-[transform,opacity,background-color] duration-150 hover:bg-accent/85 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isPending ? "Enviando..." : "Mandar a Comisarios"}
                </button>
              </div>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}
