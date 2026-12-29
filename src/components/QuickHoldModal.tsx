"use client";

import { useState, type FormEvent } from "react";
import { Loader2, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { HoldType, ProductView } from "@/lib/types";

interface QuickHoldModalProps {
  product: ProductView | null;
  holdType: HoldType;
  currency: string;
  onClose: () => void;
  onSuccess: () => Promise<void>;
  onToast: (message: string) => void;
}

export function QuickHoldModal({
  product,
  holdType,
  currency,
  onClose,
  onSuccess,
  onToast,
}: QuickHoldModalProps) {
  const { t } = useI18n();
  const isAdvanced = holdType === "ADVANCED";

  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState(
    product ? String(product.taxedPrice) : ""
  );
  const [advancePaid, setAdvancePaid] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!product) return null;

  const available = Math.max(
    1,
    product.stockQuantity - product.advancedQuantity - product.outOfShopQuantity
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !clientPhone.trim()) {
      onToast(t("toast.clientPhoneRequired"));
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/holds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          holdType,
          productId: product.id,
          quantity: Math.max(1, parseInt(quantity, 10) || 1),
          unitPrice:
            unitPrice !== "" ? parseFloat(unitPrice) || 0 : product.taxedPrice,
          advancePaid: isAdvanced ? parseFloat(advancePaid) || 0 : 0,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
          notes: notes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Failed to save.");
        return;
      }
      await onSuccess();
      onToast(t("toast.holdRecorded"));
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-[2px] z-50 flex items-center justify-center p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-neutral-200"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-neutral-900">
            {isAdvanced ? t("hold.newAdvBtn") : t("hold.newOutBtn")}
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

        {/* Selected Product Preview */}
        <div className="flex items-center gap-3 p-3 rounded-xl bg-neutral-50 border border-neutral-200">
          <div className="w-12 h-12 rounded-lg bg-neutral-200 overflow-hidden flex-shrink-0 flex items-center justify-center text-xs text-neutral-500">
            {product.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.imageUrl}
                alt={product.name}
                className="w-full h-full object-cover"
              />
            ) : (
              product.size
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-neutral-900 truncate">
              {product.name} ({product.size})
            </div>
            <div className="text-[11px] font-mono text-neutral-500">
              {product.barcode} · {currency}
              {product.taxedPrice.toFixed(2)}
            </div>
            <div className="text-[10px] text-emerald-700 font-semibold">
              {t("inv.availablePrefix")}: {available}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1">
              {t("hold.clientName")}
            </label>
            <input
              type="text"
              required
              autoFocus
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g., Claire Martin"
              className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1">
              {t("hold.clientPhone")}
            </label>
            <input
              type="tel"
              required
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              placeholder="+237 6XX XXX XXX"
              className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1">
              {t("hold.quantity")}
            </label>
            <input
              type="number"
              min="1"
              max={available}
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1">
              {t("hold.unitPrice")}
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={unitPrice || String(product.taxedPrice)}
              onChange={(e) => setUnitPrice(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
            />
          </div>
          {isAdvanced && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-neutral-600 mb-1">
                {t("hold.advancePaid")}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={advancePaid}
                onChange={(e) => setAdvancePaid(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
              />
            </div>
          )}
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-neutral-600 mb-1">
              {t("hold.notes")}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t("hold.notesPlaceholder")}
              className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
            />
          </div>
        </div>

        <div className="flex gap-2 pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 py-2.5 rounded-xl bg-black hover:bg-neutral-800 disabled:opacity-60 text-gold-400 text-xs font-semibold uppercase tracking-wider transition flex items-center justify-center gap-1.5"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{submitting ? t("hold.recording") : t("common.confirm")}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-neutral-300 text-xs font-medium hover:bg-neutral-50 transition"
          >
            {t("common.cancel")}
          </button>
        </div>
      </form>
    </div>
  );
}
