import { NextResponse } from "next/server";
import {
  forbiddenResponse,
  getSessionUser,
  unauthorizedResponse,
} from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  EmployeeReceiptItem,
  OwnerReceiptItem,
  PriceTier,
  Receipt,
} from "@/lib/types";

async function loadReceiptById(
  receiptId: string,
  role: "OWNER" | "EMPLOYEE"
): Promise<Receipt<EmployeeReceiptItem> | Receipt<OwnerReceiptItem> | null> {
  const admin = createSupabaseAdminClient();
  const { data: r } = await admin
    .from("receipts")
    .select(
      "id, receipt_number, client_name, client_phone, employee_id, employee_name, subtotal, discount, tax_amount, total_amount, created_at"
    )
    .eq("id", receiptId)
    .maybeSingle();

  if (!r) return null;

  const { data: items } = await admin
    .from("receipt_items")
    .select(
      "id, product_id, barcode, name, category, size, quantity, sold_price, snapshot_taxed_price"
    )
    .eq("receipt_id", receiptId);

  const itemList = items || [];

  if (role !== "OWNER") {
    return {
      id: r.id,
      receiptNumber: Number(r.receipt_number),
      clientName: r.client_name,
      clientPhone: r.client_phone || "",
      employeeId: r.employee_id || "",
      employeeName: r.employee_name,
      subtotal: Number(r.subtotal),
      discount: Number(r.discount),
      taxAmount: Number(r.tax_amount),
      totalAmount: Number(r.total_amount),
      createdAt: r.created_at,
      items: itemList.map((i) => ({
        id: i.id,
        productId: i.product_id || "",
        barcode: i.barcode,
        name: i.name,
        category: i.category,
        size: i.size,
        quantity: Number(i.quantity),
        soldPrice: Number(i.sold_price),
        snapshotTaxedPrice: Number(i.snapshot_taxed_price),
      })),
    };
  }

  const snapMap = new Map<
    string,
    { original: number; minimum: number; tier: PriceTier }
  >();
  if (itemList.length > 0) {
    const { data: snaps } = await admin
      .from("receipt_item_snapshots")
      .select(
        "receipt_item_id, snapshot_original_price, snapshot_minimum_price, price_tier"
      )
      .in(
        "receipt_item_id",
        itemList.map((i) => i.id)
      );
    for (const s of snaps || []) {
      snapMap.set(s.receipt_item_id, {
        original: Number(s.snapshot_original_price),
        minimum: Number(s.snapshot_minimum_price),
        tier: s.price_tier as PriceTier,
      });
    }
  }

  return {
    id: r.id,
    receiptNumber: Number(r.receipt_number),
    clientName: r.client_name,
    clientPhone: r.client_phone || "",
    employeeId: r.employee_id || "",
    employeeName: r.employee_name,
    subtotal: Number(r.subtotal),
    discount: Number(r.discount),
    taxAmount: Number(r.tax_amount),
    totalAmount: Number(r.total_amount),
    createdAt: r.created_at,
    items: itemList.map((i) => {
      const snap = snapMap.get(i.id);
      return {
        id: i.id,
        productId: i.product_id || "",
        barcode: i.barcode,
        name: i.name,
        category: i.category,
        size: i.size,
        quantity: Number(i.quantity),
        soldPrice: Number(i.sold_price),
        snapshotTaxedPrice: Number(i.snapshot_taxed_price),
        snapshotOriginalPrice: snap?.original ?? 0,
        snapshotMinimumPrice: snap?.minimum ?? 0,
        priceTier: snap?.tier ?? "ABOVE_OR_AT_MIN",
      };
    }),
  };
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  const admin = createSupabaseAdminClient();
  const { data: rows, error } = await admin
    .from("receipts")
    .select(
      "id, receipt_number, client_name, client_phone, employee_id, employee_name, subtotal, discount, tax_amount, total_amount, created_at"
    )
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const receiptRows = rows || [];
  if (receiptRows.length === 0) {
    return NextResponse.json({ receipts: [] });
  }

  const { data: allItems } = await admin
    .from("receipt_items")
    .select(
      "id, receipt_id, product_id, barcode, name, category, size, quantity, sold_price, snapshot_taxed_price"
    )
    .in(
      "receipt_id",
      receiptRows.map((r) => r.id)
    );

  const itemsByReceipt = new Map<string, typeof allItems>();
  for (const item of allItems || []) {
    const arr = itemsByReceipt.get(item.receipt_id) || [];
    arr.push(item);
    itemsByReceipt.set(item.receipt_id, arr);
  }

  const snapMap = new Map<
    string,
    { original: number; minimum: number; tier: PriceTier }
  >();

  if (user.role === "OWNER" && allItems && allItems.length > 0) {
    const { data: snaps } = await admin
      .from("receipt_item_snapshots")
      .select(
        "receipt_item_id, snapshot_original_price, snapshot_minimum_price, price_tier"
      )
      .in(
        "receipt_item_id",
        allItems.map((i) => i.id)
      );
    for (const s of snaps || []) {
      snapMap.set(s.receipt_item_id, {
        original: Number(s.snapshot_original_price),
        minimum: Number(s.snapshot_minimum_price),
        tier: s.price_tier as PriceTier,
      });
    }
  }

  const receipts = receiptRows.map((r) => {
    const rItems = itemsByReceipt.get(r.id) || [];
    return {
      id: r.id,
      receiptNumber: Number(r.receipt_number),
      clientName: r.client_name,
      clientPhone: r.client_phone || "",
      employeeId: r.employee_id || "",
      employeeName: r.employee_name,
      subtotal: Number(r.subtotal),
      discount: Number(r.discount),
      taxAmount: Number(r.tax_amount),
      totalAmount: Number(r.total_amount),
      createdAt: r.created_at,
      items: rItems.map((i) => {
        const base: EmployeeReceiptItem = {
          id: i.id,
          productId: i.product_id || "",
          barcode: i.barcode,
          name: i.name,
          category: i.category,
          size: i.size,
          quantity: Number(i.quantity),
          soldPrice: Number(i.sold_price),
          snapshotTaxedPrice: Number(i.snapshot_taxed_price),
        };
        if (user.role !== "OWNER") return base;
        const snap = snapMap.get(i.id);
        return {
          ...base,
          snapshotOriginalPrice: snap?.original ?? 0,
          snapshotMinimumPrice: snap?.minimum ?? 0,
          priceTier: snap?.tier ?? "ABOVE_OR_AT_MIN",
        };
      }),
    };
  });

  return NextResponse.json({ receipts });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const body = (await req.json()) as {
      clientName?: string;
      clientPhone?: string;
      discount?: number;
      promo?: number;
      items?: Array<{
        productId: string;
        quantity: number;
        soldPrice: number;
        color?: string;
        size?: string;
      }>;
    };

    const clientName = (body.clientName || "").trim();
    const clientPhone = (body.clientPhone || "").trim();

    if (!clientName || !clientPhone) {
      return NextResponse.json(
        { error: "Client name and phone number are required." },
        { status: 400 }
      );
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json({ error: "Cart is empty." }, { status: 400 });
    }

    // Call atomic PostgreSQL RPC using the authenticated user's Supabase client
    // so `auth.uid()` is properly set inside `finalize_sale`.
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase is not configured." },
        { status: 500 }
      );
    }

    const { data: receiptId, error } = await supabase.rpc("finalize_sale", {
      p_client_name: clientName,
      p_discount: Math.max(0, Number(body.discount ?? 0) || 0),
      p_promo: Math.max(0, Number(body.promo ?? 0) || 0),
      p_items: body.items.map((item) => ({
        productId: item.productId,
        quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
        soldPrice: Math.max(0, Number(item.soldPrice) || 0),
      })),
    });

    if (error || !receiptId) {
      return NextResponse.json(
        { error: error?.message || "Failed to finalize receipt." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    await admin
      .from("receipts")
      .update({ client_phone: clientPhone })
      .eq("id", receiptId as string);

    // Sync variant quantities & receipt_items size label if color/size were selected
    for (const item of body.items) {
      if (!item.size && !item.color) continue;
      const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));

      if (item.color) {
        const label = item.size ? `${item.color} · ${item.size}` : item.color;
        await admin
          .from("receipt_items")
          .update({ size: label })
          .eq("receipt_id", receiptId as string)
          .eq("product_id", item.productId);
      }

      const { data: prodRow } = await admin
        .from("products")
        .select("variants")
        .eq("id", item.productId)
        .maybeSingle();

      const variants = Array.isArray(prodRow?.variants)
        ? (prodRow.variants as Array<{
            color: string;
            size: string;
            quantity: number;
          }>)
        : [];

      if (variants.length > 0) {
        let remainingToDeduct = qty;
        const updatedVariants = variants.map((v) => {
          if (remainingToDeduct <= 0) return v;
          const colorMatch = !item.color || v.color === item.color;
          const sizeMatch = !item.size || v.size === item.size;
          if (colorMatch && sizeMatch && v.quantity > 0) {
            const take = Math.min(v.quantity, remainingToDeduct);
            remainingToDeduct -= take;
            return { ...v, quantity: v.quantity - take };
          }
          return v;
        });
        await admin
          .from("products")
          .update({ variants: updatedVariants })
          .eq("id", item.productId);
      }
    }

    const receipt = await loadReceiptById(receiptId as string, user.role);
    return NextResponse.json({ receipt }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to finalize receipt.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

/**
 * Cancel a completed sale (OWNER ONLY):
 * Restores product stock quantities, unlinks any stock_holds, and deletes the receipt.
 */
export async function DELETE(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();
  if (user.role !== "OWNER") return forbiddenResponse();

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing receipt id." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: receipt } = await admin
    .from("receipts")
    .select("id")
    .eq("id", id)
    .maybeSingle();

  if (!receipt) {
    return NextResponse.json({ error: "Receipt not found." }, { status: 404 });
  }

  // Restore stock for each item on the receipt
  const { data: items } = await admin
    .from("receipt_items")
    .select("product_id, quantity")
    .eq("receipt_id", id);

  for (const item of items || []) {
    if (!item.product_id) continue;
    const { data: prod } = await admin
      .from("products")
      .select("stock_quantity")
      .eq("id", item.product_id)
      .maybeSingle();
    if (prod) {
      await admin
        .from("products")
        .update({
          stock_quantity: Number(prod.stock_quantity) + Number(item.quantity),
          updated_at: new Date().toISOString(),
        })
        .eq("id", item.product_id);
    }
  }

  // Release any stock_holds linked to this receipt
  await admin
    .from("stock_holds")
    .update({ receipt_id: null })
    .eq("receipt_id", id);

  const { error: delError } = await admin
    .from("receipts")
    .delete()
    .eq("id", id);

  if (delError) {
    return NextResponse.json({ error: delError.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
