"use client";

import { useEffect, useRef } from "react";
import bwipjs from "bwip-js";

interface BarcodeCanvasProps {
  value: string;
  height?: number;
  scale?: number;
  showText?: boolean;
  className?: string;
}

export function BarcodeCanvas({
  value,
  height = 8,
  scale = 2,
  showText = true,
  className = "",
}: BarcodeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !value) return;
    try {
      bwipjs.toCanvas(canvas, {
        bcid: "code128",
        text: value,
        scale,
        height,
        includetext: showText,
        textxalign: "center",
        textsize: 8,
        backgroundcolor: "ffffff",
        barcolor: "111827",
      });
    } catch {
      // Ignore transient invalid barcode inputs
    }
  }, [value, height, scale, showText]);

  return (
    <canvas
      ref={canvasRef}
      aria-label={`Code128 barcode ${value}`}
      className={`block max-w-full h-auto ${className}`}
    />
  );
}
