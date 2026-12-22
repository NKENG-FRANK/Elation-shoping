"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  Archive,
  Camera,
  ImagePlus,
  Loader2,
  Package,
  Plus,
  Printer,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { BarcodeCanvas } from "@/components/BarcodeCanvas";
import { BarcodeLabelModal } from "@/components/BarcodeLabelModal";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import type { OwnerProduct } from "@/lib/types";

interface InventoryViewProps {
  products: OwnerProduct[];
  shopName: string;
  currency: string;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
}

const CATEGORIES = [
  "Clothing",
  "Accessories",
  "Footwear",
  "Outerwear",
  "Bags",
  "Other",
] as const;

export function InventoryView({
  products,
  shopName,
  currency,
  onRefresh,
  onToast,
}: InventoryViewProps) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("Clothing");
  const [size, setSize] = useState("");
  const [stockQuantity, setStockQuantity] = useState("1");
  const [originalPrice, setOriginalPrice] = useState("");
  const [minimumPrice, setMinimumPrice] = useState("");
  const [taxedPrice, setTaxedPrice] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [labelProduct, setLabelProduct] = useState<OwnerProduct | null>(null);
  const [restockProduct, setRestockProduct] = useState<OwnerProduct | null>(null);
  const [restockQty, setRestockQty] = useState("10");
  const [restocking, setRestocking] = useState(false);

  const fmt = (amount: number) => `${currency}${Number(amount || 0).toFixed(2)}`;

  const translateCategory = (cat: string) => {
    const key = `cat.${cat}` as TranslationKey;
    const translated = t(key);
    return translated === key ? cat : translated;
  };

  const handleImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result;
      if (typeof result === "string") {
        setImageUrl(result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          category,
          size,
          description,
          stockQuantity: parseInt(stockQuantity, 10) || 0,
          originalPrice: parseFloat(originalPrice) || 0,
          minimumPrice: parseFloat(minimumPrice) || 0,
          taxedPrice: parseFloat(taxedPrice) || 0,
          imageUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || t("toast.productFailed"));
        return;
      }
      setName("");
      setSize("");
      setStockQuantity("1");
      setOriginalPrice("");
      setMinimumPrice("");
      setTaxedPrice("");
      setDescription("");
      setImageUrl("");
      await onRefresh();
      onToast(
        `${t("toast.productAdded")} ${data.product.name} (${data.product.barcode})`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmRestock = async (e: FormEvent) => {
    e.preventDefault();
    if (!restockProduct) return;
    const addAmount = Math.max(1, Math.floor(Number(restockQty) || 0));
    if (addAmount <= 0) return;
    setRestocking(true);
    try {
      const nextQty = restockProduct.stockQuantity + addAmount;
      const res = await fetch(`/api/products/${restockProduct.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stockQuantity: nextQty }),
      });
      if (res.ok) {
        await onRefresh();
        onToast(
          t("toast.stockUpdated", { name: restockProduct.name, qty: nextQty })
        );
        setRestockProduct(null);
        setRestockQty("10");
      }
    } finally {
      setRestocking(false);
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
        className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4 shadow-sm"
      >
        <h3 className="text-sm font-semibold text-neutral-900 border-b border-neutral-100 pb-3">
          {t("inv.formTitle")}
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <label className="block text-xs font-medium text-neutral-600 uppercase tracking-wider">
              {t("inv.photoLabel")}
            </label>
            <div className="flex flex-col items-center justify-center h-36 border-2 border-dashed border-neutral-300 rounded-xl bg-neutral-50 overflow-hidden relative">
              {imageUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageUrl}
                    alt="Product preview"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setImageUrl("")}
                    title={t("inv.removePhoto")}
                    aria-label={t("inv.removePhoto")}
                    className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center transition"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <div className="text-center p-3 text-neutral-400">
                  <Camera className="w-6 h-6 mx-auto mb-1" />
                  <span className="text-[11px] font-medium text-neutral-500">
                    {t("inv.photoLabel")}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label
                htmlFor="prod-image-camera"
                className="cursor-pointer py-2 px-2.5 rounded-lg bg-black hover:bg-neutral-800 text-gold-400 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <Camera className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="truncate">{t("inv.tapCamera")}</span>
              </label>
              <label
                htmlFor="prod-image-gallery"
                className="cursor-pointer py-2 px-2.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-800 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition"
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
              onChange={handleImageChange}
              className="hidden"
            />
            <input
              id="prod-image-gallery"
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              className="hidden"
            />
          </div>

          <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">
                {t("inv.articleName")}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("inv.articlePlaceholder")}
                className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
              />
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
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {translateCategory(cat)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">
                {t("inv.sizeLabel")}
              </label>
              <input
                type="text"
                required
                value={size}
                onChange={(e) => setSize(e.target.value)}
                placeholder={t("inv.sizePlaceholder")}
                className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">
                {t("inv.stockQty")}
              </label>
              <input
                type="number"
                min="0"
                required
                value={stockQuantity}
                onChange={(e) => setStockQuantity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
              />
            </div>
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

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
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

      {/* Inventory Table */}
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
                {products.map((p) => (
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
                            {translateCategory(p.category)} ·{" "}
                            {p.description || "—"}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <BarcodeCanvas value={p.barcode} height={7} scale={1.5} />
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium">{p.size}</div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span className="text-[11px] text-neutral-600 font-medium">
                          {t("inv.stockPrefix")}: {p.stockQuantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setRestockProduct(p);
                            setRestockQty("10");
                          }}
                          className="px-2 py-0.5 rounded-md border border-neutral-300 bg-white hover:bg-neutral-100 text-[10px] font-semibold text-neutral-800 inline-flex items-center gap-1 transition"
                        >
                          <Plus className="w-2.5 h-2.5" />
                          <span>{t("inv.restockBtn")}</span>
                        </button>
                      </div>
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

      {/* Restock Dialog Box */}
      {restockProduct && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmRestock}
            className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl border border-neutral-200"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-neutral-900">
                {t("inv.restockTitle")}
              </h3>
              <button
                type="button"
                onClick={() => setRestockProduct(null)}
                className="p-1 text-neutral-400 hover:text-black rounded-lg transition"
                aria-label={t("common.close")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs space-y-1">
              <div className="font-semibold text-neutral-900">
                {restockProduct.name} ({restockProduct.size})
              </div>
              <div className="text-[11px] font-mono text-neutral-500">
                {restockProduct.barcode}
              </div>
              <div className="text-neutral-600 pt-1">
                {t("inv.currentStock")}:{" "}
                <span className="font-bold text-neutral-900">
                  {restockProduct.stockQuantity}
                </span>
              </div>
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
                value={restockQty}
                onChange={(e) => setRestockQty(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-semibold border border-neutral-300 rounded-lg outline-none focus:border-black"
              />
              <div className="flex gap-2">
                {[5, 10, 20, 50].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRestockQty(String(preset))}
                    className="flex-1 py-1.5 rounded-lg border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-xs font-semibold text-neutral-700 transition"
                  >
                    +{preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-gold-50 border border-gold-200">
              <span className="text-neutral-700 font-medium">
                {t("inv.newTotalStock")}:
              </span>
              <span className="font-bold text-neutral-900 text-sm">
                {restockProduct.stockQuantity +
                  Math.max(0, Math.floor(Number(restockQty) || 0))}
              </span>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={restocking}
                className="flex-1 py-2.5 rounded-xl bg-black hover:bg-neutral-800 disabled:opacity-60 text-gold-400 text-xs font-semibold transition flex items-center justify-center gap-1.5"
              >
                {restocking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {restocking ? t("inv.restocking") : t("inv.confirmRestock")}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setRestockProduct(null)}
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
