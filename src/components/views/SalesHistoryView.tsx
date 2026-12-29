"use client";

import { useMemo, useState } from "react";
import { Loader2, ReceiptText, Search, XCircle } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { searchReceipts } from "@/lib/search";
import type { EmployeeReceiptItem, OwnerReceiptItem, Receipt } from "@/lib/types";

interface SalesHistoryViewProps {
  currency: string;
  isOwner: boolean;
  receipts: Array<Receipt<EmployeeReceiptItem> | Receipt<OwnerReceiptItem>>;
  onViewReceipt: (
    receipt: Receipt<EmployeeReceiptItem> | Receipt<OwnerReceiptItem>
  ) => void;
  onCancelSale?: (
    receipt: Receipt<EmployeeReceiptItem> | Receipt<OwnerReceiptItem>
  ) => Promise<void>;
}

export function SalesHistoryView({
  currency,
  isOwner,
  receipts,
  onViewReceipt,
  onCancelSale,
}: SalesHistoryViewProps) {
  const { locale, t } = useI18n();
  const [query, setQuery] = useState("");
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const fmt = (amount: number) => `${currency}${Number(amount || 0).toFixed(2)}`;

  const filtered = useMemo(
    () => searchReceipts(receipts, query),
    [receipts, query]
  );

  return (
    <section className="space-y-5">
      <header>
        <h2 className="text-2xl font-bold tracking-tight text-neutral-900">
          {t("hist.title")}
        </h2>
        <p className="text-sm text-neutral-500 mt-1">{t("hist.subtitle")}</p>
      </header>

      <div className="flex items-stretch bg-white border border-neutral-200 rounded-xl overflow-hidden shadow-sm focus-within:border-neutral-400 transition">
        <div className="pl-4 flex items-center text-neutral-400">
          <Search className="w-4 h-4" />
        </div>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("hist.searchPlaceholder")}
          className="flex-1 px-3 py-3 text-sm bg-transparent outline-none text-neutral-900 placeholder:text-neutral-400"
        />
      </div>

      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        {receipts.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="w-11 h-11 rounded-full bg-neutral-100 mx-auto flex items-center justify-center text-neutral-500">
              <ReceiptText className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-neutral-900">
                {t("hist.emptyTitle")}
              </h3>
              <p className="text-xs text-neutral-500 max-w-md mx-auto leading-relaxed">
                {t("hist.emptyDesc")}
              </p>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            {t("catalog.noMatch")} &quot;{query}&quot;.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-50 border-b border-neutral-200 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                  <th className="py-3 px-4">{t("rep.receiptHash")}</th>
                  <th className="py-3 px-4">{t("common.dateAndTime")}</th>
                  <th className="py-3 px-4">{t("common.client")}</th>
                  <th className="py-3 px-4">{t("common.phone")}</th>
                  <th className="py-3 px-4">{t("common.servedBy")}</th>
                  <th className="py-3 px-4 text-center">{t("hist.itemsCol")}</th>
                  <th className="py-3 px-4 text-right">{t("common.total")}</th>
                  <th className="py-3 px-4 text-right">{t("common.action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {filtered.map((r) => {
                  const qty = r.items.reduce((s, i) => s + i.quantity, 0);
                  return (
                    <tr key={r.id} className="hover:bg-neutral-50/70">
                      <td className="py-3 px-4 font-mono font-semibold text-neutral-900">
                        #{r.receiptNumber}
                      </td>
                      <td className="py-3 px-4 text-neutral-600">
                        {new Date(r.createdAt).toLocaleString(
                          locale === "fr" ? "fr-FR" : "en-US"
                        )}
                      </td>
                      <td className="py-3 px-4 font-medium text-neutral-900">
                        {r.clientName}
                      </td>
                      <td className="py-3 px-4 font-mono text-neutral-600">
                        {r.clientPhone || "—"}
                      </td>
                      <td className="py-3 px-4 text-neutral-600">
                        {r.employeeName}
                      </td>
                      <td className="py-3 px-4 text-center text-neutral-600">
                        {qty}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-neutral-900">
                        {fmt(r.totalAmount)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onViewReceipt(r)}
                            className="px-2.5 py-1 rounded-md bg-black text-gold-400 hover:bg-neutral-800 text-[11px] font-semibold transition"
                          >
                            {t("rep.viewReceipt")}
                          </button>
                          {isOwner && onCancelSale && (
                            <button
                              type="button"
                              disabled={cancellingId === r.id}
                              onClick={async () => {
                                const ok = window.confirm(
                                  t("hist.cancelConfirm", {
                                    num: r.receiptNumber,
                                  })
                                );
                                if (!ok) return;
                                setCancellingId(r.id);
                                try {
                                  await onCancelSale(r);
                                } finally {
                                  setCancellingId(null);
                                }
                              }}
                              className="px-2.5 py-1 rounded-md border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 text-[11px] font-medium inline-flex items-center gap-1 transition"
                            >
                              {cancellingId === r.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <XCircle className="w-3 h-3" />
                              )}
                              <span>{t("hist.cancelSale")}</span>
                            </button>
                          )}
                        </div>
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
