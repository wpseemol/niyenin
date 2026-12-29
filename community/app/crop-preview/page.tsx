"use client";

import { useEffect, useState } from "react";
import { ImageCropDialog } from "@/components/upload/ImageCropDialog";

async function fileFrom(url: string, name: string, type: string) {
    const response = await fetch(url);
    const blob = await response.blob();
    return new File([blob], name, { type });
}

export default function CropPreviewPage() {
    const [mode, setMode] = useState<"profile" | "post" | null>(null);
    const [file, setFile] = useState<File | null>(null);

    useEffect(() => {
        if (!mode) return;
        const url =
            mode === "profile"
                ? "/crop-preview-profile.png"
                : "/crop-preview-sample.jpg";
        void fileFrom(
            url,
            mode === "profile" ? "profile.png" : "post.jpg",
            mode === "profile" ? "image/png" : "image/jpeg",
        ).then(setFile);
    }, [mode]);

    return (
        <div className="p-6">
            <button type="button" onClick={() => setMode("profile")}>
                Open profile crop
            </button>
            <button type="button" className="ml-3" onClick={() => setMode("post")}>
                Open post crop
            </button>
            {file && mode && (
                <ImageCropDialog
                    file={file}
                    title={mode === "profile" ? "Crop profile photo" : "Crop photo"}
                    square={mode === "profile"}
                    maxEdge={mode === "profile" ? 800 : 1600}
                    maxBytes={mode === "profile" ? 5 * 1024 * 1024 : 2 * 1024 * 1024}
                    minEdge={200}
                    onCancel={() => {
                        setFile(null);
                        setMode(null);
                    }}
                    onConfirm={() => {
                        setFile(null);
                        setMode(null);
                    }}
                />
            )}
        </div>
    );
}
