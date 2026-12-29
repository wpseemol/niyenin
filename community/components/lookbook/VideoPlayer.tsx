"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

const HIDE_MS = 2400;

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${rest.toString().padStart(2, "0")}`;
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

function VolumeGlyph({ muted, className }: { muted: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 10v4h3.2L12 18.5V5.5L7.2 10H4z" fill="currentColor" stroke="none" />
      {muted ? <path d="m16 9 5 6M21 9l-5 6" /> : <path d="M16.2 8.8a4.2 4.2 0 0 1 0 6.4M18.6 6.4a7.2 7.2 0 0 1 0 11.2" />}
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

/** Lookbook video player: play, seek, time, volume, and full screen. */
export function VideoPlayer({ src, className }: { src: string; className?: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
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

  function clearHide() {
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
    hideTimer.current = null;
  }

  function reveal(keep = false) {
    setControls(true);
    clearHide();
    if (!keep && videoRef.current && !videoRef.current.paused) {
      hideTimer.current = window.setTimeout(() => setControls(false), HIDE_MS);
    }
  }

  useEffect(() => {
    setPlaying(false);
    setCurrent(0);
    setDuration(0);
    setBuffered(0);
    setFailed(false);
    setControls(true);
  }, [src]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const sync = () => {
      setPlaying(!video.paused && !video.ended);
      setMuted(video.muted || video.volume === 0);
      setVolume(video.volume);
      if (!seeking.current) setCurrent(video.currentTime);
      setDuration(Number.isFinite(video.duration) ? video.duration : 0);
      const ranges = video.buffered;
      setBuffered(ranges.length > 0 ? ranges.end(ranges.length - 1) : 0);
    };

    const events = ["play", "pause", "ended", "timeupdate", "durationchange", "volumechange", "progress", "loadedmetadata"] as const;
    events.forEach((name) => video.addEventListener(name, sync));
    sync();
    return () => events.forEach((name) => video.removeEventListener(name, sync));
  }, [src]);

  useEffect(() => {
    const onFullscreen = () => setFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreen);
      clearHide();
    };
  }, []);

  function togglePlay() {
    const video = videoRef.current;
    if (!video || failed) return;
    if (video.paused || video.ended) {
      if (video.ended) video.currentTime = 0;
      void video.play().catch(() => setFailed(true));
    } else {
      video.pause();
    }
    reveal();
  }

  function seekTo(value: number) {
    const video = videoRef.current;
    if (!video || !Number.isFinite(value)) return;
    const next = Math.min(Math.max(value, 0), duration || 0);
    video.currentTime = next;
    setCurrent(next);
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
    } else if (key === "ArrowLeft") {
      event.preventDefault();
      seekTo(video.currentTime - 5);
      reveal();
    } else if (key === "ArrowRight") {
      event.preventDefault();
      seekTo(video.currentTime + 5);
      reveal();
    } else if (key === "ArrowUp") {
      event.preventDefault();
      setVideoVolume(video.volume + 0.1);
    } else if (key === "ArrowDown") {
      event.preventDefault();
      setVideoVolume(video.volume - 0.1);
    } else if (key === "m" || key === "M") {
      event.preventDefault();
      toggleMute();
    } else if (key === "f" || key === "F") {
      event.preventDefault();
      void toggleFullscreen();
    }
  }

  const progress = duration > 0 ? (current / duration) * 100 : 0;
  const loaded = duration > 0 ? Math.min(100, (buffered / duration) * 100) : 0;
  const showChrome = controls || !playing;

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      role="group"
      aria-label="Video player"
      onKeyDown={onKeyDown}
      onPointerMove={() => reveal()}
      onPointerLeave={() => {
        if (playing) setControls(false);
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
        className={cn("mx-auto w-full bg-black object-contain", fullscreen ? "max-h-full" : "max-h-[inherit]")}
        onClick={togglePlay}
        onError={() => setFailed(true)}
      />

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
              className="absolute inset-0 m-auto grid size-14 cursor-pointer place-items-center rounded-full bg-black/55 text-white shadow-lg transition-colors hover:bg-brand-primary focus-visible:outline-2 focus-visible:outline-white"
            >
              <PlayGlyph className="ml-0.5 size-7" />
            </button>
          )}

          <div
            className={cn(
              "absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-3 pb-2.5 pt-10 transition-opacity",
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
              <button type="button" onClick={togglePlay} aria-label={playing ? "Pause video" : "Play video"} className={controlButton}>
                {playing ? <PauseGlyph className="size-5" /> : <PlayGlyph className="size-5" />}
              </button>
              <p className="min-w-0 px-1 text-xs font-medium tabular-nums text-white">
                {formatTime(current)}
                <span className="text-white/70"> / {formatTime(duration)}</span>
              </p>
              <div className="ml-auto flex items-center gap-1">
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
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
