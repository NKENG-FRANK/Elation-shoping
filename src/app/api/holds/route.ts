import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AdvancePayment, HoldType, StockHold } from "@/lib/types";

function mapRow(row: Record<string, unknown>): StockHold {
  return {
    id: String(row.id),
    holdType: row.hold_type as HoldType,
    status: row.status as StockHold["status"],
    productId: String(row.product_id),
    barcode: String(row.barcode),
    productName: String(row.product_name),
    productSize: String(row.product_size),
    quantity: Number(row.quantity),
    unitPrice: Number(row.unit_price ?? 0),
    advancePaid: Number(row.advance_paid ?? 0),
    payments: Array.isArray(row.payments)
      ? (row.payments as AdvancePayment[])
      : [],
    clientName: String(row.client_name),
    clientPhone: String(row.client_phone),
    notes: String(row.notes ?? ""),
    employeeId: row.employee_id ? String(row.employee_id) : "",
    employeeName: String(row.employee_name ?? ""),
    receiptId: row.receipt_id ? String(row.receipt_id) : null,
    createdAt: String(row.created_at),
    resolvedAt: row.resolved_at ? String(row.resolved_at) : null,
  };
}

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  const { searchParams } = new URL(req.url);
  const typeParam = searchParams.get("type");

  const admin = createSupabaseAdminClient();
  let query = admin
    .from("stock_holds")
    .select("*")
    .order("created_at", { ascending: false });

  if (typeParam === "ADVANCED" || typeParam === "OUT_OF_SHOP") {
    query = query.eq("hold_type", typeParam);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    holds: (data || []).map((r) => mapRow(r as Record<string, unknown>)),
  });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const body = (await req.json()) as {
      holdType?: HoldType;
      productId?: string;
      quantity?: number;
      unitPrice?: number;
      advancePaid?: number;
      clientName?: string;
      clientPhone?: string;
      notes?: string;
    };

    const holdType = body.holdType;
    if (holdType !== "ADVANCED" && holdType !== "OUT_OF_SHOP") {
      return NextResponse.json({ error: "Invalid hold type." }, { status: 400 });
    }

    const clientName = (body.clientName || "").trim();
    const clientPhone = (body.clientPhone || "").trim();
    if (!clientName || !clientPhone) {
      return NextResponse.json(
        { error: "Client name and phone number are required." },
        { status: 400 }
      );
    }

    const quantity = Math.max(1, Math.floor(Number(body.quantity ?? 1) || 1));
    const admin = createSupabaseAdminClient();

    const { data: prod } = await admin
      .from("products")
      .select("id, barcode, name, size, stock_quantity, taxed_price, is_archived")
      .eq("id", body.productId || "")
      .maybeSingle();

    if (!prod || prod.is_archived) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    const { data: activeHolds } = await admin
      .from("stock_holds")
      .select("quantity")
      .eq("product_id", prod.id)
      .eq("status", "ACTIVE");

    const heldQty = (activeHolds || []).reduce(
      (sum, h) => sum + Number(h.quantity || 0),
      0
    );
    const available = Number(prod.stock_quantity) - heldQty;

    if (available < quantity) {
      return NextResponse.json(
        {
          error: `Only ${Math.max(0, available)} unreserved unit(s) available for ${prod.name}.`,
        },
        { status: 400 }
      );
    }

    const unitPrice = Math.max(
      0,
      Number(body.unitPrice ?? prod.taxed_price) || 0
    );
    const advancePaid =
      holdType === "ADVANCED"
        ? Math.max(0, Number(body.advancePaid ?? 0) || 0)
        : 0;

    const initialPayments: AdvancePayment[] =
      holdType === "ADVANCED" && advancePaid > 0
        ? [
            {
              id: `pay_${crypto.randomUUID()}`,
              amount: advancePaid,
              note: "Initial advance",
              employeeId: user.id,
              employeeName: user.name,
              paidAt: new Date().toISOString(),
            },
          ]
        : [];

    let { data: inserted, error } = await admin
      .from("stock_holds")
      .insert({
        hold_type: holdType,
        status: "ACTIVE",
        product_id: prod.id,
        barcode: prod.barcode,
        product_name: prod.name,
        product_size: prod.size,
        quantity,
        unit_price: unitPrice,
        advance_paid: advancePaid,
        payments: initialPayments,
        client_name: clientName,
        client_phone: clientPhone,
        notes: (body.notes || "").trim(),
        employee_id: user.id,
        employee_name: user.name,
      })
      .select("*")
      .single();

    if (error && error.message?.includes("payments")) {
      const fallback = await admin
        .from("stock_holds")
        .insert({
          hold_type: holdType,
          status: "ACTIVE",
          product_id: prod.id,
          barcode: prod.barcode,
          product_name: prod.name,
          product_size: prod.size,
          quantity,
          unit_price: unitPrice,
          advance_paid: advancePaid,
          client_name: clientName,
          client_phone: clientPhone,
          notes: (body.notes || "").trim(),
          employee_id: user.id,
          employee_name: user.name,
        })
        .select("*")
        .single();
      inserted = fallback.data;
      error = fallback.error;
    }

    if (error || !inserted) {
      return NextResponse.json(
        { error: error?.message || "Failed to record hold." },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { hold: mapRow(inserted as Record<string, unknown>) },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create record.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const body = (await req.json()) as {
      id?: string;
      action?: "COMPLETE" | "RETURN" | "ADD_PAYMENT";
      soldPrice?: number;
      paymentAmount?: number;
      paymentNote?: string;
    };

    if (
      !body.id ||
      (body.action !== "COMPLETE" &&
        body.action !== "RETURN" &&
        body.action !== "ADD_PAYMENT")
    ) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { data: hold } = await admin
      .from("stock_holds")
      .select("*")
      .eq("id", body.id)
      .maybeSingle();

    if (!hold) {
      return NextResponse.json({ error: "Record not found." }, { status: 404 });
    }
    if (hold.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "This record has already been resolved." },
        { status: 400 }
      );
    }

    const existingPayments: AdvancePayment[] = Array.isArray(hold.payments)
      ? (hold.payments as AdvancePayment[])
      : Number(hold.advance_paid ?? 0) > 0
      ? [
          {
            id: `pay_init_${hold.id}`,
            amount: Number(hold.advance_paid),
            note: "Initial advance",
            employeeId: hold.employee_id ? String(hold.employee_id) : "",
            employeeName: String(hold.employee_name || ""),
            paidAt: String(hold.created_at),
          },
        ]
      : [];

    if (body.action === "ADD_PAYMENT") {
      const paymentAmount = Math.max(0, Number(body.paymentAmount ?? 0) || 0);
      if (paymentAmount <= 0) {
        return NextResponse.json(
          { error: "Payment amount must be greater than 0." },
          { status: 400 }
        );
      }

      const newPayment: AdvancePayment = {
        id: `pay_${crypto.randomUUID()}`,
        amount: paymentAmount,
        note: (body.paymentNote || "").trim() || "Installment",
        employeeId: user.id,
        employeeName: user.name,
        paidAt: new Date().toISOString(),
      };

      const updatedPayments = [...existingPayments, newPayment];
      const totalPrice = Number(hold.unit_price) * Number(hold.quantity);
      const newTotalPaid = Number(hold.advance_paid ?? 0) + paymentAmount;

      // Not yet fully paid -> save installment & return updated hold
      if (newTotalPaid < totalPrice - 0.009) {
        let { data: updated, error } = await admin
          .from("stock_holds")
          .update({
            advance_paid: newTotalPaid,
            payments: updatedPayments,
          })
          .eq("id", hold.id)
          .select("*")
          .single();

        if (error && error.message?.includes("payments")) {
          const fallback = await admin
            .from("stock_holds")
            .update({ advance_paid: newTotalPaid })
            .eq("id", hold.id)
            .select("*")
            .single();
          updated = fallback.data;
          error = fallback.error;
        }

        if (error || !updated) {
          return NextResponse.json(
            { error: error?.message || "Failed to record payment." },
            { status: 400 }
          );
        }

        return NextResponse.json({
          hold: mapRow(updated as Record<string, unknown>),
          autoCompleted: false,
        });
      }

      // 100% paid -> automatically finalize sale & create receipt
      const supabase = await createSupabaseServerClient();
      if (!supabase) {
        return NextResponse.json(
          { error: "Supabase is not configured." },
          { status: 500 }
        );
      }

      const { data: receiptId, error: rpcError } = await supabase.rpc(
        "finalize_sale",
        {
          p_client_name: hold.client_name,
          p_discount: 0,
          p_promo: 0,
          p_items: [
            {
              productId: hold.product_id,
              quantity: Number(hold.quantity),
              soldPrice: Number(hold.unit_price),
            },
          ],
        }
      );

      if (rpcError || !receiptId) {
        return NextResponse.json(
          { error: rpcError?.message || "Failed to finalize sale." },
          { status: 400 }
        );
      }

      await admin
        .from("receipts")
        .update({ client_phone: hold.client_phone })
        .eq("id", receiptId as string);

      let { data: updated } = await admin
        .from("stock_holds")
        .update({
          status: "COMPLETED",
          advance_paid: totalPrice,
          payments: updatedPayments,
          receipt_id: receiptId as string,
          resolved_at: new Date().toISOString(),
        })
        .eq("id", hold.id)
        .select("*")
        .single();

      if (!updated) {
        const fallback = await admin
          .from("stock_holds")
          .update({
            status: "COMPLETED",
            advance_paid: totalPrice,
            receipt_id: receiptId as string,
            resolved_at: new Date().toISOString(),
          })
          .eq("id", hold.id)
          .select("*")
          .single();
        updated = fallback.data;
      }

      return NextResponse.json({
        hold: updated ? mapRow(updated as Record<string, unknown>) : null,
        receiptId,
        autoCompleted: true,
      });
    }

    if (body.action === "RETURN") {
      const { data: updated, error } = await admin
        .from("stock_holds")
        .update({
          status: "RETURNED",
          resolved_at: new Date().toISOString(),
        })
        .eq("id", hold.id)
        .select("*")
        .single();

      if (error || !updated) {
        return NextResponse.json(
          { error: error?.message || "Failed to mark returned." },
          { status: 400 }
        );
      }
      return NextResponse.json({
        hold: mapRow(updated as Record<string, unknown>),
      });
    }

    // COMPLETE: Finalize sale via atomic RPC (decrements stock_quantity & snapshots pricing)
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase is not configured." },
        { status: 500 }
      );
    }

    const finalUnitPrice = Math.max(
      0,
      Number(body.soldPrice ?? hold.unit_price) || 0
    );

    const { data: receiptId, error: rpcError } = await supabase.rpc(
      "finalize_sale",
      {
        p_client_name: hold.client_name,
        p_discount: 0,
        p_promo: 0,
        p_items: [
          {
            productId: hold.product_id,
            quantity: Number(hold.quantity),
            soldPrice: finalUnitPrice,
          },
        ],
      }
    );

    if (rpcError || !receiptId) {
      return NextResponse.json(
        { error: rpcError?.message || "Failed to finalize sale." },
        { status: 400 }
      );
    }

    await admin
      .from("receipts")
      .update({ client_phone: hold.client_phone })
      .eq("id", receiptId as string);

    const { data: updated } = await admin
      .from("stock_holds")
      .update({
        status: "COMPLETED",
        receipt_id: receiptId as string,
        resolved_at: new Date().toISOString(),
      })
      .eq("id", hold.id)
      .select("*")
      .single();

    return NextResponse.json({
      hold: updated ? mapRow(updated as Record<string, unknown>) : null,
      receiptId,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update record.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
