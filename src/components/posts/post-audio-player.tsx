"use client";

import { isSafeHttpUrl } from "@/validators/post";

interface PostAudioPlayerProps {
  audioUrl: string | null;
  audioDurationSec: number | null;
}

export function PostAudioPlayer({
  audioUrl,
  audioDurationSec,
}: PostAudioPlayerProps) {
  if (!isSafeHttpUrl(audioUrl)) {
    return null;
  }

  return (
    <div
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      className="mt-3 flex min-w-0 items-center gap-2.5"
    >
      <audio
        controls
        preload="none"
        src={audioUrl}
        className="h-10 min-w-0 flex-1"
      />
      {typeof audioDurationSec === "number" && audioDurationSec > 0 && (
        <span className="shrink-0 font-mono text-xs tabular-nums text-muted">
          {`${audioDurationSec}s`}
        </span>
      )}
    </div>
  );
}
