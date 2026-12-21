"use client";

import { useRef } from "react";
import { useReactToPrint } from "react-to-print";
import { Printer, X } from "lucide-react";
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
    documentTitle: receipt ? `Receipt-${receipt.receiptNumber}` : "Receipt",
  });

  if (!receipt) return null;

  const fmt = (amount: number) => `${currency}${Number(amount || 0).toFixed(2)}`;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-2xl border border-neutral-200">
        <div ref={printRef} className="space-y-4 bg-white p-1">
          <div className="text-center border-b border-dashed border-neutral-300 pb-3">
            <h3 className="text-base font-bold text-neutral-900">{shopName}</h3>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              {t("rcp.receiptLabel")}{" "}
              <span className="font-mono font-semibold text-neutral-800">
                #{receipt.receiptNumber}
              </span>
            </p>
            <p className="text-[10px] text-neutral-400">
              {new Date(receipt.createdAt).toLocaleString(
                locale === "fr" ? "fr-FR" : "en-US"
              )}
            </p>
          </div>

          <div className="text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-neutral-500">{t("common.client")}:</span>
              <span className="font-medium text-neutral-900">
                {receipt.clientName}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">{t("common.servedBy")}:</span>
              <span className="text-neutral-700">{receipt.employeeName}</span>
            </div>
          </div>

          <div className="border-t border-b border-dashed border-neutral-300 py-3 space-y-2 text-xs">
            <div className="grid grid-cols-12 text-[10px] font-bold uppercase text-neutral-400">
              <div className="col-span-6">{t("common.item")}</div>
              <div className="col-span-2 text-center">{t("common.qty")}</div>
              <div className="col-span-4 text-right">{t("common.amount")}</div>
            </div>
            <div className="space-y-2">
              {receipt.items.map((item) => (
                <div key={item.id} className="grid grid-cols-12 items-start">
                  <div className="col-span-6">
                    <div className="font-medium text-neutral-900">
                      {item.name} ({item.size})
                    </div>
                    <div className="text-[10px] font-mono text-neutral-400">
                      {item.barcode}
                    </div>
                  </div>
                  <div className="col-span-2 text-center">{item.quantity}</div>
                  <div className="col-span-4 text-right font-medium">
                    {fmt(item.soldPrice * item.quantity)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1 text-xs">
            <div className="flex justify-between text-neutral-600">
              <span>{t("common.subtotal")}</span>
              <span>{fmt(receipt.subtotal)}</span>
            </div>
            <div className="flex justify-between text-neutral-600">
              <span>{t("common.discount")}</span>
              <span>-{fmt(receipt.discount)}</span>
            </div>
            {receipt.taxAmount > 0 && (
              <div className="flex justify-between text-neutral-600">
                <span>{t("common.tax")}</span>
                <span>{fmt(receipt.taxAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-bold text-neutral-900 pt-2 border-t border-neutral-200">
              <span>{t("common.total")}</span>
              <span>{fmt(receipt.totalAmount)}</span>
            </div>
          </div>

          <p className="text-center text-[10px] text-neutral-400 pt-1">
            {t("rcp.thankYou")}
          </p>
        </div>

        <div className="flex gap-2 pt-2 no-print">
          <button
            type="button"
            onClick={() => handlePrint()}
            className="flex-1 py-2.5 rounded-lg bg-black text-white text-xs font-semibold hover:bg-neutral-800 transition flex items-center justify-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t("rcp.printBtn")}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg border border-neutral-300 text-xs font-medium hover:bg-neutral-50 transition flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" />
            <span>{t("common.close")}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
