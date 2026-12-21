"use client";

import { X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { ParkedSale } from "@/lib/types";

interface ParkedSalesModalProps {
  open: boolean;
  parkedSales: ParkedSale[];
  onClose: () => void;
  onRestore: (id: string) => void;
}

export function ParkedSalesModal({
  open,
  parkedSales,
  onClose,
  onRestore,
}: ParkedSalesModalProps) {
  const { t } = useI18n();
  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-neutral-900">
            {t("parked.title")}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-neutral-400 hover:text-black rounded-lg transition"
            aria-label={t("common.close")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
          {parkedSales.length === 0 ? (
            <div className="text-center text-neutral-500 py-6">
              {t("parked.empty")}
            </div>
          ) : (
            parkedSales.map((p) => {
              const count = p.items.reduce((s, i) => s + i.quantity, 0);
              return (
                <div
                  key={p.id}
                  className="p-3 border border-neutral-200 rounded-xl flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold text-neutral-900">
                      {p.clientName}
                    </div>
                    <div className="text-[11px] text-neutral-500">
                      {count} {t("common.units")} ·{" "}
                      {new Date(p.parkedAt).toLocaleTimeString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRestore(p.id)}
                    className="px-3 py-1.5 rounded-lg bg-black text-white text-[11px] font-medium hover:bg-neutral-800 transition"
                  >
                    {t("common.restore")}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
