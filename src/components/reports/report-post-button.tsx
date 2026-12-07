"use client";

import Link from "next/link";
import { useId, useState, useTransition, type FormEvent } from "react";
import { reportPost } from "@/actions/report";
import type { ReportStatusValue } from "@/validators/report";

type ReportPostButtonProps = {
  postId: string;
  isAuthenticated: boolean;
  existingStatus: ReportStatusValue | null;
};

const TOOLTIP_TEXT =
  "Post de mierda: mandalo a Comisarios y lo turbodeleteamos entre todos.";

export function ReportPostButton({
  postId,
  isAuthenticated,
  existingStatus,
}: ReportPostButtonProps) {
  const tooltipId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);
  const [reason, setReason] = useState("");
  const [showAuthNotice, setShowAuthNotice] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reportedMessage, setReportedMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (existingStatus === "OPEN" || reportedMessage) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/comisarios"
          className="inline-flex items-center gap-1.5 rounded-lg border border-accent/50 bg-accent-soft px-2.5 py-1 font-mono text-[11px] font-semibold text-fg transition hover:border-accent"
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
      <span className="inline-flex items-center rounded-lg border border-line bg-surface px-2.5 py-1 font-mono text-[11px] text-muted">
        Absuelto por Comisarios
      </span>
    );
  }

  function handleTriggerClick() {
    setErrorMessage(null);
    setShowTooltip(false);

    if (!isAuthenticated) {
      setShowAuthNotice((prev) => !prev);
      return;
    }

    setShowAuthNotice(false);
    setIsOpen((prev) => !prev);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    startTransition(async () => {
      const result = await reportPost({ postId, reason });

      if (result.requiresAuth) {
        setShowAuthNotice(true);
        setIsOpen(false);
        return;
      }

      if (!result.ok) {
        setErrorMessage(
          result.error ?? "No se pudo enviar la denuncia a Comisarios.",
        );
        return;
      }

      setReportedMessage(result.message ?? "Enviado a Comisarios.");
      setIsOpen(false);
      setReason("");
    });
  }

  return (
    <div className="space-y-2">
      <div
        className="group relative inline-flex items-center gap-1.5"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setShowTooltip(false);
          }
        }}
      >
        <button
          type="button"
          onClick={handleTriggerClick}
          aria-expanded={isOpen}
          aria-describedby={tooltipId}
          className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-medium tracking-wide transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            isOpen
              ? "border-danger/60 bg-danger/10 text-danger"
              : "border-line bg-transparent text-muted hover:border-danger/50 hover:text-danger"
          }`}
        >
          PDM
        </button>

        <button
          type="button"
          onClick={() => setShowTooltip((prev) => !prev)}
          aria-label="Información sobre PDM"
          aria-expanded={showTooltip}
          aria-controls={tooltipId}
          className={`inline-flex h-5 w-5 items-center justify-center rounded-full border font-mono text-[10px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            showTooltip
              ? "border-accent bg-accent-soft text-fg"
              : "border-line bg-surface text-muted hover:border-accent hover:text-fg"
          }`}
        >
          ?
        </button>

        <div
          id={tooltipId}
          role="tooltip"
          className={`pointer-events-none absolute bottom-full left-0 z-30 mb-2 w-64 max-w-[calc(100vw-3rem)] rounded-xl border border-line bg-surface px-3 py-2 font-mono text-[11px] leading-relaxed text-fg shadow-glow transition duration-150 ${
            showTooltip
              ? "visible opacity-100"
              : "invisible opacity-0 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
          }`}
        >
          {TOOLTIP_TEXT}
        </div>
      </div>

      {showAuthNotice && (
        <div
          role="alert"
          className="rounded-lg border border-accent/50 bg-accent-soft px-3 py-2 font-mono text-[11px] text-fg"
        >
          Para mandar un post a Comisarios tenés que iniciar sesión.{" "}
          <Link
            href="/login"
            className="font-semibold text-accent underline underline-offset-2 hover:text-fg"
          >
            Iniciar sesión
          </Link>
        </div>
      )}

      {isOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-2.5 rounded-xl border border-danger/40 bg-bg p-3.5"
        >
          <label
            htmlFor={`report-reason-${postId}`}
            className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-fg"
          >
            Motivo para Comisarios (5 a 200 caracteres)
          </label>
          <input
            id={`report-reason-${postId}`}
            type="text"
            required
            minLength={5}
            maxLength={200}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Ej: Spam, post duplicado o nada que ver con simracing"
            className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-fg placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
          />

          {errorMessage && (
            <p role="alert" className="font-mono text-xs text-danger">
              {errorMessage}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                setErrorMessage(null);
              }}
              disabled={isPending}
              className="rounded-lg border border-line bg-surface-2 px-3 py-1.5 font-mono text-[11px] text-muted transition hover:text-fg disabled:opacity-60"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="rounded-lg border border-danger/60 bg-danger/15 px-3 py-1.5 font-mono text-[11px] font-semibold text-danger transition hover:bg-danger/25 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPending ? "Enviando..." : "Mandar a Comisarios"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
