"use client";

import { useRef } from "react";
import { useReactToPrint } from "react-to-print";
import { Printer, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { BarcodeCanvas } from "./BarcodeCanvas";
import type { OwnerProduct } from "@/lib/types";

interface BarcodeLabelModalProps {
  product: OwnerProduct | null;
  shopName: string;
  currency: string;
  onClose: () => void;
}

export function BarcodeLabelModal({
  product,
  shopName,
  currency,
  onClose,
}: BarcodeLabelModalProps) {
  const { t } = useI18n();
  const printRef = useRef<HTMLDivElement | null>(null);
  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: product ? `Tag-${product.barcode}` : "Barcode-Tag",
  });

  if (!product) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-xs w-full p-5 space-y-4 shadow-2xl border border-neutral-200">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-neutral-900">
            {t("tag.title")}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-neutral-400 hover:text-black rounded-lg transition"
            aria-label={t("common.close")}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          ref={printRef}
          className="border border-dashed border-neutral-300 rounded-xl p-4 flex flex-col items-center text-center gap-2 bg-white"
        >
          <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
            {shopName}
          </div>
          <div className="text-xs font-bold text-neutral-900">{product.name}</div>
          <div className="text-[11px] text-neutral-600">
            {t("common.size")}: {product.size} · {currency}
            {product.taxedPrice.toFixed(2)}
          </div>
          <div className="pt-1">
            <BarcodeCanvas value={product.barcode} height={10} scale={2} />
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => handlePrint()}
            className="flex-1 py-2.5 rounded-lg bg-black text-white text-xs font-semibold hover:bg-neutral-800 transition flex items-center justify-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t("tag.printBtn")}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg border border-neutral-300 text-xs font-medium hover:bg-neutral-50 transition"
          >
            {t("common.close")}
          </button>
        </div>
      </div>
    </div>
  );
}
