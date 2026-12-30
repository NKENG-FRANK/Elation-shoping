"use client";

import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import {
  Archive,
  Camera,
  ImagePlus,
  Loader2,
  Package,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { BarcodeCanvas } from "@/components/BarcodeCanvas";
import { BarcodeLabelModal } from "@/components/BarcodeLabelModal";
import { useI18n } from "@/lib/i18n";
import { searchProducts } from "@/lib/search";
import {
  CATEGORIES_BY_TYPE,
  PREDEFINED_COLORS,
  PREDEFINED_SIZES,
  PRODUCT_TYPES,
  type OwnerProduct,
  type ProductTypeOption,
  type ProductVariant,
} from "@/lib/types";

interface InventoryViewProps {
  products: OwnerProduct[];
  shopName: string;
  currency: string;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
}

const MAX_IMAGES = 4;

export function InventoryView({
  products,
  shopName,
  currency,
  onRefresh,
  onToast,
}: InventoryViewProps) {
  const { t } = useI18n();
  const [productType, setProductType] =
    useState<ProductTypeOption>("vtm femme");
  const [category, setCategory] = useState<string>(
    CATEGORIES_BY_TYPE["vtm femme"][0]
  );

  // Color -> Size -> Quantity variant builder
  const [draftColor, setDraftColor] = useState<string>("Black");
  const [draftSize, setDraftSize] = useState<string>("M");
  const [draftQty, setDraftQty] = useState<string>("1");
  const [variants, setVariants] = useState<ProductVariant[]>([]);

  const [chinaPrice, setChinaPrice] = useState("");
  const [costTaxPct, setCostTaxPct] = useState("50");
  const [originalPrice, setOriginalPrice] = useState("");
  const [minimumPrice, setMinimumPrice] = useState("");
  const [taxedPrice, setTaxedPrice] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [labelProduct, setLabelProduct] = useState<OwnerProduct | null>(null);

  // Stock Adjust Dialog (Add or Reduce — Owner Only)
  const [adjustProduct, setAdjustProduct] = useState<OwnerProduct | null>(null);
  const [adjustVariantIdx, setAdjustVariantIdx] = useState<number>(0);
  const [adjustMode, setAdjustMode] = useState<"ADD" | "REDUCE">("ADD");
  const [adjustQty, setAdjustQty] = useState("10");
  const [adjusting, setAdjusting] = useState(false);
  const [invSearch, setInvSearch] = useState("");

  const filteredProducts = useMemo(
    () => searchProducts(products, invSearch),
    [products, invSearch]
  );

  const availableCategories = CATEGORIES_BY_TYPE[productType];

  const handleProductTypeChange = (nextType: ProductTypeOption) => {
    setProductType(nextType);
    const cats = CATEGORIES_BY_TYPE[nextType];
    if (cats.length > 0) {
      setCategory(cats[0]);
    }
  };

  const handleChinaPriceChange = (val: string, pctOverride?: string) => {
    setChinaPrice(val);
    const base = parseFloat(val);
    const pct = parseFloat(pctOverride ?? costTaxPct);
    if (!val || Number.isNaN(base) || base < 0) {
      setOriginalPrice("");
      return;
    }
    const rate = Number.isNaN(pct) || pct < 0 ? 0 : pct;
    const landed = base * (1 + rate / 100);
    setOriginalPrice(landed.toFixed(2));
  };

  const handleCostTaxPctChange = (val: string) => {
    setCostTaxPct(val);
    if (chinaPrice) {
      handleChinaPriceChange(chinaPrice, val);
    }
  };

  const fmt = (amount: number) => `${currency}${Number(amount || 0).toFixed(2)}`;

  const handleImageFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remainingSlots = MAX_IMAGES - imageUrls.length;
    if (remainingSlots <= 0) {
      onToast(t("toast.maxImages"));
      e.target.value = "";
      return;
    }

    const toProcess = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      onToast(t("toast.maxImages"));
    }

    toProcess.forEach((file) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const result = ev.target?.result;
        if (typeof result === "string") {
          setImageUrls((prev) =>
            prev.length < MAX_IMAGES ? [...prev, result] : prev
          );
        }
      };
      reader.readAsDataURL(file);
    });

    e.target.value = "";
  };

  const handleRemoveImage = (index: number) => {
    setImageUrls((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleAddVariant = () => {
    const color = draftColor.trim() || "Standard";
    const size = draftSize.trim() || "One Size";
    const qty = Math.max(0, Math.floor(Number(draftQty) || 0));
    if (qty <= 0) return;

    setVariants((prev) => {
      const existingIdx = prev.findIndex(
        (v) =>
          v.color.toLowerCase() === color.toLowerCase() &&
          v.size.toLowerCase() === size.toLowerCase()
      );
      if (existingIdx !== -1) {
        return prev.map((v, idx) =>
          idx === existingIdx ? { ...v, quantity: v.quantity + qty } : v
        );
      }
      return [...prev, { color, size, quantity: qty }];
    });
    setDraftQty("1");
  };

  const handleRemoveVariant = (idx: number) => {
    setVariants((prev) => prev.filter((_, i) => i !== idx));
  };

  const totalDraftUnits = useMemo(
    () => variants.reduce((sum, v) => sum + v.quantity, 0),
    [variants]
  );

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();

    // If user typed a quantity > 0 without clicking "+ Add" yet, include it automatically
    let finalVariants = variants;
    if (finalVariants.length === 0) {
      const fallbackQty = Math.max(0, Math.floor(Number(draftQty) || 0));
      if (fallbackQty > 0) {
        finalVariants = [
          {
            color: draftColor.trim() || "Standard",
            size: draftSize.trim() || "One Size",
            quantity: fallbackQty,
          },
        ];
      }
    }

    if (finalVariants.length === 0) {
      onToast(t("toast.sizeQtyRequired"));
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: productType,
          category,
          description,
          variants: finalVariants,
          originalPrice: parseFloat(originalPrice) || 0,
          minimumPrice: parseFloat(minimumPrice) || 0,
          taxedPrice: parseFloat(taxedPrice) || 0,
          imageUrls,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || t("toast.productFailed"));
        return;
      }

      const totalAdded = finalVariants.reduce((s, v) => s + v.quantity, 0);
      const savedLabel = `${productType} — ${category}`;

      setVariants([]);
      setDraftQty("1");
      setChinaPrice("");
      setOriginalPrice("");
      setMinimumPrice("");
      setTaxedPrice("");
      setDescription("");
      setImageUrls([]);
      await onRefresh();
      onToast(
        t("toast.variantsAdded", { count: totalAdded, name: savedLabel })
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmStockAdjust = async (e: FormEvent) => {
    e.preventDefault();
    if (!adjustProduct) return;
    const deltaAmount = Math.max(1, Math.floor(Number(adjustQty) || 0));
    if (deltaAmount <= 0) return;

    setAdjusting(true);
    try {
      let payload: Record<string, unknown>;
      let expectedTotal = 0;

      if (adjustProduct.variants && adjustProduct.variants.length > 0) {
        const updatedVariants = adjustProduct.variants.map((v, idx) => {
          if (idx !== adjustVariantIdx) return v;
          const nextVQty =
            adjustMode === "ADD"
              ? v.quantity + deltaAmount
              : Math.max(0, v.quantity - deltaAmount);
          return { ...v, quantity: nextVQty };
        });
        expectedTotal = updatedVariants.reduce((s, v) => s + v.quantity, 0);
        payload = { variants: updatedVariants };
      } else {
        expectedTotal =
          adjustMode === "ADD"
            ? adjustProduct.stockQuantity + deltaAmount
            : Math.max(0, adjustProduct.stockQuantity - deltaAmount);
        payload = { stockQuantity: expectedTotal };
      }

      const res = await fetch(`/api/products/${adjustProduct.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        await onRefresh();
        onToast(
          t("toast.stockUpdated", {
            name: adjustProduct.name,
            qty: expectedTotal,
          })
        );
        setAdjustProduct(null);
        setAdjustQty("10");
      }
    } finally {
      setAdjusting(false);
    }
  };

  const handleArchiveToggle = async (product: OwnerProduct) => {
    setBusyProductId(product.id);
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isArchived: !product.isArchived }),
      });
      if (res.ok) {
        await onRefresh();
        onToast(
          product.isArchived
            ? t("toast.productRestored", { name: product.name })
            : t("toast.productArchived", { name: product.name })
        );
      }
    } finally {
      setBusyProductId(null);
    }
  };

  const handleDelete = async (product: OwnerProduct) => {
    setBusyProductId(product.id);
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await onRefresh();
        onToast(t("toast.productDeleted"));
      }
    } finally {
      setBusyProductId(null);
    }
  };

  const adjustDelta = Math.max(0, Math.floor(Number(adjustQty) || 0));
  const selectedVariantBase =
    adjustProduct?.variants && adjustProduct.variants.length > 0
      ? adjustProduct.variants[adjustVariantIdx]?.quantity ?? 0
      : adjustProduct?.stockQuantity ?? 0;

  const computedNewStock = adjustProduct
    ? adjustMode === "ADD"
      ? selectedVariantBase + adjustDelta
      : Math.max(0, selectedVariantBase - adjustDelta)
    : 0;

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-2xl font-bold tracking-tight text-neutral-900">
          {t("inv.title")}
        </h2>
        <p className="text-sm text-neutral-500 mt-1">{t("inv.subtitle")}</p>
      </header>

      {/* Register New Article Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white border border-neutral-200 rounded-xl p-5 space-y-5 shadow-sm"
      >
        <h3 className="text-sm font-semibold text-neutral-900 border-b border-neutral-100 pb-3">
          {t("inv.formTitle")}
        </h3>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Multi-Image Upload (1 to 4 images) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-neutral-600 uppercase tracking-wider">
                {t("inv.photoLabel")}
              </label>
              <span className="text-[11px] font-medium text-neutral-500">
                {t("inv.photosCount", { count: imageUrls.length })}
              </span>
            </div>

            {imageUrls.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-36 border-2 border-dashed border-neutral-300 rounded-xl bg-neutral-50 text-center p-3 text-neutral-400">
                <Camera className="w-6 h-6 mb-1" />
                <span className="text-[11px] font-medium text-neutral-500">
                  {t("inv.maxImagesHint")}
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {imageUrls.map((url, idx) => (
                  <div
                    key={idx}
                    className="relative aspect-square rounded-xl overflow-hidden border border-neutral-200 bg-neutral-100"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={`Preview ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(idx)}
                      title={t("inv.removePhoto")}
                      aria-label={t("inv.removePhoto")}
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center transition"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <label
                htmlFor="prod-image-camera"
                className={`cursor-pointer py-2 px-2.5 rounded-lg bg-black hover:bg-neutral-800 text-gold-400 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition ${
                  imageUrls.length >= MAX_IMAGES
                    ? "opacity-40 pointer-events-none"
                    : ""
                }`}
              >
                <Camera className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="truncate">{t("inv.tapCamera")}</span>
              </label>
              <label
                htmlFor="prod-image-gallery"
                className={`cursor-pointer py-2 px-2.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-800 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition ${
                  imageUrls.length >= MAX_IMAGES
                    ? "opacity-40 pointer-events-none"
                    : ""
                }`}
              >
                <ImagePlus className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="truncate">{t("inv.orUpload")}</span>
              </label>
            </div>

            <input
              id="prod-image-camera"
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleImageFiles}
              className="hidden"
            />
            <input
              id="prod-image-gallery"
              type="file"
              accept="image/*"
              multiple
              onChange={handleImageFiles}
              className="hidden"
            />
          </div>

          {/* Product Type, Dynamic Category & Color-Size-Qty Builder */}
          <div className="lg:col-span-2 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  {t("inv.articleName")}
                </label>
                <select
                  value={productType}
                  onChange={(e) =>
                    handleProductTypeChange(e.target.value as ProductTypeOption)
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400 bg-white font-medium"
                >
                  {PRODUCT_TYPES.map((typeOpt) => (
                    <option key={typeOpt} value={typeOpt}>
                      {typeOpt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  {t("inv.category")}
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400 bg-white"
                >
                  {availableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Color -> Size -> Quantity Builder */}
            <div className="space-y-3 bg-neutral-50 border border-neutral-200 rounded-xl p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-neutral-800">
                    {t("inv.colorSizeBuilderTitle")}
                  </div>
                  <p className="text-[11px] text-neutral-500">
                    {t("inv.colorSizeBuilderHint")}
                  </p>
                </div>
                {variants.length > 0 && (
                  <span className="text-[11px] font-bold text-gold-700 bg-gold-100 px-2.5 py-0.5 rounded-full">
                    {t("inv.addedVariantsLabel", { total: totalDraftUnits })}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                {/* Color */}
                <div className="sm:col-span-5 space-y-1">
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                    {t("inv.colorLabel")}
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      value={
                        PREDEFINED_COLORS.includes(
                          draftColor as (typeof PREDEFINED_COLORS)[number]
                        )
                          ? draftColor
                          : "__custom__"
                      }
                      onChange={(e) => {
                        if (e.target.value !== "__custom__") {
                          setDraftColor(e.target.value);
                        }
                      }}
                      className="w-1/2 px-2.5 py-2 text-xs border border-neutral-200 rounded-lg bg-white outline-none focus:border-neutral-400"
                    >
                      {PREDEFINED_COLORS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                      <option value="__custom__">Custom...</option>
                    </select>
                    <input
                      type="text"
                      value={draftColor}
                      onChange={(e) => setDraftColor(e.target.value)}
                      placeholder={t("inv.customColorPlaceholder")}
                      className="w-1/2 px-2.5 py-2 text-xs border border-neutral-200 rounded-lg bg-white outline-none focus:border-neutral-400"
                    />
                  </div>
                </div>

                {/* Size */}
                <div className="sm:col-span-3 space-y-1">
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                    {t("inv.sizeSelectLabel")}
                  </label>
                  <select
                    value={draftSize}
                    onChange={(e) => setDraftSize(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-semibold border border-neutral-200 rounded-lg bg-white outline-none focus:border-neutral-400"
                  >
                    {PREDEFINED_SIZES.map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Qty */}
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                    {t("inv.qtyInputLabel")}
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={draftQty}
                    onChange={(e) => setDraftQty(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-semibold border border-neutral-200 rounded-lg bg-white outline-none focus:border-neutral-400"
                  />
                </div>

                {/* Add Variant Button */}
                <div className="sm:col-span-2">
                  <button
                    type="button"
                    onClick={handleAddVariant}
                    className="w-full py-2 px-3 rounded-lg bg-black hover:bg-neutral-800 text-gold-400 text-xs font-semibold flex items-center justify-center gap-1 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t("inv.addVariantBtn").replace(/^\+\s*/, "")}</span>
                  </button>
                </div>
              </div>

              {/* Added Variants Chips */}
              {variants.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {variants.map((v, idx) => (
                    <span
                      key={`${v.color}-${v.size}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-neutral-300 text-xs font-medium text-neutral-800 shadow-xs"
                    >
                      <span className="font-semibold">{v.color}</span>
                      <span className="text-neutral-400">·</span>
                      <span className="font-bold">{v.size}</span>
                      <span className="px-1.5 py-0.2 rounded-full bg-neutral-100 text-[11px] font-bold text-neutral-900">
                        ×{v.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveVariant(idx)}
                        className="text-neutral-400 hover:text-red-600 transition"
                        aria-label={t("common.remove")}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* China Sourcing Cost Calculator (Auto-generates Landed Cost) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-gold-50/70 border border-gold-200 rounded-xl p-3.5">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  {t("inv.chinaPrice")}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={chinaPrice}
                  onChange={(e) => handleChinaPriceChange(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg bg-white outline-none focus:border-neutral-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  {t("inv.costTaxPct")}
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={costTaxPct}
                  onChange={(e) => handleCostTaxPctChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg bg-white outline-none focus:border-neutral-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  {t("inv.landedPrice")}
                </label>
                <input
                  type="text"
                  readOnly
                  value={originalPrice ? fmt(parseFloat(originalPrice)) : "—"}
                  title={t("inv.autoCalculated")}
                  className="w-full px-3 py-2 text-sm font-bold text-neutral-900 border border-gold-300 rounded-lg bg-white/80 outline-none cursor-default"
                />
              </div>
            </div>

            {/* Three-Tier Pricing & Description */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  {t("inv.originalPrice")}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  {t("inv.minimumPrice")}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={minimumPrice}
                  onChange={(e) => setMinimumPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  {t("inv.taxedPrice")}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={taxedPrice}
                  onChange={(e) => setTaxedPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  {t("inv.description")}
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t("inv.descriptionPlaceholder")}
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-neutral-100">
          <div className="flex items-center gap-2 text-[11px] text-neutral-500">
            <ShieldCheck className="w-4 h-4 text-gold-600 flex-shrink-0" />
            <span>{t("inv.confidentialNote")}</span>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded-lg bg-black hover:bg-neutral-800 disabled:opacity-60 text-white text-sm font-medium transition flex items-center justify-center gap-2 flex-shrink-0"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {submitting ? t("inv.registering") : t("inv.registerBtn")}
            </span>
          </button>
        </div>
      </form>

      {/* Inventory Search + Table */}
      {products.length > 0 && (
        <div className="flex items-stretch bg-white border border-neutral-200 rounded-xl overflow-hidden shadow-sm focus-within:border-neutral-400 transition">
          <div className="pl-4 flex items-center text-neutral-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={invSearch}
            onChange={(e) => setInvSearch(e.target.value)}
            placeholder={t("catalog.searchPlaceholder")}
            className="flex-1 px-3 py-2.5 text-sm bg-transparent outline-none text-neutral-900 placeholder:text-neutral-400"
          />
          {invSearch && (
            <button
              type="button"
              onClick={() => setInvSearch("")}
              className="px-3 text-xs text-neutral-400 hover:text-black"
            >
              {t("common.clear")}
            </button>
          )}
        </div>
      )}

      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        {products.length === 0 ? (
          <div className="p-8 sm:p-10 text-center space-y-3">
            <div className="w-11 h-11 rounded-full bg-neutral-100 mx-auto flex items-center justify-center text-neutral-500">
              <Package className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-semibold text-neutral-900">
                {t("inv.emptyTitle")}
              </h4>
              <p className="text-xs text-neutral-500 max-w-md mx-auto leading-relaxed">
                {t("inv.emptyDesc")}
              </p>
            </div>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            {t("catalog.noMatch")} &quot;{invSearch}&quot;.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-50 border-b border-neutral-200 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                  <th className="py-3 px-4">{t("inv.colArticle")}</th>
                  <th className="py-3 px-4">{t("inv.colBarcode")}</th>
                  <th className="py-3 px-4">{t("inv.colSizeStock")}</th>
                  <th className="py-3 px-4 text-right">{t("inv.colOriginal")}</th>
                  <th className="py-3 px-4 text-right">{t("inv.colMin")}</th>
                  <th className="py-3 px-4 text-right">{t("inv.colTaxed")}</th>
                  <th className="py-3 px-4 text-right">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {filteredProducts.map((p) => (
                  <tr
                    key={p.id}
                    className={`hover:bg-neutral-50/70 ${
                      p.isArchived ? "opacity-55 bg-neutral-50" : ""
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-neutral-100 overflow-hidden flex-shrink-0 flex items-center justify-center text-[10px] text-neutral-400">
                          {p.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={p.imageUrl}
                              alt={p.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            p.size
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-neutral-900 flex items-center gap-1.5">
                            <span>{p.name}</span>
                            {p.isArchived && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-neutral-200 text-neutral-600 uppercase">
                                {t("common.archived")}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-neutral-500 truncate max-w-[180px]">
                            {p.category} · {p.description || "—"}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <BarcodeCanvas value={p.barcode} height={7} scale={1.5} />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-neutral-700 font-semibold">
                          {t("inv.stockPrefix")}: {p.stockQuantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustProduct(p);
                            setAdjustVariantIdx(0);
                            setAdjustMode("ADD");
                            setAdjustQty("10");
                          }}
                          className="px-2 py-0.5 rounded-md border border-neutral-300 bg-white hover:bg-neutral-100 text-[10px] font-semibold text-neutral-800 inline-flex items-center gap-1 transition"
                        >
                          <SlidersHorizontal className="w-2.5 h-2.5" />
                          <span>{t("inv.restockBtn")}</span>
                        </button>
                      </div>
                      {p.variants && p.variants.length > 0 ? (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {p.variants.map((v, i) => (
                            <span
                              key={i}
                              className="px-1.5 py-0.5 rounded bg-neutral-100 border border-neutral-200 text-[10px] font-medium text-neutral-700"
                            >
                              {v.color} · {v.size} ({v.quantity})
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] text-neutral-500 mt-0.5">
                          {p.size}
                        </div>
                      )}
                      {(p.advancedQuantity > 0 || p.outOfShopQuantity > 0) && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {p.advancedQuantity > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">
                              {t("inv.advancedSignal", {
                                count: p.advancedQuantity,
                              })}
                            </span>
                          )}
                          {p.outOfShopQuantity > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-semibold">
                              {t("inv.outOfShopSignal", {
                                count: p.outOfShopQuantity,
                              })}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-medium text-neutral-600">
                      {fmt(p.originalPrice)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-amber-700">
                      {fmt(p.minimumPrice)}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-neutral-900">
                      {fmt(p.taxedPrice)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setLabelProduct(p)}
                          title={t("inv.printTag")}
                          className="p-1.5 rounded-md border border-neutral-200 hover:bg-neutral-100 text-neutral-700 transition"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyProductId === p.id}
                          onClick={() => handleArchiveToggle(p)}
                          title={
                            p.isArchived
                              ? t("common.restore")
                              : t("common.archive")
                          }
                          className="p-1.5 rounded-md border border-neutral-200 hover:bg-neutral-100 disabled:opacity-50 text-neutral-700 transition"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyProductId === p.id}
                          onClick={() => handleDelete(p)}
                          title={t("common.delete")}
                          className="p-1.5 rounded-md border border-red-200 hover:bg-red-50 disabled:opacity-50 text-red-600 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <BarcodeLabelModal
        product={labelProduct}
        shopName={shopName}
        currency={currency}
        onClose={() => setLabelProduct(null)}
      />

      {/* Adjust Stock Dialog Box (Add or Reduce — Owner Only) */}
      {adjustProduct && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmStockAdjust}
            className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl border border-neutral-200"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-neutral-900">
                {t("inv.restockTitle")}
              </h3>
              <button
                type="button"
                onClick={() => setAdjustProduct(null)}
                className="p-1 text-neutral-400 hover:text-black rounded-lg transition"
                aria-label={t("common.close")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs space-y-1">
              <div className="font-semibold text-neutral-900">
                {adjustProduct.name} — {adjustProduct.category}
              </div>
              <div className="text-[11px] font-mono text-neutral-500">
                {adjustProduct.barcode}
              </div>
              <div className="text-neutral-600 pt-1">
                {t("inv.currentStock")}:{" "}
                <span className="font-bold text-neutral-900">
                  {selectedVariantBase}
                </span>
              </div>
            </div>

            {adjustProduct.variants && adjustProduct.variants.length > 0 && (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-neutral-700">
                  {t("inv.selectVariantToAdjust")}
                </label>
                <select
                  value={adjustVariantIdx}
                  onChange={(e) => setAdjustVariantIdx(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-semibold border border-neutral-300 rounded-lg bg-white outline-none focus:border-black"
                >
                  {adjustProduct.variants.map((v, idx) => (
                    <option key={idx} value={idx}>
                      {v.color} · {v.size} ({v.quantity})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5 bg-neutral-100 p-1 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => setAdjustMode("ADD")}
                className={`py-2 rounded-lg transition ${
                  adjustMode === "ADD"
                    ? "bg-black text-gold-400 shadow-sm"
                    : "text-neutral-600 hover:text-neutral-900"
                }`}
              >
                {t("inv.addStockMode")}
              </button>
              <button
                type="button"
                onClick={() => setAdjustMode("REDUCE")}
                className={`py-2 rounded-lg transition ${
                  adjustMode === "REDUCE"
                    ? "bg-red-600 text-white shadow-sm"
                    : "text-neutral-600 hover:text-neutral-900"
                }`}
              >
                {t("inv.reduceStockMode")}
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-neutral-700">
                {t("inv.qtyToAdd")}
              </label>
              <input
                type="number"
                min="1"
                required
                autoFocus
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-semibold border border-neutral-300 rounded-lg outline-none focus:border-black"
              />
              <div className="flex gap-2">
                {[1, 5, 10, 20].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAdjustQty(String(preset))}
                    className="flex-1 py-1.5 rounded-lg border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-xs font-semibold text-neutral-700 transition"
                  >
                    {adjustMode === "ADD" ? `+${preset}` : `-${preset}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-gold-50 border border-gold-200">
              <span className="text-neutral-700 font-medium">
                {t("inv.newTotalStock")}:
              </span>
              <span className="font-bold text-neutral-900 text-sm">
                {computedNewStock}
              </span>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={adjusting}
                className="flex-1 py-2.5 rounded-xl bg-black hover:bg-neutral-800 disabled:opacity-60 text-gold-400 text-xs font-semibold transition flex items-center justify-center gap-1.5"
              >
                {adjusting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {adjusting ? t("inv.restocking") : t("inv.confirmRestock")}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setAdjustProduct(null)}
                className="px-4 py-2.5 rounded-xl border border-neutral-300 text-xs font-medium hover:bg-neutral-50 transition"
              >
                {t("common.cancel")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
