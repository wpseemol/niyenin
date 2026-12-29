"use client";

import { useEffect, useState } from "react";
import { ImageCropDialog } from "@/components/upload/ImageCropDialog";

export default function CropPreviewPage() {
  const [file, setFile] = useState<File | null>(null);
  const [square, setSquare] = useState(false);

  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1400;
    canvas.height = 900;
    const context = canvas.getContext("2d");
    if (!context) return;
    const sky = context.createLinearGradient(0, 0, 0, 900);
    sky.addColorStop(0, "#8fb7c9");
    sky.addColorStop(0.55, "#d7c4a4");
    sky.addColorStop(1, "#6d7f52");
    context.fillStyle = sky;
    context.fillRect(0, 0, 1400, 900);
    context.fillStyle = "#c45c3e";
    context.fillRect(180, 420, 420, 280);
    context.fillStyle = "#f3efe6";
    context.beginPath();
    context.arc(980, 360, 160, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#2c241c";
    context.beginPath();
    context.arc(930, 330, 14, 0, Math.PI * 2);
    context.arc(1030, 330, 14, 0, Math.PI * 2);
    context.fill();
    canvas.toBlob((blob) => {
      if (blob) setFile(new File([blob], "preview.jpg", { type: "image/jpeg" }));
    }, "image/jpeg", 0.92);
  }, []);

  if (!file) return <p className="text-sm text-text-secondary">Preparing preview…</p>;

  return (
    <div>
      <button type="button" onClick={() => setSquare((value) => !value)}>
        Switch crop
      </button>
      <ImageCropDialog
        file={file}
        title={square ? "Crop profile photo" : "Crop photo"}
        square={square}
        maxEdge={square ? 800 : 1600}
        maxBytes={2 * 1024 * 1024}
        minEdge={200}
        onCancel={() => undefined}
        onConfirm={() => undefined}
      />
    </div>
  );
}
