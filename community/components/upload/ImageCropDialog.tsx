"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { prepareImage, type CropArea } from "@/lib/prepareImage";
import { btnOutline, btnPrimary } from "@/lib/ui";

type AspectChoice = { id: string; label: string; ratio: number | null };

const POST_ASPECTS: AspectChoice[] = [
  { id: "original", label: "Original", ratio: null },
  { id: "square", label: "1:1", ratio: 1 },
  { id: "portrait", label: "4:5", ratio: 4 / 5 },
  { id: "wide", label: "16:9", ratio: 16 / 9 },
];

export function ImageCropDialog({
  file,
  title,
  square,
  maxEdge,
  maxBytes,
  minEdge,
  onCancel,
  onConfirm,
}: {
  file: File;
  title: string;
  /** Profile photos stay square. */
  square?: boolean;
  maxEdge: number;
  maxBytes: number;
  minEdge: number;
  onCancel: () => void;
  onConfirm: (file: File) => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  const [natural, setNatural] = useState({ width: 0, height: 0 });
  const [aspectId, setAspectId] = useState(square ? "square" : "original");
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [quality, setQuality] = useState(0.88);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState({ width: 0, height: 0 });

  useEffect(() => () => URL.revokeObjectURL(url), [url]);

  useEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const update = () => setStage({ width: node.clientWidth, height: node.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [url]);

  const aspect = square
    ? 1
    : (POST_ASPECTS.find((item) => item.id === aspectId)?.ratio ??
      (natural.height > 0 ? natural.width / natural.height : 1));

  const frame = useMemo(() => {
    if (!stage.width || !stage.height) return { width: 0, height: 0 };
    const maxW = stage.width;
    const maxH = stage.height;
    if (maxW / maxH > aspect) return { width: maxH * aspect, height: maxH };
    return { width: maxW, height: maxW / aspect };
  }, [aspect, stage]);

  const scale = useMemo(() => {
    if (!natural.width || !frame.width) return 1;
    return Math.max(frame.width / natural.width, frame.height / natural.height) * zoom;
  }, [frame, natural, zoom]);

  function clamp(next: { x: number; y: number }, nextScale = scale) {
    const width = natural.width * nextScale;
    const height = natural.height * nextScale;
    return {
      x: Math.min(0, Math.max(frame.width - width, next.x)),
      y: Math.min(0, Math.max(frame.height - height, next.y)),
    };
  }

  function center(nextZoom = zoom) {
    if (!frame.width || !natural.width) return;
    const nextScale = Math.max(frame.width / natural.width, frame.height / natural.height) * nextZoom;
    const width = natural.width * nextScale;
    const height = natural.height * nextScale;
    setOffset(clamp({ x: (frame.width - width) / 2, y: (frame.height - height) / 2 }, nextScale));
  }

  const placed = natural.width && frame.width ? clamp(offset) : offset;

  function cropArea(): CropArea {
    return {
      x: Math.max(0, -placed.x / scale),
      y: Math.max(0, -placed.y / scale),
      width: Math.min(natural.width, frame.width / scale),
      height: Math.min(natural.height, frame.height / scale),
    };
  }

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const prepared = await prepareImage(file, cropArea(), { maxEdge, maxBytes, minEdge, quality });
      onConfirm(prepared);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not prepare the image");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-90 grid place-items-center bg-black/50 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="crop-title" className="w-full max-w-lg rounded-xl border border-border-default bg-bg-surface p-5 shadow-xl">
        <h2 id="crop-title" className="text-lg font-semibold">
          {title}
        </h2>
        <p className="mt-1 text-sm text-text-secondary">
          {square ? "Profile photos stay square. Drag to place the face, then set the quality." : "Drag to place the photo, then crop and set the quality."}
        </p>

        {!square && (
          <div className="mt-3 flex flex-wrap gap-2">
            {POST_ASPECTS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setAspectId(item.id);
                  setZoom(1);
                }}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                  aspectId === item.id ? "border-brand-primary bg-brand-tint text-brand-primary" : "border-border-default text-text-secondary"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        <div ref={stageRef} className="relative mt-4 h-72 overflow-hidden rounded-lg bg-bg-subtle">
          <div
            className="absolute overflow-hidden rounded-md border-2 border-white shadow"
            style={{
              width: frame.width,
              height: frame.height,
              left: (stage.width - frame.width) / 2,
              top: (stage.height - frame.height) / 2,
            }}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { x: event.clientX, y: event.clientY, ox: placed.x, oy: placed.y };
            }}
            onPointerMove={(event) => {
              if (!drag.current) return;
              setOffset(
                clamp({
                  x: drag.current.ox + (event.clientX - drag.current.x),
                  y: drag.current.oy + (event.clientY - drag.current.y),
                }),
              );
            }}
            onPointerUp={() => {
              drag.current = null;
            }}
          >
            {url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={url}
                alt=""
                draggable={false}
                onLoad={(event) => {
                  const width = event.currentTarget.naturalWidth;
                  const height = event.currentTarget.naturalHeight;
                  setNatural({ width, height });
                }}
                className="absolute max-w-none select-none"
                style={{
                  width: natural.width * scale,
                  height: natural.height * scale,
                  left: placed.x,
                  top: placed.y,
                }}
              />
            )}
          </div>
        </div>

        <label className="mt-4 block text-sm">
          <span className="font-medium">Zoom</span>
          <input
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(event) => {
              const next = Number(event.target.value);
              setZoom(next);
              center(next);
            }}
            className="mt-1 w-full accent-brand-primary"
          />
        </label>
        <label className="mt-3 block text-sm">
          <span className="flex justify-between font-medium">
            Quality
            <span className="tabular-nums text-text-secondary">{Math.round(quality * 100)}%</span>
          </span>
          <input
            type="range"
            min={0.6}
            max={0.95}
            step={0.01}
            value={quality}
            onChange={(event) => setQuality(Number(event.target.value))}
            className="mt-1 w-full accent-brand-primary"
          />
          <span className="mt-1 block text-xs text-text-secondary">Lower quality makes a smaller file. 88% stays sharp for most photos.</span>
        </label>

        {error && (
          <p role="alert" className="mt-3 text-sm text-error">
            {error}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className={btnOutline}>
            Cancel
          </button>
          <button type="button" disabled={busy || !natural.width} onClick={() => void confirm()} className={btnPrimary}>
            {busy ? "Preparing…" : "Use photo"}
          </button>
        </div>
      </div>
    </div>
  );
}
