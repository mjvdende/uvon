"use client";

import React, { useRef, useState } from "react";
import { Camera, Trash2, AlertCircle } from "lucide-react";
import DbImage from "@/components/DbImage";
import { safeImageSrc } from "@/lib/images";

/** Longest side of the uploaded photo; resized in the browser before upload (FEATURES.md rule 4.3.7). */
const MAX_DIMENSION = 800;

/** Loads an image file and returns it as a JPEG of at most MAX_DIMENSION px. */
async function resizeToJpeg(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new window.Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("decode"));
      image.src = url;
    });
    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.round(img.naturalWidth * scale);
    const height = Math.round(img.naturalHeight * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.fillStyle = "#ffffff"; // transparent PNGs get a white background in JPEG
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode"))), "image/jpeg", 0.85)
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface ProfilePhotoUploadProps {
  name: string;
  photoUrl: string;
  onChange: (photoUrl: string) => void;
}

export default function ProfilePhotoUpload({ name, photoUrl, onChange }: ProfilePhotoUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const src = safeImageSrc(photoUrl);
  const initials = name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 3);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      let upload: Blob;
      try {
        upload = await resizeToJpeg(file);
      } catch {
        setError("Deze foto kan niet worden gelezen. Gebruik een JPG- of PNG-bestand.");
        return;
      }
      const body = new FormData();
      body.append("file", upload, "profielfoto.jpg");
      const res = await fetch("/api/members/photo", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Het uploaden is mislukt.");
        return;
      }
      onChange(data.photoUrl);
    } catch {
      setError("Kon geen verbinding maken met de server.");
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    if (!confirm("Profielfoto verwijderen?")) return;
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/members/photo", { method: "DELETE" });
      if (res.ok) {
        onChange("");
      } else {
        const data = await res.json();
        setError(data.error || "Verwijderen is mislukt.");
      }
    } catch {
      setError("Kon geen verbinding maken met de server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <span className="block text-sm font-medium text-gray-700 mb-1.5">Profielfoto</span>
      <div className="flex items-center gap-4">
        <div className="relative w-20 h-20 rounded-full overflow-hidden border-2 border-uvon-lavender shrink-0 bg-uvon-purple/5">
          {src ? (
            <DbImage src={src} alt={name} fill sizes="80px" className="object-cover" />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-uvon-purple/10 text-uvon-purple font-semibold text-xl uppercase">
              {initials}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="inline-flex items-center px-4 py-2.5 text-sm font-semibold text-uvon-purple bg-uvon-light hover:bg-uvon-lavender rounded-xl transition-colors disabled:opacity-50"
          >
            <Camera className="h-4 w-4 mr-2" />
            {busy ? "Bezig..." : src ? "Andere foto kiezen" : "Foto uploaden"}
          </button>
          {src && (
            <button
              type="button"
              onClick={handleRemove}
              disabled={busy}
              className="inline-flex items-center px-3 py-2.5 text-sm font-medium text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4 mr-1.5" />
              Verwijderen
            </button>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          onChange={handleFile}
          className="hidden"
        />
      </div>
      <p className="text-xs text-gray-400 mt-2">JPG, PNG of WebP. De foto wordt direct opgeslagen en verkleind tot {MAX_DIMENSION} px.</p>
      {error && (
        <p className="mt-2 text-sm text-red-700 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          {error}
        </p>
      )}
    </div>
  );
}
