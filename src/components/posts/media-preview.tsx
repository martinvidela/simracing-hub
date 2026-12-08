import { isSafeHttpUrl } from "@/validators/post";

type MediaPreviewProps = {
  mediaUrl: string | null;
  mediaThumbnailUrl: string | null;
  title: string;
};

const externalLinkClass =
  "inline-flex min-h-[40px] max-w-full min-w-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium text-muted transition-[transform,opacity,color,background-color] duration-150 hover:bg-surface-2/60 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0";

export function MediaPreview({
  mediaUrl,
  mediaThumbnailUrl,
  title,
}: MediaPreviewProps) {
  if (!isSafeHttpUrl(mediaUrl)) {
    return null;
  }

  if (!isSafeHttpUrl(mediaThumbnailUrl)) {
    return (
      <a
        href={mediaUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={externalLinkClass}
      >
        Abrir enlace multimedia ↗
      </a>
    );
  }

  return (
    <a
      href={mediaUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Ver clip en Twitch: ${title}`}
      className="group relative block aspect-video w-full overflow-hidden rounded-xl border border-line bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {/* <img> a propósito: next/image bloquearía subdominios de Twitch no listados. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={mediaThumbnailUrl}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
      />

      <span className="absolute inset-0 flex items-center justify-center bg-black/25 transition-[background-color] duration-150 group-hover:bg-black/10">
        <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/40 bg-black/65 text-white backdrop-blur-sm transition-[border-color,background-color,transform] duration-150 group-hover:border-accent group-hover:bg-accent group-active:scale-[0.98]">
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="currentColor"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
          </svg>
        </span>
      </span>

      <span className="absolute bottom-2 left-2 rounded-md border border-white/25 bg-black/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
        Ver clip en Twitch
      </span>
    </a>
  );
}
