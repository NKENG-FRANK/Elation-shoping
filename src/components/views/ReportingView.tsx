"use client";

import { useEffect, useState } from "react";
import {
  BarChart3,
  BookOpen,
  Calculator,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
} from "lucide-react";
import { MONTHS_BY_LOCALE, useI18n } from "@/lib/i18n";
import type {
  EmployeeReceiptItem,
  OwnerReceiptItem,
  Receipt,
  ReportingResponse,
} from "@/lib/types";

interface ReportingViewProps {
  currency: string;
  receipts: Array<Receipt<EmployeeReceiptItem> | Receipt<OwnerReceiptItem>>;
  refreshKey?: string;
  onViewReceipt: (
    receipt: Receipt<EmployeeReceiptItem> | Receipt<OwnerReceiptItem>
  ) => void;
}

export function ReportingView({
  currency,
  receipts,
  refreshKey = "",
  onViewReceipt,
}: ReportingViewProps) {
  const { locale, t } = useI18n();
  const months = MONTHS_BY_LOCALE[locale];
  const now = new Date();
  const [month, setMonth] = useState(now.getUTCMonth());
  const [year, setYear] = useState(now.getUTCFullYear());
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [report, setReport] = useState<ReportingResponse | null>(null);
  const [loadedKey, setLoadedKey] = useState<string>("");
  const [showGuide, setShowGuide] = useState<boolean>(false);

  const currentKey = `${month}-${year}-${startDate}-${endDate}-${refreshKey}`;
  const loading = loadedKey === "";

  const fmt = (amount: number) => `${currency}${Number(amount || 0).toFixed(2)}`;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const params = new URLSearchParams({
          month: String(month),
          year: String(year),
        });
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);
        const res = await fetch(`/api/reporting?${params.toString()}`);
        if (res.ok && !cancelled) {
          const data = (await res.json()) as ReportingResponse;
          setReport(data);
        }
      } finally {
        if (!cancelled) setLoadedKey(currentKey);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [month, year, startDate, endDate, currentKey]);

  const years = Array.from({ length: 6 }, (_, i) => now.getUTCFullYear() - i);

  const handleExportCsv = () => {
    if (!report) return;
    const rows = [
      [
        t("common.product"),
        "Barcode",
        t("inv.category"),
        t("common.size"),
        t("rep.unitsCol"),
        t("rep.moneyInLabel"),
        t("rep.trueProfitLabel"),
        "≥ Min",
        "< Min",
      ],
      ...report.byProduct.map((p) => [
        p.name,
        p.barcode,
        p.category,
        p.size,
        String(p.unitsSold),
        p.revenue.toFixed(2),
        p.profit.toFixed(2),
        String(p.aboveOrAtMinCount),
        String(p.belowMinCount),
      ]),
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `elation-report-${year}-${month + 1}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-neutral-900">
            {t("rep.title")}
          </h2>
          <p className="text-sm text-neutral-500 mt-1">{t("rep.subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGuide((s) => !s)}
            className="px-3 py-2 rounded-lg bg-gold-50 border border-gold-300 hover:bg-gold-100 text-xs font-semibold text-neutral-900 flex items-center gap-1.5 transition"
          >
            <BookOpen className="w-3.5 h-3.5 text-gold-700" />
            <span>{showGuide ? t("rep.guideHide") : t("rep.guideToggle")}</span>
            {showGuide ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="px-3 py-2 text-sm bg-white border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
          >
            {months.map((label, idx) => (
              <option key={label} value={idx}>
                {label}
              </option>
            ))}
          </select>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="px-3 py-2 text-sm bg-white border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!report || report.byProduct.length === 0}
            className="px-3 py-2 rounded-lg bg-white border border-neutral-200 hover:bg-neutral-50 disabled:opacity-50 text-xs font-medium text-neutral-800 flex items-center gap-1.5 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </header>

      {/* Plain-Language Guide: How Everything Is Calculated & What Each Section Does */}
      {showGuide && (
        <div className="bg-white border border-gold-300 rounded-2xl p-5 space-y-5 shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Simple Math Formulas */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-100 pb-2">
                <Calculator className="w-4 h-4 text-gold-600" />
                <span>{t("rep.guideCalcTitle")}</span>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-100">
                  <div className="font-bold text-neutral-900">
                    {t("rep.calcSales")}
                  </div>
                  <div className="text-neutral-600 mt-0.5">
                    {t("rep.calcSalesDesc")}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-100">
                  <div className="font-bold text-neutral-900">
                    {t("rep.calcCost")}
                  </div>
                  <div className="text-neutral-600 mt-0.5">
                    {t("rep.calcCostDesc")}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-200/70">
                  <div className="font-bold text-emerald-900">
                    {t("rep.calcProfit")}
                  </div>
                  <div className="text-emerald-800 mt-0.5">
                    {t("rep.calcProfitDesc")}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-100">
                  <div className="font-bold text-neutral-900">
                    {t("rep.calcMargin")}
                  </div>
                  <div className="text-neutral-600 mt-0.5">
                    {t("rep.calcMarginDesc")}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-amber-50/60 border border-amber-200/70">
                  <div className="font-bold text-amber-900">
                    {t("rep.calcMin")}
                  </div>
                  <div className="text-amber-800 mt-0.5">
                    {t("rep.calcMinDesc")}
                  </div>
                </div>
              </div>
            </div>

            {/* Function of Every Section */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-100 pb-2">
                <BookOpen className="w-4 h-4 text-gold-600" />
                <span>{t("rep.guideSectionsTitle")}</span>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-100">
                  <div className="font-bold text-neutral-900">
                    {t("rep.secMonthlyTitle")}
                  </div>
                  <div className="text-neutral-600 mt-0.5">
                    {t("rep.secMonthlyDesc")}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-100">
                  <div className="font-bold text-neutral-900">
                    {t("rep.secYearlyTitle")}
                  </div>
                  <div className="text-neutral-600 mt-0.5">
                    {t("rep.secYearlyDesc")}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-100">
                  <div className="font-bold text-neutral-900">
                    {t("rep.secCustomTitle")}
                  </div>
                  <div className="text-neutral-600 mt-0.5">
                    {t("rep.secCustomDesc")}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-100">
                  <div className="font-bold text-neutral-900">
                    {t("rep.secCategoryTitle")}
                  </div>
                  <div className="text-neutral-600 mt-0.5">
                    {t("rep.secCategoryDesc")}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-100">
                  <div className="font-bold text-neutral-900">
                    {t("rep.secReceiptsTitle")}
                  </div>
                  <div className="text-neutral-600 mt-0.5">
                    {t("rep.secReceiptsDesc")}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Custom Date Range Filter */}
      <div className="bg-white border border-neutral-200 rounded-xl p-4 flex flex-wrap items-center gap-3 text-xs">
        <span className="font-semibold text-neutral-700 uppercase tracking-wider text-[10px]">
          {t("rep.customPeriod")}
        </span>
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="px-2.5 py-1.5 border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
        />
        <span className="text-neutral-400">{t("rep.to")}</span>
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="px-2.5 py-1.5 border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
        />
        {(startDate || endDate) && (
          <button
            type="button"
            onClick={() => {
              setStartDate("");
              setEndDate("");
            }}
            className="text-neutral-500 hover:text-black underline"
          >
            {t("common.clear")}
          </button>
        )}
      </div>

      {loading ? (
        <div className="bg-white border border-neutral-200 rounded-xl p-12 text-center space-y-2">
          <Loader2 className="w-6 h-6 animate-spin mx-auto text-gold-500" />
          <p className="text-xs text-neutral-500">{t("rep.calculating")}</p>
        </div>
      ) : report && receipts.length === 0 ? (
        <div className="bg-white border border-dashed border-neutral-300 rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-gold-50 border border-gold-200 mx-auto flex items-center justify-center text-gold-600">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-neutral-900">
              {t("rep.emptyTitle")}
            </h3>
            <p className="text-xs text-neutral-500 max-w-md mx-auto leading-relaxed">
              {t("rep.emptyDesc")}
            </p>
          </div>
        </div>
      ) : report ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Monthly Summary */}
            <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                <h3 className="text-sm font-bold text-neutral-900">
                  {t("rep.monthlySummary")} ({months[month]})
                </h3>
                <span className="text-xs text-neutral-500">
                  {report.monthly.receiptCount} {t("rep.receiptsWord")} ·{" "}
                  {report.monthly.unitsSold} {t("common.units")}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-neutral-50">
                  <div className="text-neutral-500">{t("rep.moneyInLabel")}</div>
                  <div className="text-lg font-bold text-neutral-900 mt-0.5">
                    {fmt(report.monthly.revenue)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-neutral-50">
                  <div className="text-neutral-500">
                    {t("rep.trueProfitLabel")}
                  </div>
                  <div
                    className={`text-lg font-bold mt-0.5 ${
                      report.monthly.netProfit >= 0
                        ? "text-emerald-700"
                        : "text-red-600"
                    }`}
                  >
                    {fmt(report.monthly.netProfit)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-neutral-50">
                  <div className="text-neutral-500">
                    {t("rep.marginOut100Label")}
                  </div>
                  <div className="text-lg font-bold text-neutral-900 mt-0.5">
                    {report.monthly.marginPct.toFixed(1)}%
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-neutral-50">
                  <div className="text-neutral-500">{t("rep.costPaidLabel")}</div>
                  <div className="text-lg font-bold text-neutral-700 mt-0.5">
                    {fmt(report.monthly.cost)}
                  </div>
                </div>
              </div>
              <div className="text-xs space-y-1.5 pt-2 border-t border-neutral-100">
                <div className="flex justify-between">
                  <span className="text-neutral-600">
                    {t("rep.soldAbovePlain")} ({report.monthly.aboveOrAtMinCount}{" "}
                    {t("common.units")})
                  </span>
                  <span className="font-semibold text-emerald-700">
                    {fmt(report.monthly.aboveOrAtMinProfit)}{" "}
                    {t("rep.profitWord")}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600">
                    {t("rep.soldBelowPlain")} ({report.monthly.belowMinCount}{" "}
                    {t("common.units")})
                  </span>
                  <span className="font-semibold text-amber-700">
                    {fmt(report.monthly.belowMinProfit)} {t("rep.profitWord")}
                  </span>
                </div>
              </div>
            </div>

            {/* Yearly Summary */}
            <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                <h3 className="text-sm font-bold text-neutral-900">
                  {t("rep.yearlyMargin")} ({year})
                </h3>
                <span className="text-xs text-neutral-500">
                  {report.yearly.receiptCount} {t("rep.receiptsWord")} ·{" "}
                  {report.yearly.unitsSold} {t("common.units")}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-neutral-50">
                  <div className="text-neutral-500">{t("rep.moneyInLabel")}</div>
                  <div className="text-lg font-bold text-neutral-900 mt-0.5">
                    {fmt(report.yearly.revenue)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-neutral-50">
                  <div className="text-neutral-500">
                    {t("rep.trueProfitLabel")}
                  </div>
                  <div
                    className={`text-lg font-bold mt-0.5 ${
                      report.yearly.netProfit >= 0
                        ? "text-emerald-700"
                        : "text-red-600"
                    }`}
                  >
                    {fmt(report.yearly.netProfit)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-neutral-50">
                  <div className="text-neutral-500">
                    {t("rep.marginOut100Label")}
                  </div>
                  <div className="text-lg font-bold text-neutral-900 mt-0.5">
                    {report.yearly.marginPct.toFixed(1)}%
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-neutral-50">
                  <div className="text-neutral-500">{t("rep.costPaidLabel")}</div>
                  <div className="text-lg font-bold text-neutral-700 mt-0.5">
                    {fmt(report.yearly.cost)}
                  </div>
                </div>
              </div>
              <div className="text-xs space-y-1.5 pt-2 border-t border-neutral-100">
                <div className="flex justify-between">
                  <span className="text-neutral-600">
                    {t("rep.soldAbovePlain")} ({report.yearly.aboveOrAtMinCount}{" "}
                    {t("common.units")})
                  </span>
                  <span className="font-semibold text-emerald-700">
                    {fmt(report.yearly.aboveOrAtMinProfit)}{" "}
                    {t("rep.profitWord")}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600">
                    {t("rep.soldBelowPlain")} ({report.yearly.belowMinCount}{" "}
                    {t("common.units")})
                  </span>
                  <span className="font-semibold text-amber-700">
                    {fmt(report.yearly.belowMinProfit)} {t("rep.profitWord")}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {report.custom && (
            <div className="bg-white border border-gold-300/60 rounded-xl p-5 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-neutral-900">
                  {t("rep.customResult")}
                </h3>
                <span className="text-xs text-neutral-500">
                  {report.custom.receiptCount} {t("rep.receiptsWord")} ·{" "}
                  {report.custom.unitsSold} {t("common.units")}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-1">
                <div className="p-3 rounded-lg bg-gold-50">
                  <div className="text-neutral-600">{t("rep.moneyInLabel")}</div>
                  <div className="font-bold text-neutral-900 text-base">
                    {fmt(report.custom.revenue)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-gold-50">
                  <div className="text-neutral-600">
                    {t("rep.trueProfitLabel")}
                  </div>
                  <div className="font-bold text-emerald-700 text-base">
                    {fmt(report.custom.netProfit)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-gold-50">
                  <div className="text-neutral-600">{t("rep.margin")}</div>
                  <div className="font-bold text-neutral-900 text-base">
                    {report.custom.marginPct.toFixed(1)}%
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-gold-50">
                  <div className="text-neutral-600">≥ Min / &lt; Min</div>
                  <div className="font-bold text-neutral-900 text-base">
                    {report.custom.aboveOrAtMinCount} /{" "}
                    {report.custom.belowMinCount}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Sales by Category & Product */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-neutral-100 text-xs font-bold uppercase tracking-wider text-neutral-600">
                {t("rep.byCategory")}
              </div>
              {report.byCategory.length === 0 ? (
                <div className="p-6 text-center text-xs text-neutral-400">
                  {t("rep.noSalesPeriod")}
                </div>
              ) : (
                <div className="divide-y divide-neutral-100 text-xs">
                  {report.byCategory.map((c) => (
                    <div
                      key={c.category}
                      className="px-4 py-3 flex items-center justify-between"
                    >
                      <div>
                        <div className="font-semibold text-neutral-900">
                          {c.category}
                        </div>
                        <div className="text-[11px] text-neutral-500">
                          {c.unitsSold} {t("common.units")} ·{" "}
                          {c.marginPct.toFixed(1)}% {t("rep.margin").toLowerCase()}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-neutral-900">
                          {fmt(c.revenue)}
                        </div>
                        <div className="text-[11px] text-emerald-700 font-medium">
                          {fmt(c.profit)} {t("rep.profitWord")}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-2 bg-white border border-neutral-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-neutral-100 text-xs font-bold uppercase tracking-wider text-neutral-600">
                {t("rep.salesByProduct")}
              </div>
              {report.byProduct.length === 0 ? (
                <div className="p-6 text-center text-xs text-neutral-400">
                  {t("rep.noProdSalesPeriod")}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-neutral-50 border-b border-neutral-200 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        <th className="py-2.5 px-4">{t("common.product")}</th>
                        <th className="py-2.5 px-3 text-center">
                          {t("rep.unitsCol")}
                        </th>
                        <th className="py-2.5 px-3 text-center">≥ Min / &lt; Min</th>
                        <th className="py-2.5 px-4 text-right">
                          {t("rep.moneyInLabel")}
                        </th>
                        <th className="py-2.5 px-4 text-right">
                          {t("rep.trueProfitLabel")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {report.byProduct.map((p) => (
                        <tr key={p.productId}>
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-neutral-900">
                              {p.name} ({p.size})
                            </div>
                            <div className="text-[10px] font-mono text-neutral-400">
                              {p.barcode}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center font-medium">
                            {p.unitsSold}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className="text-emerald-700 font-semibold">
                              {p.aboveOrAtMinCount}
                            </span>{" "}
                            /{" "}
                            <span className="text-amber-700 font-semibold">
                              {p.belowMinCount}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-medium">
                            {fmt(p.revenue)}
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right font-bold ${
                              p.profit >= 0 ? "text-emerald-700" : "text-red-600"
                            }`}
                          >
                            {fmt(p.profit)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Recent Receipts Traceability */}
          <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-neutral-100 text-xs font-bold uppercase tracking-wider text-neutral-600">
              {t("rep.receiptsLog")}
            </div>
            {receipts.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-500">
                {t("rep.noReceiptsYet")}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-neutral-50 border-b border-neutral-200 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                      <th className="py-3 px-4">{t("rep.receiptHash")}</th>
                      <th className="py-3 px-4">{t("common.dateAndTime")}</th>
                      <th className="py-3 px-4">{t("common.client")}</th>
                      <th className="py-3 px-4">{t("common.servedBy")}</th>
                      <th className="py-3 px-4 text-right">
                        {t("common.total")}
                      </th>
                      <th className="py-3 px-4 text-right">
                        {t("common.action")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {receipts.map((r) => (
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
                        <td className="py-3 px-4 text-neutral-600">
                          {r.employeeName}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-neutral-900">
                          {fmt(r.totalAmount)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => onViewReceipt(r)}
                            className="text-neutral-900 underline font-medium hover:text-neutral-600"
                          >
                            {t("rep.viewReceipt")}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
