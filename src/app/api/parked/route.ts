import { NextResponse } from "next/server";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { CartItem } from "@/lib/types";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("parked_sales")
    .select("id, client_name, items_json, discount, promo, created_by, parked_at")
    .order("parked_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    parkedSales: (data || []).map((row) => ({
      id: row.id,
      clientName: row.client_name,
      items: (row.items_json || []) as CartItem[],
      discount: Number(row.discount ?? 0),
      promo: Number(row.promo ?? 0),
      createdBy: row.created_by || "",
      parkedAt: row.parked_at,
    })),
  });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const body = (await req.json()) as {
      clientName?: string;
      discount?: number;
      promo?: number;
      items?: CartItem[];
    };

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { error: "Nothing in cart to park." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: row, error } = await admin
      .from("parked_sales")
      .insert({
        client_name: (body.clientName || "").trim() || "Draft Client",
        items_json: body.items,
        discount: Math.max(0, Number(body.discount ?? 0) || 0),
        promo: Math.max(0, Number(body.promo ?? 0) || 0),
        created_by: user.id,
      })
      .select("id, client_name, items_json, discount, promo, created_by, parked_at")
      .single();

    if (error || !row) {
      return NextResponse.json(
        { error: error?.message || "Failed to park sale." },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        parkedSale: {
          id: row.id,
          clientName: row.client_name,
          items: (row.items_json || []) as CartItem[],
          discount: Number(row.discount ?? 0),
          promo: Number(row.promo ?? 0),
          createdBy: row.created_by || "",
          parkedAt: row.parked_at,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to park sale.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing id." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: row, error } = await admin
    .from("parked_sales")
    .delete()
    .eq("id", id)
    .select("id, client_name, items_json, discount, promo, created_by, parked_at")
    .maybeSingle();

  if (error || !row) {
    return NextResponse.json(
      { error: error?.message || "Parked sale not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    parkedSale: {
      id: row.id,
      clientName: row.client_name,
      items: (row.items_json || []) as CartItem[],
      discount: Number(row.discount ?? 0),
      promo: Number(row.promo ?? 0),
      createdBy: row.created_by || "",
      parkedAt: row.parked_at,
    },
  });
}
