import { useState } from "react";
import { PlayCircle } from "lucide-react";
import { resolveVideoSource } from "@/lib/media-url";

function withAutoplay(src: string): string {
  const url = new URL(src);
  url.searchParams.set("autoplay", "1");
  return url.toString();
}

export function ModuleVideo({
  videoUrl,
  videoPath,
  previewUrl,
  title,
  onPlay,
}: {
  videoUrl?: string | null | undefined;
  videoPath?: string | null | undefined;
  previewUrl?: string | null | undefined;
  title?: string | null | undefined;
  onPlay?: ((kind: "video" | "embed") => void) | undefined;
}) {
  const [playing, setPlaying] = useState(false);
  const source = resolveVideoSource(videoUrl, videoPath);
  if (!source) return null;

  const label = title?.trim() ? `Vídeo: ${title.trim()}` : "Vídeo do módulo";

  if (source.kind === "file") {
    return (
      <div data-module-video className="mx-auto mb-6 w-full max-w-3xl overflow-hidden rounded-2xl bg-card">
        <video
          controls
          playsInline
          preload="metadata"
          poster={previewUrl ?? undefined}
          className="aspect-video w-full rounded-2xl bg-card object-cover"
          onPlay={() => onPlay?.("video")}
        >
          <source src={source.src} />
        </video>
      </div>
    );
  }

  const thumbnail =
    source.provider === "youtube"
      ? `https://i.ytimg.com/vi/${source.id}/hqdefault.jpg`
      : previewUrl || null;

  return (
    <div
      data-module-video
      className="relative mx-auto mb-6 aspect-video w-full max-w-3xl overflow-hidden rounded-2xl border border-border bg-card"
    >
      {playing ? (
        <iframe
          src={withAutoplay(source.src)}
          title={label}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          className="h-full w-full border-0"
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            setPlaying(true);
            onPlay?.("embed");
          }}
          aria-label={`Reproduzir ${label}`}
          className="group relative flex h-full w-full items-center justify-center bg-card text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {thumbnail ? (
            <img
              src={thumbnail}
              alt={label}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          ) : null}
          <span className="absolute inset-0 flex items-center justify-center bg-background/25 transition-colors group-hover:bg-background/15">
            <PlayCircle className="h-14 w-14 text-primary drop-shadow-md transition-transform group-hover:scale-105" />
          </span>
        </button>
      )}
    </div>
  );
}
