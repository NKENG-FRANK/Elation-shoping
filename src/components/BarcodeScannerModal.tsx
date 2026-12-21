"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Keyboard, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}

export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
}: BarcodeScannerModalProps) {
  const { t } = useI18n();
  const [mode, setMode] = useState<"manual" | "camera">("manual");
  const [inputCode, setInputCode] = useState("");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, [open]);

  const handleClose = () => {
    setMode("manual");
    setInputCode("");
    setCameraError(null);
    onClose();
  };

  useEffect(() => {
    if (!open || mode !== "camera") return;

    let cancelled = false;
    const regionId = "shop-pos-qr-reader";

    async function startScanner() {
      setCameraError(null);
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        const scanner = new Html5Qrcode(regionId);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 120 } },
          (decodedText) => {
            if (!cancelled && decodedText) {
              onDetected(decodedText.trim());
              scanner
                .stop()
                .then(() => scanner.clear())
                .catch(() => undefined);
            }
          },
          () => {
            // Ignore per-frame decode misses
          }
        );
      } catch {
        if (!cancelled) {
          setCameraError(t("scan.cameraError"));
        }
      }
    }

    void startScanner();

    return () => {
      cancelled = true;
      const active = scannerRef.current;
      scannerRef.current = null;
      if (active) {
        active
          .stop()
          .then(() => active.clear())
          .catch(() => undefined);
      }
    };
  }, [open, mode, onDetected, t]);

  if (!open) return null;

  const handleSubmit = () => {
    const trimmed = inputCode.trim();
    if (!trimmed) return;
    onDetected(trimmed);
    setInputCode("");
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-neutral-900">
            {t("scan.title")}
          </h3>
          <button
            type="button"
            onClick={handleClose}
            className="p-1 text-neutral-400 hover:text-black rounded-lg transition"
            aria-label={t("common.close")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 bg-neutral-100 p-1 rounded-xl text-xs font-medium">
          <button
            type="button"
            onClick={() => setMode("manual")}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg transition ${
              mode === "manual"
                ? "bg-white text-neutral-900 shadow-sm"
                : "text-neutral-500 hover:text-neutral-900"
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span>{t("scan.usbManual")}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("camera")}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg transition ${
              mode === "camera"
                ? "bg-white text-neutral-900 shadow-sm"
                : "text-neutral-500 hover:text-neutral-900"
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{t("scan.camera")}</span>
          </button>
        </div>

        {mode === "manual" ? (
          <div className="space-y-3">
            <p className="text-xs text-neutral-500">{t("scan.instructions")}</p>
            <input
              ref={inputRef}
              type="text"
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSubmit();
              }}
              placeholder="SHP-..."
              className="w-full px-3 py-2.5 text-sm font-mono border border-neutral-300 rounded-lg outline-none focus:border-black"
            />
            <button
              type="button"
              onClick={handleSubmit}
              className="w-full py-2.5 rounded-lg bg-black text-white text-xs font-semibold hover:bg-neutral-800 transition"
            >
              {t("scan.findAndAdd")}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div
              id="shop-pos-qr-reader"
              className="w-full overflow-hidden rounded-xl border border-neutral-200 bg-neutral-950 min-h-[200px]"
            />
            {cameraError && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {cameraError}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
