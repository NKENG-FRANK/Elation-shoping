"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  Loader2,
  PackageOpen,
  RotateCcw,
  Search,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { searchProducts } from "@/lib/search";
import type {
  EmployeeReceiptItem,
  HoldType,
  OwnerReceiptItem,
  ProductView,
  Receipt,
  StockHold,
} from "@/lib/types";

interface StockHoldsViewProps {
  holdType: HoldType;
  currency: string;
  products: ProductView[];
  holds: StockHold[];
  onRefresh: () => Promise<void>;
  onReceiptCreated: (
    receipt: Receipt<EmployeeReceiptItem> | Receipt<OwnerReceiptItem>
  ) => void;
  onToast: (message: string) => void;
}

export function StockHoldsView({
  holdType,
  currency,
  products,
  holds,
  onRefresh,
  onReceiptCreated,
  onToast,
}: StockHoldsViewProps) {
  const { locale, t } = useI18n();
  const isAdvanced = holdType === "ADVANCED";

  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("");
  const [advancePaid, setAdvancePaid] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tab, setTab] = useState<"ACTIVE" | "HISTORY">("ACTIVE");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const pickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const fmt = (amount: number) => `${currency}${Number(amount || 0).toFixed(2)}`;

  const availableProducts = useMemo(
    () =>
      products.filter(
        (p) =>
          !p.isArchived &&
          p.stockQuantity - p.advancedQuantity - p.outOfShopQuantity > 0
      ),
    [products]
  );

  const filteredPickerProducts = useMemo(
    () => searchProducts(availableProducts, pickerSearch),
    [availableProducts, pickerSearch]
  );

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === productId),
    [products, productId]
  );

  const filteredHolds = useMemo(() => {
    const byType = holds.filter((h) => h.holdType === holdType);
    if (tab === "ACTIVE") return byType.filter((h) => h.status === "ACTIVE");
    return byType.filter((h) => h.status !== "ACTIVE");
  }, [holds, holdType, tab]);

  const handleProductChange = (nextId: string) => {
    setProductId(nextId);
    const prod = products.find((p) => p.id === nextId);
    if (prod) {
      setUnitPrice(String(prod.taxedPrice));
    } else {
      setUnitPrice("");
    }
  };

  const handleCreate = async (e: FormEvent) => {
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
          productId,
          quantity: Math.max(1, parseInt(quantity, 10) || 1),
          unitPrice: parseFloat(unitPrice) || 0,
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
      setProductId("");
      setQuantity("1");
      setUnitPrice("");
      setAdvancePaid("");
      setClientName("");
      setClientPhone("");
      setNotes("");
      await onRefresh();
      onToast(t("toast.holdRecorded"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolve = async (
    hold: StockHold,
    action: "COMPLETE" | "RETURN"
  ) => {
    setBusyId(hold.id);
    try {
      const res = await fetch("/api/holds", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: hold.id,
          action,
          soldPrice: hold.unitPrice,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Failed to update.");
        return;
      }
      await onRefresh();
      if (action === "RETURN") {
        onToast(t("toast.holdReturned"));
        return;
      }
      if (data.receiptId) {
        const rcpRes = await fetch("/api/receipts", { cache: "no-store" });
        if (rcpRes.ok) {
          const rcpData = await rcpRes.json();
          const created = (
            rcpData.receipts as Array<
              Receipt<EmployeeReceiptItem> | Receipt<OwnerReceiptItem>
            >
          ).find((r) => r.id === data.receiptId);
          if (created) {
            onReceiptCreated(created);
            onToast(
              t("toast.holdCompleted", { num: created.receiptNumber })
            );
            return;
          }
        }
      }
      onToast(t("toast.receiptCreated", { num: "" }));
    } finally {
      setBusyId(null);
    }
  };

  const maxAvail = selectedProduct
    ? Math.max(
        1,
        selectedProduct.stockQuantity -
          selectedProduct.advancedQuantity -
          selectedProduct.outOfShopQuantity
      )
    : undefined;

  return (
    <section className="space-y-6">
      <header>
        <h2 className="text-2xl font-bold tracking-tight text-neutral-900">
          {isAdvanced ? t("hold.advTitle") : t("hold.outTitle")}
        </h2>
        <p className="text-sm text-neutral-500 mt-1">
          {isAdvanced ? t("hold.advSubtitle") : t("hold.outSubtitle")}
        </p>
      </header>

      {/* Record New Hold Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4 shadow-sm"
      >
        <h3 className="text-sm font-semibold text-neutral-900 border-b border-neutral-100 pb-3">
          {isAdvanced ? t("hold.newAdvBtn") : t("hold.newOutBtn")}
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div className="sm:col-span-2 lg:col-span-1 relative" ref={pickerRef}>
            <label className="block text-xs font-medium text-neutral-600 mb-1">
              {t("hold.selectProduct")}
            </label>
            <button
              type="button"
              onClick={() => setPickerOpen((o) => !o)}
              className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg bg-white hover:border-neutral-400 flex items-center justify-between gap-2 text-left transition"
            >
              {selectedProduct ? (
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-md bg-neutral-100 overflow-hidden flex-shrink-0 flex items-center justify-center text-[9px] font-semibold text-neutral-500">
                    {selectedProduct.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={selectedProduct.imageUrl}
                        alt={selectedProduct.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      selectedProduct.size
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-neutral-900 truncate">
                      {selectedProduct.name} ({selectedProduct.size})
                    </div>
                    <div className="text-[10px] font-mono text-neutral-500 truncate">
                      {selectedProduct.barcode} ·{" "}
                      {fmt(selectedProduct.taxedPrice)}
                    </div>
                  </div>
                </div>
              ) : (
                <span className="text-neutral-400 text-sm">
                  {t("hold.selectPlaceholder")}
                </span>
              )}
              <ChevronDown className="w-4 h-4 text-neutral-400 flex-shrink-0" />
            </button>

            {pickerOpen && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white border border-neutral-200 rounded-xl shadow-xl z-30 overflow-hidden">
                <div className="p-2 border-b border-neutral-100 flex items-center gap-2 bg-neutral-50">
                  <Search className="w-3.5 h-3.5 text-neutral-400 flex-shrink-0" />
                  <input
                    type="text"
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder={t("hold.searchProductPlaceholder")}
                    className="w-full text-xs bg-transparent outline-none text-neutral-900 placeholder:text-neutral-400"
                    autoFocus
                  />
                </div>
                <div className="max-h-64 overflow-y-auto divide-y divide-neutral-100">
                  {filteredPickerProducts.length === 0 ? (
                    <div className="p-4 text-center text-xs text-neutral-400">
                      {t("catalog.noMatch")} &quot;{pickerSearch}&quot;
                    </div>
                  ) : (
                    filteredPickerProducts.map((p) => {
                      const avail =
                        p.stockQuantity -
                        p.advancedQuantity -
                        p.outOfShopQuantity;
                      const isSelected = p.id === productId;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            handleProductChange(p.id);
                            setPickerOpen(false);
                            setPickerSearch("");
                          }}
                          className={`w-full px-3 py-2.5 flex items-center gap-3 text-left hover:bg-neutral-50 transition ${
                            isSelected ? "bg-gold-50" : ""
                          }`}
                        >
                          <div className="w-11 h-11 rounded-lg bg-neutral-100 overflow-hidden flex-shrink-0 flex items-center justify-center text-[10px] font-semibold text-neutral-500 border border-neutral-200">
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
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-neutral-900 truncate">
                              {p.name} ({p.size})
                            </div>
                            <div className="text-[10px] font-mono text-neutral-500 truncate">
                              {p.barcode} · {p.category}
                            </div>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <div className="text-xs font-bold text-neutral-900">
                              {fmt(p.taxedPrice)}
                            </div>
                            <div className="text-[10px] font-semibold text-emerald-700">
                              {t("inv.availablePrefix")}: {avail}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1">
              {t("hold.clientName")}
            </label>
            <input
              type="text"
              required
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
              max={maxAvail}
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
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
            />
          </div>

          {isAdvanced && (
            <div>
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

          <div className={isAdvanced ? "sm:col-span-2 lg:col-span-3" : ""}>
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

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={submitting || !productId}
            className="px-5 py-2.5 rounded-lg bg-black hover:bg-neutral-800 disabled:opacity-60 text-gold-400 text-xs font-semibold uppercase tracking-wider transition flex items-center gap-2"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {submitting
                ? t("hold.recording")
                : isAdvanced
                ? t("hold.newAdvBtn")
                : t("hold.newOutBtn")}
            </span>
          </button>
        </div>
      </form>

      {/* Tabs: Active vs History */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("ACTIVE")}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
            tab === "ACTIVE"
              ? "bg-black text-gold-400"
              : "bg-white border border-neutral-200 text-neutral-600 hover:text-black"
          }`}
        >
          {t("hold.activeTab")} (
          {
            holds.filter((h) => h.holdType === holdType && h.status === "ACTIVE")
              .length
          }
          )
        </button>
        <button
          type="button"
          onClick={() => setTab("HISTORY")}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
            tab === "HISTORY"
              ? "bg-black text-gold-400"
              : "bg-white border border-neutral-200 text-neutral-600 hover:text-black"
          }`}
        >
          {t("hold.resolvedTab")}
        </button>
      </div>

      {/* Holds List */}
      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        {filteredHolds.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="w-11 h-11 rounded-full bg-neutral-100 mx-auto flex items-center justify-center text-neutral-500">
              {isAdvanced ? (
                <BookmarkCheck className="w-5 h-5" />
              ) : (
                <PackageOpen className="w-5 h-5" />
              )}
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-neutral-900">
                {isAdvanced ? t("hold.emptyAdv") : t("hold.emptyOut")}
              </h3>
              <p className="text-xs text-neutral-500 max-w-md mx-auto leading-relaxed">
                {isAdvanced ? t("hold.emptyAdvDesc") : t("hold.emptyOutDesc")}
              </p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-50 border-b border-neutral-200 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                  <th className="py-3 px-4">{t("common.client")}</th>
                  <th className="py-3 px-4">{t("common.product")}</th>
                  <th className="py-3 px-3 text-center">{t("common.qty")}</th>
                  <th className="py-3 px-4 text-right">{t("common.total")}</th>
                  {isAdvanced && (
                    <th className="py-3 px-4 text-right">
                      {t("hold.balanceDue")}
                    </th>
                  )}
                  <th className="py-3 px-4">{t("common.dateAndTime")}</th>
                  <th className="py-3 px-4 text-right">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {filteredHolds.map((h) => {
                  const total = h.unitPrice * h.quantity;
                  const balance = Math.max(0, total - h.advancePaid);
                  return (
                    <tr key={h.id} className="hover:bg-neutral-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-neutral-900">
                          {h.clientName}
                        </div>
                        <div className="text-[11px] font-mono text-neutral-500">
                          {h.clientPhone}
                        </div>
                        {h.notes && (
                          <div className="text-[10px] text-neutral-400 mt-0.5">
                            {h.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-neutral-900">
                          {h.productName} ({h.productSize})
                        </div>
                        <div className="text-[10px] font-mono text-neutral-400">
                          {h.barcode}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center font-semibold">
                        {h.quantity}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-neutral-900">
                        {fmt(total)}
                      </td>
                      {isAdvanced && (
                        <td className="py-3 px-4 text-right">
                          <div className="font-bold text-amber-700">
                            {fmt(balance)}
                          </div>
                          <div className="text-[10px] text-neutral-400">
                            -{fmt(h.advancePaid)}
                          </div>
                        </td>
                      )}
                      <td className="py-3 px-4 text-neutral-600">
                        <div>
                          {new Date(h.createdAt).toLocaleDateString(
                            locale === "fr" ? "fr-FR" : "en-US"
                          )}
                        </div>
                        <div className="text-[10px] text-neutral-400">
                          {h.employeeName}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {h.status === "ACTIVE" ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === h.id}
                              onClick={() => handleResolve(h, "COMPLETE")}
                              className="px-2.5 py-1.5 rounded-lg bg-black hover:bg-neutral-800 disabled:opacity-50 text-gold-400 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                            >
                              {busyId === h.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3 h-3" />
                              )}
                              <span>
                                {isAdvanced
                                  ? t("hold.completeSale")
                                  : t("hold.markPaid")}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === h.id}
                              onClick={() => handleResolve(h, "RETURN")}
                              className="px-2.5 py-1.5 rounded-lg border border-neutral-300 hover:bg-neutral-100 disabled:opacity-50 text-neutral-700 text-[11px] font-medium inline-flex items-center gap-1 transition"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>{t("hold.markReturned")}</span>
                            </button>
                          </div>
                        ) : (
                          <div className="text-right">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                h.status === "COMPLETED"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-neutral-200 text-neutral-700"
                              }`}
                            >
                              {h.status === "COMPLETED"
                                ? t("hold.statusCompleted")
                                : t("hold.statusReturned")}
                            </span>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
