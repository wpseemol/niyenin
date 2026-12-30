"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type CameraStatus = "idle" | "ready" | "blocked";

/** Host camera preview. Stops the tracks when the preview unmounts. */
export function HostCamera({
  enabled,
  className,
  onStream,
}: {
  enabled: boolean;
  className?: string;
  onStream?: (stream: MediaStream | null) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const onStreamRef = useRef(onStream);
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [cameraOn, setCameraOn] = useState(true);
  const [micOn, setMicOn] = useState(true);

  useEffect(() => {
    onStreamRef.current = onStream;
  }, [onStream]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const video = videoRef.current;
    navigator.mediaDevices
      ?.getUserMedia({ video: true, audio: true })
      .then((media) => {
        if (cancelled) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = media;
        if (video) video.srcObject = media;
        setStatus("ready");
        onStreamRef.current?.(media);
      })
      .catch(() => {
        if (!cancelled) {
          setStatus("blocked");
          onStreamRef.current?.(null);
        }
      });
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (video) video.srcObject = null;
      onStreamRef.current?.(null);
    };
  }, [enabled]);

  function toggle(kind: "video" | "audio") {
    const stream = streamRef.current;
    if (!stream) return;
    const track = kind === "video" ? stream.getVideoTracks()[0] : stream.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    if (kind === "video") setCameraOn(track.enabled);
    else setMicOn(track.enabled);
  }

  return (
    <div className={cn("relative overflow-hidden rounded-2xl bg-black", className)}>
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        className={cn("size-full object-cover", (!cameraOn || status !== "ready") && "opacity-0")}
      />
      {status !== "ready" || !cameraOn ? (
        <div className="absolute inset-0 grid place-items-center bg-[#002603] px-6 text-center text-white">
          <div>
            <p className="text-lg font-semibold">
              {status === "blocked" ? "Camera is off" : cameraOn ? "Opening the camera…" : "Camera paused"}
            </p>
            <p className="mt-2 text-sm text-white/70">
              {status === "blocked"
                ? "Allow the camera to record this stage. You can still go live without it."
                : "This is the picture from your camera."}
            </p>
          </div>
        </div>
      ) : null}
      {status === "ready" && (
        <div className="absolute right-3 top-3 flex gap-2">
          <button
            type="button"
            onClick={() => toggle("video")}
            className="rounded-full bg-black/65 px-3 py-1.5 text-xs font-semibold text-white hover:bg-black/80"
          >
            {cameraOn ? "Camera on" : "Camera off"}
          </button>
          <button
            type="button"
            onClick={() => toggle("audio")}
            className="rounded-full bg-black/65 px-3 py-1.5 text-xs font-semibold text-white hover:bg-black/80"
          >
            {micOn ? "Mic on" : "Mic off"}
          </button>
        </div>
      )}
    </div>
  );
}
