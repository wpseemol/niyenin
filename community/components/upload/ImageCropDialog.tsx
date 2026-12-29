"use client";

import {
    useEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
    type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import {
    estimatePreparedSize,
    prepareImage,
    type CropArea,
} from "@/lib/prepareImage";
import { btnOutline, btnPrimary } from "@/lib/ui";

type AspectChoice = { id: string; label: string; ratio: number | null };

const POST_ASPECTS: AspectChoice[] = [
    { id: "original", label: "Original", ratio: null },
    { id: "square", label: "Square", ratio: 1 },
    { id: "portrait", label: "Portrait", ratio: 4 / 5 },
    { id: "wide", label: "Wide", ratio: 16 / 9 },
];

const QUALITY = [
    { id: "sharp", label: "Sharp", value: 0.92 },
    { id: "balanced", label: "Balanced", value: 0.84 },
    { id: "smaller", label: "Smaller", value: 0.7 },
] as const;

const RANGE =
    "h-8 min-w-0 flex-1 cursor-pointer appearance-none bg-transparent " +
    "[&::-webkit-slider-runnable-track]:h-[3px] [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-[linear-gradient(to_right,var(--text-primary)_var(--fill),var(--border-default)_var(--fill))] " +
    "[&::-webkit-slider-thumb]:mt-[-6.5px] [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-border-default [&::-webkit-slider-thumb]:bg-bg-surface [&::-webkit-slider-thumb]:shadow-sm " +
    "[&::-moz-range-track]:h-[3px] [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-border-default " +
    "[&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-border-default [&::-moz-range-thumb]:bg-bg-surface";

function fillStyle(value: number, min: number, max: number) {
    const fill = ((value - min) / (max - min)) * 100;
    return { "--fill": `${fill}%` } as CSSProperties;
}

function formatBytes(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function ShapeMark({ ratio }: { ratio: number | null }) {
    const width = ratio == null ? 18 : ratio >= 1 ? 20 : 13;
    const height =
        ratio == null
            ? 13
            : ratio >= 1
              ? Math.max(10, Math.round(20 / ratio))
              : 18;
    return (
        <span
            aria-hidden
            className="grid size-9 shrink-0 place-items-center rounded-md bg-bg-surface ring-1 ring-border-default"
        >
            <span
                className="rounded-xs border-[1.5px] border-current"
                style={{ width, height }}
            />
        </span>
    );
}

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
    const placedKey = useRef("");
    const drag = useRef<{
        x: number;
        y: number;
        ox: number;
        oy: number;
    } | null>(null);
    const url = useMemo(() => URL.createObjectURL(file), [file]);
    const [natural, setNatural] = useState({ width: 0, height: 0 });
    const [aspectId, setAspectId] = useState(square ? "square" : "original");
    const [zoom, setZoom] = useState(1);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const [quality, setQuality] = useState(0.84);
    const [busy, setBusy] = useState(false);
    const [dragging, setDragging] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [stage, setStage] = useState({ width: 0, height: 0 });
    const [sizes, setSizes] = useState<Record<string, number>>({});
    const mounted = useSyncExternalStore(
        () => () => {},
        () => true,
        () => false,
    );

    useEffect(() => () => URL.revokeObjectURL(url), [url]);

    useEffect(() => {
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const scroller = document.querySelector<HTMLElement>(
            ".community-scroller",
        );
        const previousScroller = scroller?.style.overflow;
        if (scroller) scroller.style.overflow = "hidden";
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") onCancel();
        };
        window.addEventListener("keydown", onKey);
        return () => {
            document.body.style.overflow = previous;
            if (scroller) scroller.style.overflow = previousScroller ?? "";
            window.removeEventListener("keydown", onKey);
        };
    }, [onCancel]);

    useEffect(() => {
        if (!mounted) return;
        const node = stageRef.current;
        if (!node) return;
        const update = () =>
            setStage({ width: node.clientWidth, height: node.clientHeight });
        update();
        const observer = new ResizeObserver(update);
        observer.observe(node);
        return () => observer.disconnect();
    }, [mounted, url]);

    const aspect = square
        ? 1
        : (POST_ASPECTS.find((item) => item.id === aspectId)?.ratio ??
          (natural.height > 0 ? natural.width / natural.height : 1));

    /** Crop window stays inset so the ring never sits on the stage edge. */
    const frame = useMemo(() => {
        if (!stage.width || !stage.height) {
            return { left: 0, top: 0, width: 0, height: 0 };
        }
        const pad = 32;
        const maxW = Math.max(0, stage.width - pad * 2);
        const maxH = Math.max(0, stage.height - pad * 2);
        const width = maxW / maxH > aspect ? maxH * aspect : maxW;
        const height = maxW / maxH > aspect ? maxH : maxW / aspect;
        return {
            left: (stage.width - width) / 2,
            top: (stage.height - height) / 2,
            width,
            height,
        };
    }, [aspect, stage]);

    /**
     * Zoom 1 fills the stage so the photo stays visible around the crop.
     * The scale stays low enough that the kept crop is still at least minEdge.
     */
    const baseScale = useMemo(() => {
        if (!natural.width || !frame.width || !stage.width) return 1;
        const coverCrop = Math.max(
            frame.width / natural.width,
            frame.height / natural.height,
        );
        const coverStage = Math.max(
            stage.width / natural.width,
            stage.height / natural.height,
        );
        const maxForMinCrop =
            Math.min(frame.width, frame.height) / Math.max(1, minEdge);
        return Math.max(coverCrop, Math.min(coverStage, maxForMinCrop));
    }, [frame, minEdge, natural, stage]);

    const scale = baseScale * zoom;

    function clamp(next: { x: number; y: number }, nextScale = scale) {
        const width = natural.width * nextScale;
        const height = natural.height * nextScale;
        const axis = (
            pos: number,
            displayed: number,
            stageSize: number,
            cropStart: number,
            cropSize: number,
        ) => {
            const fillsStage = displayed >= stageSize - 0.5;
            const min = fillsStage
                ? stageSize - displayed
                : cropStart + cropSize - displayed;
            const max = fillsStage ? 0 : cropStart;
            return Math.min(max, Math.max(min, pos));
        };
        return {
            x: axis(next.x, width, stage.width, frame.left, frame.width),
            y: axis(next.y, height, stage.height, frame.top, frame.height),
        };
    }

    function center(nextZoom = zoom) {
        if (!frame.width || !natural.width) return;
        const nextScale = baseScale * nextZoom;
        const width = natural.width * nextScale;
        const height = natural.height * nextScale;
        setOffset(
            clamp(
                {
                    x: frame.left + (frame.width - width) / 2,
                    y: frame.top + (frame.height - height) / 2,
                },
                nextScale,
            ),
        );
    }

    function setZoomSafe(next: number) {
        const value = Math.min(3, Math.max(1, next));
        setZoom(value);
        center(value);
    }

    useEffect(() => {
        const key = `${natural.width}:${Math.round(frame.left)}:${Math.round(frame.top)}:${Math.round(frame.width)}:${Math.round(frame.height)}`;
        if (!natural.width || !frame.width || placedKey.current === key) return;
        placedKey.current = key;
        center(zoom);
        // Recenter when the photo or crop frame first settles. Zoom recenters itself.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [frame.height, frame.left, frame.top, frame.width, natural.width]);

    const placed = natural.width && frame.width ? clamp(offset) : offset;

    useEffect(() => {
        if (!natural.width || !frame.width || dragging) return;
        const crop = {
            x: Math.max(0, (frame.left - placed.x) / scale),
            y: Math.max(0, (frame.top - placed.y) / scale),
            width: Math.min(natural.width, frame.width / scale),
            height: Math.min(natural.height, frame.height / scale),
        };
        let cancelled = false;
        const timer = window.setTimeout(() => {
            void Promise.all(
                QUALITY.map(async (item) => {
                    try {
                        const bytes = await estimatePreparedSize(file, crop, {
                            maxEdge,
                            quality: item.value,
                            minEdge,
                        });
                        return [item.id, bytes] as const;
                    } catch {
                        return [item.id, 0] as const;
                    }
                }),
            ).then((entries) => {
                if (!cancelled) setSizes(Object.fromEntries(entries));
            });
        }, 160);
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [
        dragging,
        file,
        frame.height,
        frame.left,
        frame.top,
        frame.width,
        maxEdge,
        minEdge,
        natural.height,
        natural.width,
        placed.x,
        placed.y,
        scale,
    ]);
    const cropWidth =
        natural.width && frame.width
            ? Math.round(Math.min(natural.width, frame.width / scale))
            : 0;
    const cropHeight =
        natural.height && frame.height
            ? Math.round(Math.min(natural.height, frame.height / scale))
            : 0;

    function cropArea(): CropArea {
        return {
            x: Math.max(0, (frame.left - placed.x) / scale),
            y: Math.max(0, (frame.top - placed.y) / scale),
            width: Math.min(natural.width, frame.width / scale),
            height: Math.min(natural.height, frame.height / scale),
        };
    }

    async function confirm() {
        setBusy(true);
        setError(null);
        try {
            const prepared = await prepareImage(file, cropArea(), {
                maxEdge,
                maxBytes,
                minEdge,
                quality,
            });
            onConfirm(prepared);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Could not prepare the image",
            );
        } finally {
            setBusy(false);
        }
    }

    const selectedQuality = QUALITY.find((item) => item.value === quality);
    const selectedSize = selectedQuality ? sizes[selectedQuality.id] ?? 0 : 0;
    const sizeNote = !selectedSize
        ? "The upload size changes with quality."
        : selectedSize < file.size - 1024
          ? `${formatBytes(file.size - selectedSize)} smaller than the original ${formatBytes(file.size)}.`
          : selectedSize > file.size + 1024
            ? `${formatBytes(selectedSize - file.size)} larger than the original ${formatBytes(file.size)}.`
            : `About the same as the original ${formatBytes(file.size)}.`;

    if (!mounted) return null;

    return createPortal(
        <div className="fixed inset-0 z-100 flex items-end justify-center bg-black/55 sm:items-center sm:p-6">
            <button
                type="button"
                aria-label="Close crop"
                className="absolute inset-0 cursor-default"
                onClick={onCancel}
            />
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="crop-title"
                className="relative flex h-dvh w-full flex-col overflow-hidden bg-bg-surface sm:h-[min(88dvh,640px)] sm:w-[min(880px,calc(100vw-48px))] sm:rounded-2xl sm:border sm:border-border-default sm:shadow-[0_24px_60px_rgba(17,17,19,0.28)]"
            >
                <div className="flex items-center justify-between gap-4 border-b border-border-default px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5">
                    <div className="min-w-0">
                        <h2
                            id="crop-title"
                            className="text-[15px] font-semibold tracking-tight text-text-primary"
                        >
                            {title}
                        </h2>
                        <p className="truncate text-[12px] leading-5 text-text-secondary">
                            {square
                                ? "Drag to place the face in the circle."
                                : "Drag to place the photo."}
                            {cropWidth > 0
                                ? ` ${cropWidth} × ${cropHeight}`
                                : ""}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onCancel}
                        aria-label="Close"
                        className="grid size-8 shrink-0 place-items-center rounded-full text-text-secondary hover:bg-bg-subtle hover:text-text-primary"
                    >
                        <svg
                            viewBox="0 0 24 24"
                            aria-hidden
                            className="size-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.75"
                        >
                            <path
                                d="M6 6l12 12M18 6L6 18"
                                strokeLinecap="round"
                            />
                        </svg>
                    </button>
                </div>

                <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
                    <div
                        ref={stageRef}
                        aria-label="Crop photo"
                        draggable={false}
                        className={`relative min-h-0 flex-1 touch-none overflow-hidden bg-[#161816] ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
                        onDragStart={(event) => event.preventDefault()}
                        onPointerDown={(event) => {
                            try {
                                event.currentTarget.setPointerCapture(
                                    event.pointerId,
                                );
                            } catch {
                                // Capture can fail when the pointer is already gone.
                            }
                            drag.current = {
                                x: event.clientX,
                                y: event.clientY,
                                ox: placed.x,
                                oy: placed.y,
                            };
                            setDragging(true);
                        }}
                        onPointerMove={(event) => {
                            if (!drag.current) return;
                            setOffset(
                                clamp({
                                    x:
                                        drag.current.ox +
                                        (event.clientX - drag.current.x),
                                    y:
                                        drag.current.oy +
                                        (event.clientY - drag.current.y),
                                }),
                            );
                        }}
                        onPointerUp={() => {
                            drag.current = null;
                            setDragging(false);
                        }}
                        onPointerCancel={() => {
                            drag.current = null;
                            setDragging(false);
                        }}
                    >
                        {url && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={url}
                                alt=""
                                draggable={false}
                                onLoad={(event) => {
                                    setNatural({
                                        width: event.currentTarget.naturalWidth,
                                        height: event.currentTarget
                                            .naturalHeight,
                                    });
                                }}
                                className="pointer-events-none absolute max-w-none select-none"
                                style={{
                                    width: natural.width * scale,
                                    height: natural.height * scale,
                                    left: placed.x,
                                    top: placed.y,
                                }}
                            />
                        )}
                        <div
                            aria-hidden
                            className="pointer-events-none absolute inset-0"
                        >
                            <span
                                className={`absolute shadow-[0_0_0_9999px_rgba(10,12,10,0.58)] ${square ? "rounded-full" : ""}`}
                                style={{
                                    left: frame.left,
                                    top: frame.top,
                                    width: frame.width,
                                    height: frame.height,
                                }}
                            />
                            <div
                                className={`absolute overflow-hidden ${square ? "rounded-full" : ""}`}
                                style={{
                                    left: frame.left,
                                    top: frame.top,
                                    width: frame.width,
                                    height: frame.height,
                                }}
                            >
                                <span
                                    className={`absolute inset-y-0 left-1/3 w-px bg-white/45 transition-opacity ${dragging ? "opacity-100" : "opacity-0"}`}
                                />
                                <span
                                    className={`absolute inset-y-0 left-2/3 w-px bg-white/45 transition-opacity ${dragging ? "opacity-100" : "opacity-0"}`}
                                />
                                <span
                                    className={`absolute inset-x-0 top-1/3 h-px bg-white/45 transition-opacity ${dragging ? "opacity-100" : "opacity-0"}`}
                                />
                                <span
                                    className={`absolute inset-x-0 top-2/3 h-px bg-white/45 transition-opacity ${dragging ? "opacity-100" : "opacity-0"}`}
                                />
                            </div>
                            <span
                                className={`absolute ring-2 ring-white ${square ? "rounded-full" : ""}`}
                                style={{
                                    left: frame.left,
                                    top: frame.top,
                                    width: frame.width,
                                    height: frame.height,
                                }}
                            />
                        </div>
                    </div>

                    <aside className="shrink-0 border-t border-border-default bg-bg-surface px-4 py-3 sm:flex sm:w-62 sm:flex-col sm:border-l sm:border-t-0 sm:px-4 sm:py-4">
                        {!square && (
                            <div
                                role="tablist"
                                aria-label="Crop shape"
                                className="mb-4 grid grid-cols-4 gap-1.5 sm:grid-cols-1"
                            >
                                {POST_ASPECTS.map((item) => {
                                    const selected = aspectId === item.id;
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            role="tab"
                                            aria-selected={selected}
                                            onClick={() => {
                                                setAspectId(item.id);
                                                setZoom(1);
                                                placedKey.current = "";
                                            }}
                                            className={`flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-[11px] font-medium sm:flex-row sm:gap-2.5 sm:px-2 sm:text-[13px] ${
                                                selected
                                                    ? "border-text-primary bg-bg-surface text-text-primary"
                                                    : "border-transparent text-text-secondary hover:bg-bg-subtle hover:text-text-primary"
                                            }`}
                                        >
                                            <ShapeMark ratio={item.ratio} />
                                            {item.label}
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        <div className={square ? "" : "sm:mt-auto"}>
                            <div className="flex items-baseline justify-between text-[12px]">
                                <span className="font-medium text-text-primary">
                                    Zoom
                                </span>
                                <span className="tabular-nums text-text-secondary">
                                    {zoom.toFixed(1)}×
                                </span>
                            </div>
                            <div className="mt-1 flex items-center gap-2">
                                <button
                                    type="button"
                                    aria-label="Zoom out"
                                    onClick={() => setZoomSafe(zoom - 0.1)}
                                    className="grid size-7 shrink-0 place-items-center rounded-md text-text-secondary hover:bg-bg-subtle hover:text-text-primary"
                                >
                                    −
                                </button>
                                <input
                                    type="range"
                                    min={1}
                                    max={3}
                                    step={0.01}
                                    value={zoom}
                                    aria-label="Zoom"
                                    aria-valuetext={`${zoom.toFixed(1)} times`}
                                    onChange={(event) =>
                                        setZoomSafe(Number(event.target.value))
                                    }
                                    style={fillStyle(zoom, 1, 3)}
                                    className={RANGE}
                                />
                                <button
                                    type="button"
                                    aria-label="Zoom in"
                                    onClick={() => setZoomSafe(zoom + 0.1)}
                                    className="grid size-7 shrink-0 place-items-center rounded-md text-text-secondary hover:bg-bg-subtle hover:text-text-primary"
                                >
                                    +
                                </button>
                            </div>

                            <div className="mt-3 flex items-baseline justify-between gap-2">
                                <p className="text-[12px] font-medium text-text-primary">
                                    Quality
                                </p>
                                <p className="tabular-nums text-[12px] text-text-secondary">
                                    {selectedSize
                                        ? formatBytes(selectedSize)
                                        : "Checking size…"}
                                </p>
                            </div>
                            <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-bg-subtle p-1">
                                {QUALITY.map((item) => {
                                    const selected = quality === item.value;
                                    const bytes = sizes[item.id];
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            onClick={() =>
                                                setQuality(item.value)
                                            }
                                            className={`rounded-md px-1 py-1.5 text-[12px] font-medium ${
                                                selected
                                                    ? "bg-bg-surface text-text-primary shadow-sm"
                                                    : "text-text-secondary hover:text-text-primary"
                                            }`}
                                        >
                                            <span className="block">
                                                {item.label}
                                            </span>
                                            <span className="mt-0.5 block text-[10px] font-normal tabular-nums text-text-secondary">
                                                {bytes
                                                    ? formatBytes(bytes)
                                                    : "—"}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                            <p className="mt-1.5 text-[11px] leading-4 text-text-secondary">
                                {sizeNote}
                            </p>
                        </div>

                        {error && (
                            <p
                                role="alert"
                                className="mt-3 rounded-md border border-error/20 bg-error/5 px-3 py-2 text-sm text-error"
                            >
                                {error}
                            </p>
                        )}
                    </aside>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-border-default px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
                    <button
                        type="button"
                        onClick={onCancel}
                        className={`${btnOutline} px-4 py-2`}
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        disabled={busy || !natural.width}
                        onClick={() => void confirm()}
                        className={`${btnPrimary} px-4 py-2`}
                    >
                        {busy
                            ? "Saving…"
                            : square
                              ? "Use profile photo"
                              : "Use photo"}
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    );
}
