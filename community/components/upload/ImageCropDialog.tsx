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
import { prepareImage, type CropArea } from "@/lib/prepareImage";
import { btnOutline, btnPrimary } from "@/lib/ui";

type AspectChoice = { id: string; label: string; ratio: number | null };

const POST_ASPECTS: AspectChoice[] = [
    { id: "original", label: "Original", ratio: null },
    { id: "square", label: "Square", ratio: 1 },
    { id: "portrait", label: "Portrait", ratio: 4 / 5 },
    { id: "wide", label: "Wide", ratio: 16 / 9 },
];

const RANGE =
    "mx-0.5 h-8 w-[calc(100%-4px)] cursor-pointer appearance-none bg-transparent " +
    "[&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-[linear-gradient(to_right,var(--brand-primary)_var(--fill),var(--border-default)_var(--fill))] " +
    "[&::-webkit-slider-thumb]:mt-[-6px] [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-bg-surface [&::-webkit-slider-thumb]:bg-brand-primary " +
    "[&::-moz-range-track]:h-1 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-border-default " +
    "[&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-bg-surface [&::-moz-range-thumb]:bg-brand-primary";

function fillStyle(value: number, min: number, max: number) {
    const fill = ((value - min) / (max - min)) * 100;
    return { "--fill": `${fill}%` } as CSSProperties;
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
    const [quality, setQuality] = useState(0.88);
    const [busy, setBusy] = useState(false);
    const [dragging, setDragging] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [stage, setStage] = useState({ width: 0, height: 0 });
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

    const frame = useMemo(() => {
        if (!stage.width || !stage.height) return { width: 0, height: 0 };
        const inset = 16;
        const maxW = Math.max(0, stage.width - inset);
        const maxH = Math.max(0, stage.height - inset);
        if (maxW / maxH > aspect) return { width: maxH * aspect, height: maxH };
        return { width: maxW, height: maxW / aspect };
    }, [aspect, stage]);

    const scale = useMemo(() => {
        if (!natural.width || !frame.width) return 1;
        return (
            Math.max(
                frame.width / natural.width,
                frame.height / natural.height,
            ) * zoom
        );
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
        const nextScale =
            Math.max(
                frame.width / natural.width,
                frame.height / natural.height,
            ) * nextZoom;
        const width = natural.width * nextScale;
        const height = natural.height * nextScale;
        setOffset(
            clamp(
                {
                    x: (frame.width - width) / 2,
                    y: (frame.height - height) / 2,
                },
                nextScale,
            ),
        );
    }

    useEffect(() => {
        const key = `${natural.width}:${Math.round(frame.width)}:${Math.round(frame.height)}`;
        if (!natural.width || !frame.width || placedKey.current === key) return;
        placedKey.current = key;
        center(zoom);
        // Recenter when the photo or crop frame first settles. Zoom recenters itself.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [frame.height, frame.width, natural.width]);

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

    const qualityName =
        quality >= 0.9 ? "Sharp" : quality >= 0.8 ? "Balanced" : "Smaller file";
    const stageRatio = Math.min(Math.max(aspect || 1, 0.78), 1.7);

    if (!mounted) return null;

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 sm:items-center sm:p-6">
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
                className="relative flex h-dvh w-full max-w-md flex-col bg-bg-surface sm:h-auto sm:max-h-[min(92dvh,720px)] sm:rounded-2xl sm:border sm:border-border-default sm:shadow-[0_18px_50px_rgba(17,17,19,0.22)]"
            >
                <div className="flex items-start justify-between gap-4 px-5 pb-3 pt-[max(1rem,env(safe-area-inset-top))] sm:pt-5">
                    <div className="min-w-0">
                        <h2
                            id="crop-title"
                            className="text-[17px] font-semibold tracking-tight text-text-primary"
                        >
                            {title}
                        </h2>
                        <p className="mt-1 text-[13px] leading-5 text-text-secondary">
                            {square
                                ? "Move the photo until the face sits in the circle."
                                : "Move the photo, then pick a shape."}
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

                {!square && (
                    <div
                        role="tablist"
                        aria-label="Crop shape"
                        className="mx-5 mb-3 flex border-b border-border-default"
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
                                    className={`-mb-px flex-1 border-b-2 px-1 pb-2 text-[13px] ${
                                        selected
                                            ? "border-text-primary font-semibold text-text-primary"
                                            : "border-transparent font-medium text-text-secondary hover:text-text-primary"
                                    }`}
                                >
                                    {item.label}
                                </button>
                            );
                        })}
                    </div>
                )}

                <div
                    ref={stageRef}
                    className="relative mx-auto max-h-[min(46dvh,340px)] shrink-0 overflow-hidden bg-[#141614]"
                    style={{
                        aspectRatio: String(stageRatio),
                        width: `min(calc(100% - 2.5rem), calc(min(46dvh, 340px) * ${stageRatio}))`,
                    }}
                >
                    <div
                        className={`absolute touch-none overflow-hidden ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
                        style={{
                            width: frame.width,
                            height: frame.height,
                            left: (stage.width - frame.width) / 2,
                            top: (stage.height - frame.height) / 2,
                        }}
                        onPointerDown={(event) => {
                            event.currentTarget.setPointerCapture(
                                event.pointerId,
                            );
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
                                className="absolute max-w-none select-none"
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
                            {square ? (
                                <span className="absolute inset-0 rounded-full shadow-[0_0_0_999px_rgba(12,13,12,0.58)] ring-1 ring-white" />
                            ) : (
                                <span className="absolute inset-0 shadow-[0_0_0_1px_rgba(255,255,255,0.88)]" />
                            )}
                        </div>
                    </div>
                </div>

                <div className="space-y-2 px-5 pt-4">
                    <label className="block">
                        <span className="flex items-baseline justify-between text-[13px] text-text-primary">
                            <span className="font-medium">Zoom</span>
                            <span className="tabular-nums text-text-secondary">
                                {zoom.toFixed(1)}×
                            </span>
                        </span>
                        <input
                            type="range"
                            min={1}
                            max={3}
                            step={0.01}
                            value={zoom}
                            aria-valuetext={`${zoom.toFixed(1)} times`}
                            onChange={(event) => {
                                const next = Number(event.target.value);
                                setZoom(next);
                                center(next);
                            }}
                            style={fillStyle(zoom, 1, 3)}
                            className={RANGE}
                        />
                    </label>
                    <label className="block">
                        <span className="flex items-baseline justify-between text-[13px] text-text-primary">
                            <span className="font-medium">File size</span>
                            <span className="text-text-secondary">
                                {qualityName}
                            </span>
                        </span>
                        <input
                            type="range"
                            min={0.6}
                            max={0.95}
                            step={0.01}
                            value={quality}
                            aria-valuetext={qualityName}
                            onChange={(event) =>
                                setQuality(Number(event.target.value))
                            }
                            style={fillStyle(quality, 0.6, 0.95)}
                            className={RANGE}
                        />
                        <span className="flex justify-between text-[11px] text-text-secondary">
                            <span>Smaller</span>
                            <span>Sharper</span>
                        </span>
                    </label>
                    {error && (
                        <p
                            role="alert"
                            className="rounded-md border border-error/20 bg-error/5 px-3 py-2 text-sm text-error"
                        >
                            {error}
                        </p>
                    )}
                </div>

                <div className="mt-auto flex items-center justify-end gap-2 border-t border-border-default px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:pb-5">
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
