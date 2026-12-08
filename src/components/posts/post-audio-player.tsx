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
    <div className="mt-3 min-w-0 space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs text-muted">
        <span>Audio del piloto</span>
        {typeof audioDurationSec === "number" && audioDurationSec > 0 && (
          <span className="font-mono tabular-nums text-muted">
            {audioDurationSec} s
          </span>
        )}
      </div>
      <audio controls preload="none" src={audioUrl} className="w-full" />
    </div>
  );
}
