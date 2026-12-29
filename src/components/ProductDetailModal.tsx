"use client";

import { useState } from "react";
import {
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  PackageOpen,
  Plus,
  X,
} from "lucide-react";
import { BarcodeCanvas } from "@/components/BarcodeCanvas";
import { useI18n } from "@/lib/i18n";
import type { HoldType, ProductView } from "@/lib/types";

interface ProductDetailModalProps {
  product: ProductView | null;
  currency: string;
  onClose: () => void;
  onAddToCart: (product: ProductView) => void;
  onOpenHold: (product: ProductView, holdType: HoldType) => void;
}

export function ProductDetailModal({
  product,
  currency,
  onClose,
  onAddToCart,
  onOpenHold,
}: ProductDetailModalProps) {
  const { t } = useI18n();
  const [activeIndex, setActiveIndex] = useState(0);

  if (!product) return null;

  const images =
    product.imageUrls && product.imageUrls.length > 0
      ? product.imageUrls
      : product.imageUrl
      ? [product.imageUrl]
      : [];

  const safeIdx = activeIndex < images.length ? activeIndex : 0;
  const available =
    product.stockQuantity - product.advancedQuantity - product.outOfShopQuantity;
  const outOfStock = available <= 0;

  const fmt = (amount: number) => `${currency}${Number(amount || 0).toFixed(2)}`;

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-[2px] z-50 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl border border-neutral-200 grid grid-cols-1 md:grid-cols-2"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: Enlarged Image Gallery */}
        <div className="bg-neutral-100 relative flex flex-col">
          <div className="aspect-square w-full relative overflow-hidden bg-neutral-100 flex items-center justify-center">
            {images.length > 0 ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={images[safeIdx]}
                alt={`${product.name} ${safeIdx + 1}`}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-neutral-400 text-lg font-semibold">
                {product.size}
              </div>
            )}

            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((i) =>
                      i === 0 ? images.length - 1 : i - 1
                    )
                  }
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center transition"
                  aria-label="Previous image"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((i) => (i + 1) % images.length)
                  }
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center transition"
                  aria-label="Next image"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <span className="absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-medium">
                  {t("catalog.photoOf", {
                    current: safeIdx + 1,
                    total: images.length,
                  })}
                </span>
              </>
            )}
          </div>

          {images.length > 1 && (
            <div className="p-2.5 bg-white border-t border-neutral-200 flex items-center gap-2 overflow-x-auto">
              {images.map((url, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`w-12 h-12 rounded-lg overflow-hidden border-2 flex-shrink-0 transition ${
                    idx === safeIdx
                      ? "border-gold-400 ring-1 ring-gold-400"
                      : "border-transparent opacity-65 hover:opacity-100"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={`Thumbnail ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Product Info & Actions */}
        <div className="p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase tracking-wider font-semibold text-gold-600">
                  {product.category}
                </span>
                <h3 className="text-lg font-bold text-neutral-900 leading-snug">
                  {product.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-neutral-400 hover:text-black rounded-lg transition"
                aria-label={t("common.close")}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center justify-between py-2 border-y border-neutral-100">
              <div className="text-2xl font-bold text-neutral-900">
                {fmt(product.taxedPrice)}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-2.5 py-1 rounded-full bg-neutral-100 text-neutral-800 text-xs font-semibold">
                  {t("common.size")}: {product.size}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                    outOfStock
                      ? "bg-red-100 text-red-700"
                      : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  {outOfStock
                    ? t("common.out")
                    : `${t("common.qty")}: ${available}`}
                </span>
              </div>
            </div>

            {(product.advancedQuantity > 0 || product.outOfShopQuantity > 0) && (
              <div className="flex flex-wrap gap-1.5">
                {product.advancedQuantity > 0 && (
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px] font-semibold">
                    {t("inv.advancedSignal", {
                      count: product.advancedQuantity,
                    })}
                  </span>
                )}
                {product.outOfShopQuantity > 0 && (
                  <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[11px] font-semibold">
                    {t("inv.outOfShopSignal", {
                      count: product.outOfShopQuantity,
                    })}
                  </span>
                )}
              </div>
            )}

            {product.description && (
              <p className="text-xs text-neutral-600 leading-relaxed">
                {product.description}
              </p>
            )}

            <div className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200 flex justify-center">
              <BarcodeCanvas
                value={product.barcode}
                height={8}
                scale={1.8}
                showText={true}
              />
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <button
              type="button"
              disabled={outOfStock}
              onClick={() => {
                onAddToCart(product);
                onClose();
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-black hover:bg-neutral-800 disabled:bg-neutral-200 disabled:text-neutral-400 text-gold-400 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <Plus className="w-4 h-4" />
              <span>{outOfStock ? t("cart.unavailable") : t("cart.addToCart")}</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={outOfStock}
                onClick={() => {
                  onClose();
                  onOpenHold(product, "ADVANCED");
                }}
                className="py-2 px-3 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-40 text-amber-900 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <BookmarkCheck className="w-3.5 h-3.5" />
                <span>{t("catalog.advanceBtn")}</span>
              </button>
              <button
                type="button"
                disabled={outOfStock}
                onClick={() => {
                  onClose();
                  onOpenHold(product, "OUT_OF_SHOP");
                }}
                className="py-2 px-3 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-rose-900 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <PackageOpen className="w-3.5 h-3.5" />
                <span>{t("catalog.outOfShopBtn")}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
