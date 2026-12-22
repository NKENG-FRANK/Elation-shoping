"use client";

import { useRef } from "react";
import { useReactToPrint } from "react-to-print";
import { Phone, Printer, User, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { EmployeeReceiptItem, OwnerReceiptItem, Receipt } from "@/lib/types";

interface ReceiptModalProps {
  receipt: Receipt<EmployeeReceiptItem> | Receipt<OwnerReceiptItem> | null;
  shopName: string;
  currency: string;
  onClose: () => void;
}

export function ReceiptModal({
  receipt,
  shopName,
  currency,
  onClose,
}: ReceiptModalProps) {
  const { locale, t } = useI18n();
  const printRef = useRef<HTMLDivElement | null>(null);
  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: receipt ? `ELATION-Receipt-${receipt.receiptNumber}` : "Receipt",
  });

  if (!receipt) return null;

  const fmt = (amount: number) => `${currency}${Number(amount || 0).toFixed(2)}`;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-[2px] z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-sm w-full overflow-hidden shadow-2xl border border-neutral-200">
        {/* Printable Receipt Area */}
        <div ref={printRef} className="bg-white text-neutral-900">
          {/* Top Luxury Banner */}
          <div className="bg-neutral-950 text-white px-6 py-5 text-center relative">
            <div className="w-12 h-12 rounded-xl bg-white p-1.5 mx-auto mb-2.5 flex items-center justify-center shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt="ELATION"
                className="w-full h-full object-contain"
              />
            </div>
            <h3 className="text-sm font-bold tracking-[0.2em] uppercase text-white">
              {shopName}
            </h3>
            <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-gold-400/15 border border-gold-400/40 text-gold-300 text-[11px] font-mono font-semibold">
              <span>{t("rcp.receiptLabel")}</span>
              <span>#{receipt.receiptNumber}</span>
            </div>
            <p className="text-[10px] text-neutral-400 mt-2">
              {new Date(receipt.createdAt).toLocaleString(
                locale === "fr" ? "fr-FR" : "en-US"
              )}
            </p>
          </div>

          <div className="p-5 space-y-4">
            {/* Client & Staff Card */}
            <div className="rounded-xl bg-neutral-50 border border-neutral-200/80 p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-neutral-500 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-neutral-400" />
                  <span>{t("common.client")}</span>
                </span>
                <span className="font-semibold text-neutral-900 text-right">
                  {receipt.clientName}
                </span>
              </div>
              {receipt.clientPhone && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-neutral-500 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-neutral-400" />
                    <span>{t("common.phone")}</span>
                  </span>
                  <span className="font-mono font-medium text-neutral-800 text-right">
                    {receipt.clientPhone}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-200/70">
                <span className="text-neutral-500">{t("common.servedBy")}</span>
                <span className="text-neutral-700 font-medium">
                  {receipt.employeeName}
                </span>
              </div>
            </div>

            {/* Itemized Lines */}
            <div className="space-y-2.5 text-xs">
              <div className="grid grid-cols-12 text-[10px] font-bold uppercase tracking-wider text-neutral-400 border-b border-neutral-200 pb-1.5">
                <div className="col-span-6">{t("common.item")}</div>
                <div className="col-span-2 text-center">{t("common.qty")}</div>
                <div className="col-span-4 text-right">{t("common.amount")}</div>
              </div>
              <div className="divide-y divide-dashed divide-neutral-200">
                {receipt.items.map((item) => (
                  <div
                    key={item.id}
                    className="py-2 grid grid-cols-12 items-start gap-1"
                  >
                    <div className="col-span-6">
                      <div className="font-semibold text-neutral-900 leading-snug">
                        {item.name}
                      </div>
                      <div className="text-[10px] text-neutral-500 font-mono">
                        {item.size} · {item.barcode}
                      </div>
                    </div>
                    <div className="col-span-2 text-center font-medium text-neutral-700">
                      ×{item.quantity}
                    </div>
                    <div className="col-span-4 text-right font-semibold text-neutral-900">
                      {fmt(item.soldPrice * item.quantity)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Totals Breakdown */}
            <div className="border-t-2 border-dashed border-neutral-200 pt-3 space-y-1.5 text-xs">
              <div className="flex justify-between text-neutral-600">
                <span>{t("common.subtotal")}</span>
                <span>{fmt(receipt.subtotal)}</span>
              </div>
              {receipt.discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>{t("common.discount")}</span>
                  <span>-{fmt(receipt.discount)}</span>
                </div>
              )}
              {receipt.taxAmount > 0 && (
                <div className="flex justify-between text-neutral-600">
                  <span>{t("common.tax")}</span>
                  <span>{fmt(receipt.taxAmount)}</span>
                </div>
              )}
              <div className="flex justify-between items-center text-base font-bold text-neutral-950 pt-2.5 mt-1 border-t border-neutral-200">
                <span className="uppercase tracking-wider text-xs text-neutral-500">
                  {t("common.total")}
                </span>
                <span className="text-lg text-neutral-950">
                  {fmt(receipt.totalAmount)}
                </span>
              </div>
            </div>

            {/* Footer */}
            <div className="text-center pt-2 border-t border-neutral-100 space-y-1">
              <p className="text-[11px] font-medium text-neutral-600">
                {t("rcp.thankYou")}
              </p>
              <p className="text-[9px] uppercase tracking-[0.2em] text-gold-600 font-semibold">
                ELATION
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="px-5 pb-5 pt-1 flex gap-2 no-print bg-white">
          <button
            type="button"
            onClick={() => handlePrint()}
            className="flex-1 py-2.5 rounded-xl bg-black text-gold-400 text-xs font-semibold hover:bg-neutral-800 transition flex items-center justify-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t("rcp.printBtn")}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-neutral-300 text-xs font-medium hover:bg-neutral-50 transition flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" />
            <span>{t("common.close")}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
