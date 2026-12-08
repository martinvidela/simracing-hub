"use client";

import { useRef } from "react";
import { isSafeHttpUrl } from "@/validators/post";

interface PostImageProps {
  imageUrl: string | null;
  alt: string;
  className?: string;
}

export function PostImage({
  imageUrl,
  alt,
  className = "mt-3",
}: PostImageProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  if (!isSafeHttpUrl(imageUrl)) {
    return null;
  }

  function closeDialog() {
    dialogRef.current?.close();
  }

  return (
    <>
      <button
        type="button"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          dialogRef.current?.showModal();
        }}
        aria-label={`Ampliar imagen: ${alt}`}
        className={`relative z-10 block max-w-full cursor-zoom-in rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          alt={alt}
          loading="lazy"
          decoding="async"
          className="max-h-[420px] w-auto max-w-full rounded-lg border border-line object-contain sm:max-h-[500px]"
        />
      </button>

      <dialog
        ref={dialogRef}
        aria-label={`Imagen ampliada: ${alt}`}
        onPointerDown={(event) => event.stopPropagation()}
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}
        onClick={(event) => {
          event.stopPropagation();
          if (event.target === dialogRef.current) {
            closeDialog();
          }
        }}
        className="m-auto max-h-dvh max-w-dvw bg-transparent p-0 text-fg backdrop:bg-black/85"
      >
        <div
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeDialog();
            }
          }}
          className="relative flex min-h-dvh w-dvw items-center justify-center p-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6"
        >
          <button
            type="button"
            onClick={closeDialog}
            aria-label="Cerrar imagen"
            title="Cerrar"
            className="fixed top-[calc(0.75rem+env(safe-area-inset-top))] right-[calc(0.75rem+env(safe-area-inset-right))] z-20 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-black/75 text-lg font-medium text-white transition-[transform,opacity,background-color] duration-150 hover:bg-black active:scale-[0.96] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:top-5 sm:right-5"
          >
            ×
          </button>

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt={alt}
            className="max-h-[90dvh] max-w-[92vw] rounded-lg object-contain"
          />
        </div>
      </dialog>
    </>
  );
}
