import { NextResponse } from "next/server";
import {
  forbiddenResponse,
  getSessionUser,
  unauthorizedResponse,
} from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type {
  CategoryBreakdown,
  PeriodMetrics,
  ProductBreakdown,
} from "@/lib/types";

interface JoinedLine {
  productId: string;
  barcode: string;
  name: string;
  category: string;
  size: string;
  quantity: number;
  soldPrice: number;
  originalPrice: number;
  minimumPrice: number;
}

interface JoinedReceipt {
  id: string;
  createdAt: string;
  items: JoinedLine[];
}

function computePeriodMetrics(receipts: JoinedReceipt[]): PeriodMetrics {
  let revenue = 0;
  let cost = 0;
  let unitsSold = 0;
  let aboveOrAtMinCount = 0;
  let aboveOrAtMinProfit = 0;
  let belowMinCount = 0;
  let belowMinProfit = 0;

  for (const r of receipts) {
    for (const item of r.items) {
      const lineRev = item.soldPrice * item.quantity;
      const lineCost = item.originalPrice * item.quantity;
      const lineProfit = lineRev - lineCost;

      revenue += lineRev;
      cost += lineCost;
      unitsSold += item.quantity;

      if (item.soldPrice >= item.minimumPrice) {
        aboveOrAtMinCount += item.quantity;
        aboveOrAtMinProfit += lineProfit;
      } else {
        belowMinCount += item.quantity;
        belowMinProfit += lineProfit;
      }
    }
  }

  const netProfit = revenue - cost;
  const marginPct = revenue > 0 ? (netProfit / revenue) * 100 : 0;

  return {
    receiptCount: receipts.length,
    unitsSold,
    revenue,
    cost,
    netProfit,
    marginPct,
    aboveOrAtMinCount,
    aboveOrAtMinProfit,
    belowMinCount,
    belowMinProfit,
  };
}

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();
  if (user.role !== "OWNER") return forbiddenResponse();

  const { searchParams } = new URL(req.url);
  const now = new Date();
  const monthParam = Number(searchParams.get("month"));
  const yearParam = Number(searchParams.get("year"));

  const month =
    Number.isInteger(monthParam) && monthParam >= 0 && monthParam <= 11
      ? monthParam
      : now.getUTCMonth();
  const year =
    Number.isInteger(yearParam) && yearParam >= 2000 && yearParam <= 2100
      ? yearParam
      : now.getUTCFullYear();
  const startDate = searchParams.get("startDate") || undefined;
  const endDate = searchParams.get("endDate") || undefined;

  const admin = createSupabaseAdminClient();
  const { data: receiptRows, error: rcpErr } = await admin
    .from("receipts")
    .select("id, created_at")
    .order("created_at", { ascending: false });

  if (rcpErr) {
    return NextResponse.json({ error: rcpErr.message }, { status: 500 });
  }

  const rows = receiptRows || [];
  let joinedReceipts: JoinedReceipt[] = [];

  if (rows.length > 0) {
    const { data: itemRows } = await admin
      .from("receipt_items")
      .select("id, receipt_id, product_id, barcode, name, category, size, quantity, sold_price")
      .in(
        "receipt_id",
        rows.map((r) => r.id)
      );

    const items = itemRows || [];
    const snapMap = new Map<string, { original: number; minimum: number }>();

    if (items.length > 0) {
      const { data: snapRows } = await admin
        .from("receipt_item_snapshots")
        .select("receipt_item_id, snapshot_original_price, snapshot_minimum_price")
        .in(
          "receipt_item_id",
          items.map((i) => i.id)
        );
      for (const s of snapRows || []) {
        snapMap.set(s.receipt_item_id, {
          original: Number(s.snapshot_original_price),
          minimum: Number(s.snapshot_minimum_price),
        });
      }
    }

    const itemsByReceipt = new Map<string, JoinedLine[]>();
    for (const i of items) {
      const snap = snapMap.get(i.id);
      const arr = itemsByReceipt.get(i.receipt_id) || [];
      arr.push({
        productId: i.product_id || i.barcode,
        barcode: i.barcode,
        name: i.name,
        category: i.category || "Clothing",
        size: i.size,
        quantity: Number(i.quantity),
        soldPrice: Number(i.sold_price),
        originalPrice: snap?.original ?? 0,
        minimumPrice: snap?.minimum ?? 0,
      });
      itemsByReceipt.set(i.receipt_id, arr);
    }

    joinedReceipts = rows.map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      items: itemsByReceipt.get(r.id) || [],
    }));
  }

  const monthlyReceipts = joinedReceipts.filter((r) => {
    const d = new Date(r.createdAt);
    return d.getUTCMonth() === month && d.getUTCFullYear() === year;
  });

  const yearlyReceipts = joinedReceipts.filter(
    (r) => new Date(r.createdAt).getUTCFullYear() === year
  );

  let customReceipts: JoinedReceipt[] | undefined;
  if (startDate || endDate) {
    const startMs = startDate ? new Date(startDate).getTime() : 0;
    const endMs = endDate
      ? new Date(`${endDate}T23:59:59.999Z`).getTime()
      : Number.MAX_SAFE_INTEGER;
    customReceipts = joinedReceipts.filter((r) => {
      const t = new Date(r.createdAt).getTime();
      return t >= startMs && t <= endMs;
    });
  }

  const breakdownSource = customReceipts ?? monthlyReceipts;
  const catMap = new Map<string, CategoryBreakdown>();
  const prodMap = new Map<string, ProductBreakdown>();

  for (const r of breakdownSource) {
    for (const item of r.items) {
      const lineRev = item.soldPrice * item.quantity;
      const lineCost = item.originalPrice * item.quantity;
      const lineProfit = lineRev - lineCost;
      const isAbove = item.soldPrice >= item.minimumPrice;

      const cat = catMap.get(item.category) || {
        category: item.category,
        unitsSold: 0,
        revenue: 0,
        profit: 0,
        marginPct: 0,
      };
      cat.unitsSold += item.quantity;
      cat.revenue += lineRev;
      cat.profit += lineProfit;
      cat.marginPct = cat.revenue > 0 ? (cat.profit / cat.revenue) * 100 : 0;
      catMap.set(item.category, cat);

      const prod = prodMap.get(item.productId) || {
        productId: item.productId,
        name: item.name,
        barcode: item.barcode,
        category: item.category,
        size: item.size,
        unitsSold: 0,
        revenue: 0,
        profit: 0,
        aboveOrAtMinCount: 0,
        belowMinCount: 0,
      };
      prod.unitsSold += item.quantity;
      prod.revenue += lineRev;
      prod.profit += lineProfit;
      if (isAbove) prod.aboveOrAtMinCount += item.quantity;
      else prod.belowMinCount += item.quantity;
      prodMap.set(item.productId, prod);
    }
  }

  return NextResponse.json({
    month,
    year,
    monthly: computePeriodMetrics(monthlyReceipts),
    yearly: computePeriodMetrics(yearlyReceipts),
    custom: customReceipts ? computePeriodMetrics(customReceipts) : undefined,
    byCategory: Array.from(catMap.values()).sort(
      (a, b) => b.revenue - a.revenue
    ),
    byProduct: Array.from(prodMap.values()).sort(
      (a, b) => b.unitsSold - a.unitsSold
    ),
  });
}
