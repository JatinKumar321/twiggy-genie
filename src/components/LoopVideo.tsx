"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

export function LoopVideo({
  src,
  poster,
  label,
  className = "",
  showControl = false,
}: {
  src: string;
  poster: string;
  label: string;
  className?: string;
  showControl?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  const tryPlay = () => {
    const video = ref.current;
    if (!video) return;
    // Explicitly enforce DOM muted property (React SSR quirk can omit `muted` attribute, blocking autoplay)
    video.muted = true;
    video.defaultMuted = true;
    void video
      .play()
      .then(() => setPlaying(true))
      .catch(() => setPlaying(false));
  };

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      if (media.matches) {
        video.pause();
        setPlaying(false);
      } else {
        tryPlay();
      }
    };
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const toggle = () => {
    const video = ref.current;
    if (!video) return;
    if (video.paused) {
      tryPlay();
    } else {
      video.pause();
      setPlaying(false);
    }
  };

  return (
    <div className="relative size-full">
      <video
        ref={ref}
        src={src}
        poster={poster}
        aria-label={label}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onCanPlay={() => {
          const media = window.matchMedia("(prefers-reduced-motion: reduce)");
          if (!media.matches && ref.current?.paused) {
            tryPlay();
          }
        }}
        className={className}
      />
      {showControl && (
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause video" : "Play video"}
          className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-full bg-ink/60 text-cream backdrop-blur transition hover:bg-ink/80"
        >
          {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
        </button>
      )}
    </div>
  );
}
