"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

const HIDE_MS = 2400;
const SKIP_SECONDS = 10;
const QUALITY_STEPS = [1080, 720, 480, 360];

type QualityChoice = "auto" | number;
type MenuName = "captions" | "quality" | null;

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${rest.toString().padStart(2, "0")}`;
}

function finiteDuration(value: number) {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function qualityLabel(height: number) {
  return height > 0 ? `${height}p` : "Auto";
}

function PlayGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <path fill="currentColor" d="M8 5.5v13l11-6.5z" />
    </svg>
  );
}

function PauseGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <path fill="currentColor" d="M7 5h3.5v14H7zm6.5 0H17v14h-3.5z" />
    </svg>
  );
}

function SkipGlyph({ forward, className }: { forward: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {forward ? (
        <>
          <path d="M5 6.5v11l8-5.5z" fill="currentColor" stroke="none" />
          <path d="M14 6.5v11" />
        </>
      ) : (
        <>
          <path d="M19 6.5v11l-8-5.5z" fill="currentColor" stroke="none" />
          <path d="M10 6.5v11" />
        </>
      )}
    </svg>
  );
}

function VolumeGlyph({ muted, className }: { muted: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 10v4h3.2L12 18.5V5.5L7.2 10H4z" fill="currentColor" stroke="none" />
      {muted ? <path d="m16 9 5 6M21 9l-5 6" /> : <path d="M16.2 8.8a4.2 4.2 0 0 1 0 6.4M18.6 6.4a7.2 7.2 0 0 1 0 11.2" />}
    </svg>
  );
}

function CaptionGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M7 12h3M14 12h3M7 15h10" />
    </svg>
  );
}

function FullscreenGlyph({ exit, className }: { exit: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {exit ? (
        <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
      ) : (
        <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
      )}
    </svg>
  );
}

const controlButton =
  "grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white";

const menuClass =
  "absolute bottom-12 right-0 z-20 min-w-40 rounded-lg border border-white/15 bg-black/90 p-1.5 text-left shadow-lg";

/** Lookbook video player: play, skip, seek, captions, quality, volume, and full screen. */
export function VideoPlayer({ src, className }: { src: string; className?: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hideTimer = useRef<number | null>(null);
  const seeking = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [controls, setControls] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [menu, setMenu] = useState<MenuName>(null);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [captionCount, setCaptionCount] = useState(0);
  const [captionText, setCaptionText] = useState("");
  const [nativeWidth, setNativeWidth] = useState(0);
  const [nativeHeight, setNativeHeight] = useState(0);
  const [quality, setQuality] = useState<QualityChoice>("auto");

  const qualityChoices = useMemo(() => {
    const steps = QUALITY_STEPS.filter((step) => nativeHeight === 0 || step < nativeHeight);
    if (nativeHeight > 0 && !steps.includes(nativeHeight)) steps.unshift(nativeHeight);
    return steps;
  }, [nativeHeight]);

  const usingCanvas = quality !== "auto" && nativeHeight > 0 && quality < nativeHeight;
  const checkedQuality = nativeHeight > 0 ? qualityLabel(nativeHeight) : "Checking";

  function clearHide() {
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
    hideTimer.current = null;
  }

  function reveal(keep = false) {
    setControls(true);
    clearHide();
    if (!keep && !menu && videoRef.current && !videoRef.current.paused) {
      hideTimer.current = window.setTimeout(() => setControls(false), HIDE_MS);
    }
  }

  function readCaptions(video: HTMLVideoElement) {
    const tracks = [...video.textTracks].filter((track) => track.kind === "subtitles" || track.kind === "captions");
    setCaptionCount(tracks.length);
    const lines = tracks.flatMap((track) => {
      if (track.mode !== "showing" || !track.activeCues) return [];
      return [...track.activeCues].map((cue) => ("text" in cue ? String(cue.text) : "")).filter(Boolean);
    });
    setCaptionText(lines.join("\n"));
  }

  function applyCaptions(video: HTMLVideoElement, on: boolean) {
    for (const track of video.textTracks) {
      if (track.kind === "subtitles" || track.kind === "captions") track.mode = on ? "showing" : "hidden";
    }
    readCaptions(video);
  }

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const sync = () => {
      setPlaying(!video.paused && !video.ended);
      setMuted(video.muted || video.volume === 0);
      setVolume(video.volume);
      if (!seeking.current) setCurrent(video.currentTime);
      setDuration(finiteDuration(video.duration));
      const ranges = video.buffered;
      setBuffered(ranges.length > 0 ? ranges.end(ranges.length - 1) : 0);
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        setNativeWidth(video.videoWidth);
        setNativeHeight(video.videoHeight);
      }
      readCaptions(video);
    };

    const events = [
      "play",
      "pause",
      "ended",
      "timeupdate",
      "durationchange",
      "volumechange",
      "progress",
      "loadedmetadata",
      "cuechange",
    ] as const;
    events.forEach((name) => video.addEventListener(name, sync));
    video.textTracks.addEventListener("addtrack", sync);
    video.textTracks.addEventListener("cuechange", sync);

    // Camera recordings are often WebM with duration Infinity, so the bar stays at 0:00 until this seek.
    const recoverDuration = () => {
      if (video.duration !== Infinity) return;
      const restore = video.currentTime;
      const finish = () => {
        video.removeEventListener("timeupdate", finish);
        if (!Number.isFinite(video.duration)) return;
        video.currentTime = restore;
        sync();
      };
      video.addEventListener("timeupdate", finish);
      try {
        video.currentTime = Number.MAX_SAFE_INTEGER;
      } catch {
        video.removeEventListener("timeupdate", finish);
      }
    };
    video.addEventListener("loadedmetadata", recoverDuration);
    sync();
    recoverDuration();
    return () => {
      events.forEach((name) => video.removeEventListener(name, sync));
      video.removeEventListener("loadedmetadata", recoverDuration);
      video.textTracks.removeEventListener("addtrack", sync);
      video.textTracks.removeEventListener("cuechange", sync);
    };
  }, [src]);

  useEffect(() => {
    const onFullscreen = () => setFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreen);
      clearHide();
    };
  }, []);

  useEffect(() => {
    if (!usingCanvas) return;
    let frame = 0;
    const draw = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.videoWidth > 0 && video.videoHeight > 0 && typeof quality === "number") {
        const scale = Math.min(1, quality / video.videoHeight);
        const displayWidth = canvas.clientWidth || video.clientWidth || video.videoWidth;
        const displayHeight = canvas.clientHeight || video.clientHeight || video.videoHeight;
        // Draw below the on-screen size so 480p and 360p stay softer after the canvas is stretched back.
        const width = Math.max(2, Math.round(Math.min(video.videoWidth * scale, displayWidth * scale)));
        const height = Math.max(2, Math.round(Math.min(video.videoHeight * scale, displayHeight * scale)));
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        const context = canvas.getContext("2d");
        if (context) {
          context.imageSmoothingEnabled = true;
          context.imageSmoothingQuality = scale < 0.7 ? "low" : "medium";
          context.drawImage(video, 0, 0, width, height);
        }
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [usingCanvas, quality, src]);

  function togglePlay() {
    const video = videoRef.current;
    if (!video || failed) return;
    if (video.paused || video.ended) {
      if (video.ended) video.currentTime = 0;
      void video.play().catch(() => setFailed(true));
    } else {
      video.pause();
    }
    setMenu(null);
    reveal();
  }

  function seekTo(value: number) {
    const video = videoRef.current;
    if (!video || !Number.isFinite(value)) return;
    const next = Math.min(Math.max(value, 0), duration || finiteDuration(video.duration));
    video.currentTime = next;
    setCurrent(next);
  }

  function skip(delta: number) {
    const video = videoRef.current;
    if (!video) return;
    seekTo(video.currentTime + delta);
    setMenu(null);
    reveal();
  }

  function setVideoVolume(value: number) {
    const video = videoRef.current;
    if (!video) return;
    const next = Math.min(Math.max(value, 0), 1);
    video.volume = next;
    video.muted = next === 0;
    reveal(true);
  }

  function toggleMute() {
    const video = videoRef.current;
    if (!video) return;
    if (video.muted || video.volume === 0) {
      video.muted = false;
      if (video.volume === 0) video.volume = 1;
    } else {
      video.muted = true;
    }
    reveal(true);
  }

  function toggleCaptions() {
    const video = videoRef.current;
    if (!video) return;
    setMenu("captions");
    if (captionCount === 0) {
      setCaptionsOn(false);
      reveal(true);
      return;
    }
    const next = !captionsOn;
    setCaptionsOn(next);
    applyCaptions(video, next);
    reveal(true);
  }

  function chooseQuality(next: QualityChoice) {
    setQuality(next);
    setMenu(null);
    reveal(true);
  }

  async function toggleFullscreen() {
    const root = rootRef.current;
    const video = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!root || !video) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (root.requestFullscreen) await root.requestFullscreen();
      else video.webkitEnterFullscreen?.();
    } catch {
      video.webkitEnterFullscreen?.();
    }
    reveal(true);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const video = videoRef.current;
    if (!video) return;
    const key = event.key;
    if (key === " " || key === "k" || key === "K") {
      event.preventDefault();
      togglePlay();
    } else if (key === "ArrowLeft" || key === "j" || key === "J") {
      event.preventDefault();
      skip(key === "ArrowLeft" ? -5 : -SKIP_SECONDS);
    } else if (key === "ArrowRight" || key === "l" || key === "L") {
      event.preventDefault();
      skip(key === "ArrowRight" ? 5 : SKIP_SECONDS);
    } else if (key === "ArrowUp") {
      event.preventDefault();
      setVideoVolume(video.volume + 0.1);
    } else if (key === "ArrowDown") {
      event.preventDefault();
      setVideoVolume(video.volume - 0.1);
    } else if (key === "m" || key === "M") {
      event.preventDefault();
      toggleMute();
    } else if (key === "c" || key === "C") {
      event.preventDefault();
      toggleCaptions();
    } else if (key === "f" || key === "F") {
      event.preventDefault();
      void toggleFullscreen();
    } else if (key === "Escape") {
      setMenu(null);
    }
  }

  const progress = duration > 0 ? (current / duration) * 100 : 0;
  const loaded = duration > 0 ? Math.min(100, (buffered / duration) * 100) : 0;
  const showChrome = controls || !playing || menu !== null;

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      role="group"
      aria-label="Video player"
      onKeyDown={onKeyDown}
      onPointerMove={() => reveal()}
      onPointerLeave={() => {
        if (playing && !menu) setControls(false);
      }}
      className={cn(
        "relative overflow-hidden bg-black outline-none focus-visible:ring-2 focus-visible:ring-brand-primary",
        fullscreen ? "flex h-screen w-screen max-h-none items-center justify-center" : className,
      )}
    >
      <video
        ref={videoRef}
        src={src}
        playsInline
        preload="metadata"
        className={cn("mx-auto w-full bg-black object-contain", fullscreen ? "max-h-full" : "max-h-[inherit]", usingCanvas && "opacity-0")}
        onClick={togglePlay}
        onError={() => setFailed(true)}
      />
      {usingCanvas && (
        <canvas
          ref={canvasRef}
          aria-hidden
          onClick={togglePlay}
          className="absolute inset-0 h-full w-full object-contain"
        />
      )}
      {captionsOn && captionText && (
        <p className="pointer-events-none absolute inset-x-4 bottom-20 z-10 whitespace-pre-line text-center text-sm font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
          {captionText}
        </p>
      )}

      {failed ? (
        <p className="absolute inset-0 grid place-items-center bg-black/70 px-4 text-center text-sm text-white">
          This video could not be played.
        </p>
      ) : (
        <>
          {!playing && (
            <button
              type="button"
              onClick={togglePlay}
              aria-label="Play video"
              className="absolute inset-0 z-10 m-auto grid size-14 cursor-pointer place-items-center rounded-full bg-black/55 text-white shadow-lg transition-colors hover:bg-brand-primary focus-visible:outline-2 focus-visible:outline-white"
            >
              <PlayGlyph className="ml-0.5 size-7" />
            </button>
          )}

          <div
            className={cn(
              "absolute inset-x-0 bottom-0 z-10 bg-linear-to-t from-black/85 via-black/55 to-transparent px-3 pt-10 transition-opacity",
              fullscreen ? "pb-4" : "pb-2.5",
              showChrome ? "opacity-100" : "pointer-events-none opacity-0",
            )}
            onPointerDown={() => reveal(true)}
            onPointerUp={() => reveal()}
          >
            <label className="relative mb-1.5 block h-4 cursor-pointer">
              <span className="sr-only">Seek</span>
              <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-white/25">
                <span className="absolute inset-y-0 left-0 bg-white/35" style={{ width: `${loaded}%` }} />
                <span className="absolute inset-y-0 left-0 bg-brand-primary" style={{ width: `${progress}%` }} />
              </span>
              <input
                type="range"
                min={0}
                max={duration || 0}
                step={0.05}
                value={Math.min(current, duration || 0)}
                aria-valuetext={`${formatTime(current)} of ${formatTime(duration)}`}
                disabled={!duration}
                onPointerDown={() => {
                  seeking.current = true;
                  reveal(true);
                }}
                onPointerUp={() => {
                  seeking.current = false;
                  reveal();
                }}
                onChange={(event) => seekTo(Number(event.target.value))}
                className="absolute inset-0 w-full cursor-pointer appearance-none bg-transparent accent-brand-primary disabled:cursor-default [&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
              />
            </label>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={playing ? "Pause video" : "Play video"}
                className={controlButton}
              >
                {playing ? <PauseGlyph className="size-5" /> : <PlayGlyph className="size-5" />}
              </button>
              <button
                type="button"
                onClick={() => skip(-SKIP_SECONDS)}
                aria-label={`Back ${SKIP_SECONDS} seconds`}
                className={cn(controlButton, "hidden sm:grid")}
              >
                <SkipGlyph forward={false} className="size-5" />
              </button>
              <button
                type="button"
                onClick={() => skip(SKIP_SECONDS)}
                aria-label={`Forward ${SKIP_SECONDS} seconds`}
                className={cn(controlButton, "hidden sm:grid")}
              >
                <SkipGlyph forward className="size-5" />
              </button>
              <p className="min-w-0 px-1 text-xs font-medium tabular-nums text-white">
                {formatTime(current)}
                <span className="text-white/70"> / {formatTime(duration)}</span>
              </p>
              <div className="relative ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={toggleCaptions}
                  aria-label={captionCount > 0 && captionsOn ? "Turn subtitles off" : "Subtitles"}
                  aria-pressed={captionCount > 0 && captionsOn}
                  aria-expanded={menu === "captions"}
                  className={cn(controlButton, captionsOn && "bg-white/15 text-brand-primary")}
                >
                  <CaptionGlyph className="size-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenu((open) => (open === "quality" ? null : "quality"));
                    reveal(true);
                  }}
                  aria-label={`Video quality, checked ${checkedQuality}`}
                  aria-expanded={menu === "quality"}
                  className="h-9 shrink-0 cursor-pointer rounded-full px-2 text-xs font-semibold text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
                >
                  {quality === "auto" ? checkedQuality : qualityLabel(quality)}
                </button>
                <button type="button" onClick={toggleMute} aria-label={muted ? "Unmute video" : "Mute video"} className={controlButton}>
                  <VolumeGlyph muted={muted} className="size-5" />
                </button>
                <label className="hidden w-16 sm:block">
                  <span className="sr-only">Volume</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={muted ? 0 : volume}
                    onChange={(event) => setVideoVolume(Number(event.target.value))}
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/30 accent-brand-primary [&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  aria-label={fullscreen ? "Exit full screen" : "Full screen"}
                  className={controlButton}
                >
                  <FullscreenGlyph exit={fullscreen} className="size-5" />
                </button>

                {menu === "captions" && (
                  <div className={menuClass} role="menu" aria-label="Subtitles">
                    <p className="px-2 py-1.5 text-xs leading-5 text-white/80">
                      {captionCount > 0
                        ? captionsOn
                          ? "Subtitles are on."
                          : "Subtitles are off."
                        : "This video has no subtitles."}
                    </p>
                    {captionCount > 0 && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={toggleCaptions}
                        className="block w-full cursor-pointer rounded-md px-2 py-1.5 text-left text-xs font-medium text-white hover:bg-white/10"
                      >
                        {captionsOn ? "Turn off" : "Turn on"}
                      </button>
                    )}
                  </div>
                )}

                {menu === "quality" && (
                  <div className={menuClass} role="menu" aria-label="Video quality">
                    <p className="px-2 py-1.5 text-xs leading-5 text-white/80">
                      {nativeHeight > 0
                        ? `Checked ${nativeWidth} × ${nativeHeight}.`
                        : "Checking video quality…"}
                    </p>
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={quality === "auto"}
                      onClick={() => chooseQuality("auto")}
                      className={cn(
                        "flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-left text-xs font-medium text-white hover:bg-white/10",
                        quality === "auto" && "text-brand-primary",
                      )}
                    >
                      Auto
                      {quality === "auto" && <span aria-hidden>✓</span>}
                    </button>
                    {qualityChoices.map((step) => (
                      <button
                        key={step}
                        type="button"
                        role="menuitemradio"
                        aria-checked={quality === step}
                        onClick={() => chooseQuality(step)}
                        className={cn(
                          "flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-left text-xs font-medium text-white hover:bg-white/10",
                          quality === step && "text-brand-primary",
                        )}
                      >
                        {qualityLabel(step)}
                        {step === nativeHeight ? " · original" : " · lower"}
                        {quality === step && <span aria-hidden>✓</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
